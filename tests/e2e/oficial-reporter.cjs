// Deliberately not Playwright's native HTML: its action steps can contain passwords.
// Persist only this whitelist; never serialize the result, errors, environment or test source.
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { OFFICIAL_CASES, OFFICIAL_EXCLUSIONS, OFFICIAL_FILES, MANIFEST, validateManifest } = require('./local-v137.cjs');
const { renderDashboard } = require('./oficial-dashboard.cjs');
const { evidenceEnabled, describeAttachments, indexName } = require('./local-evidence.cjs');
const root = path.resolve(__dirname);

function readComparison(annotations, type, project) {
  const description = annotations?.find(item => item.type === type)?.description;
  if (typeof description !== 'string' || description.length > 160) return;
  try { return project(JSON.parse(description)); }
  catch { /* Reject malformed evidence instead of retaining its raw contents. */ }
}
const clpAmount = value => Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;
const readVatComparison = annotations => readComparison(annotations, 'vat-comparison', ({ taxableBase, shownRate, quotedTax }) => {
  if ([taxableBase, quotedTax].every(clpAmount) && taxableBase > 0 &&
      Number.isSafeInteger(shownRate) && shownRate >= 0 && shownRate <= 100) return { taxableBase, shownRate, quotedTax };
});
const readShippingComparison = annotations => readComparison(annotations, 'shipping-comparison', ({ destination, subtotal, expected, displayed, quoted }) => {
  if (destination === 'Santiago' && [subtotal, expected, displayed, quoted].every(clpAmount)) {
    return { destination, subtotal, expected, displayed, quoted };
  }
});

class OfficialReporter {
  constructor() { this.rows = new Map(); this.toolingError = false; this.visual = []; }
  onBegin(_config, suite) {
    const identities = [];
    for (const [index, test] of suite.allTests().entries()) {
      const cp = /^CP-\d{3}(?=:)/.exec(test.title)?.[0];
      const file = path.relative(root, test.location.file).replaceAll('\\', '/');
      const titleSha256 = createHash('sha256').update(test.title).digest('hex');
      identities.push({ cp, file, titleSha256 });
      if (!OFFICIAL_CASES.includes(cp) || !OFFICIAL_FILES.includes(file)) continue;
      const identity = MANIFEST.find((row) => row.file === file && row.titleSha256 === titleSha256);
      this.rows.set(test.id, { scenario: index + 1, variant: identity?.variant || 'unrecognized', cp, file, line: test.location.line,
        column: test.location.column, level: cp === 'CP-061' ? 'manual-capture' : 'e2e',
        tool: 'Playwright', ...(identity?.riskTrace ? { riskTrace: identity.riskTrace } : {}),
        status: 'not-run', durationMs: 0 });
    }
    let cases;
    try { cases = JSON.parse(process.env.QA_V137_SELECTED_CASES || JSON.stringify(OFFICIAL_CASES)); }
    catch { cases = []; }
    this.completeness = validateManifest(identities, Array.isArray(cases) ? cases : []);
  }
  onError() { this.toolingError = true; }
  onTestEnd(test, result) {
    const row = this.rows.get(test.id);
    row.status = result.status;
    row.durationMs = result.duration;
    if (row.variant === 'CP-023-01' && this.completeness.valid) {
      const vatComparison = readVatComparison(result.annotations);
      if (vatComparison) row.vatComparison = vatComparison;
    }
    if (row.variant === 'CP-069-01' && this.completeness.valid) {
      const shippingComparison = readShippingComparison(result.annotations);
      if (shippingComparison) row.shippingComparison = shippingComparison;
    }
    // Error details may contain a response, DOM, token or input value. Do not copy them.
    if (result.status !== 'passed') {
      const errors = (result.errors || []).map((error) => error.message || '').join('\n');
      row.diagnostic = /browserType\.launch|Executable doesn't exist|browser has been closed/i.test(errors)
        ? 'tooling-browser' : /ECONNREFUSED|ENOTFOUND|ERR_CONNECTION_REFUSED/.test(errors)
          ? 'tooling-connectivity' : result.status === 'timedOut' ? 'test-timeout'
            : /expect\(|AssertionError/.test(errors) ? 'assertion' : 'test-error';
    }
    if (row.status === 'failed' && row.diagnostic === 'assertion' && this.completeness.valid && evidenceEnabled(process.env)) {
      this.visual.push(...describeAttachments(row.variant, result.attachments || [], process.env.QA_V137_ARTIFACT_DIR));
    }
    console.log(`${row.cp} [${row.scenario}] ${row.status} (${row.level}) ${row.file}:${row.line}`);
  }
  summary(status) {
    const tests = [...this.rows.values()];
    const toolingFailed = this.toolingError || tests.some((row) => ['tooling-browser', 'tooling-connectivity'].includes(row.diagnostic));
    return { status: this.completeness?.valid === false ? 'blocked' : toolingFailed ? 'tooling-failed' : status,
      completeness: this.completeness, selected: tests.length,
      executed: tests.filter((row) => !['not-run', 'skipped'].includes(row.status)).length,
      passed: tests.filter((row) => row.status === 'passed').length,
      failed: tests.filter((row) => ['failed', 'timedOut', 'interrupted'].includes(row.status)).length,
      excluded: ['demo-clase11', ...OFFICIAL_EXCLUSIONS],
      approval: 'Execution is not business approval; CP-061 requires manual review. Mocked scenarios are not full E2E.', tests };
  }
  onEnd(result) {
    if (evidenceEnabled(process.env)) writeFileSync(path.join(process.env.QA_V137_ARTIFACT_DIR, indexName),
      JSON.stringify(this.visual), { flag: 'wx', mode: 0o600 });
    OfficialReporter.writeReport(process.env.QA_V137_REPORT_DIR,
      this.summary(process.env.QA_V137_LIST_ONLY === '1' && result.status === 'passed' ? 'listed' : result.status),
      process.env.QA_V137_DEFER_DASHBOARD === '1');
  }
  static writeReport(directory, report, deferDashboard = false) {
    writeFileSync(path.join(directory, 'results.json'), JSON.stringify(report, null, 2), { flag: 'wx' });
    if (!deferDashboard) OfficialReporter.writeDashboard(directory, report);
  }
  static writeDashboard(directory, report, metadata, evidence) {
    writeFileSync(path.join(directory, 'index.html'), renderDashboard(report, metadata, evidence), { flag: 'wx' });
  }
}
module.exports = OfficialReporter;
