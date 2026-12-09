// Deliberately not Playwright's native HTML: its action steps can contain passwords.
// Persist only this whitelist; never serialize the result, errors, environment or test source.
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { OFFICIAL_CASES, OFFICIAL_FILES, MANIFEST, validateManifest } = require('./local-v137.cjs');
const root = path.resolve(__dirname);
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

class OfficialReporter {
  constructor() { this.rows = new Map(); this.toolingError = false; }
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
        column: test.location.column, level: ['CP-037', 'CP-038'].includes(cp)
          ? 'ui-integration-mocked' : cp === 'CP-061' ? 'manual-capture' : 'e2e',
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
    // Error details may contain a response, DOM, token or input value. Do not copy them.
    if (result.status !== 'passed') {
      const errors = (result.errors || []).map((error) => error.message || '').join('\n');
      row.diagnostic = /browserType\.launch|Executable doesn't exist|browser has been closed/i.test(errors)
        ? 'tooling-browser' : /ECONNREFUSED|ENOTFOUND|ERR_CONNECTION_REFUSED/.test(errors)
          ? 'tooling-connectivity' : result.status === 'timedOut' ? 'test-timeout'
            : /expect\(|AssertionError/.test(errors) ? 'assertion' : 'test-error';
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
      excluded: ['demo-clase11', 'CP-045', 'CP-074'],
      approval: 'Execution is not business approval; CP-061 requires manual review. Mocked scenarios are not full E2E.', tests };
  }
  onEnd(result) {
    OfficialReporter.writeReport(process.env.QA_V137_REPORT_DIR,
      this.summary(process.env.QA_V137_LIST_ONLY === '1' && result.status === 'passed' ? 'listed' : result.status));
  }
  static writeReport(directory, report) {
    writeFileSync(path.join(directory, 'results.json'), JSON.stringify(report, null, 2), { flag: 'wx' });
    const rows = report.tests.map((row) => `<tr>${[row.scenario, row.cp, row.level, row.status,
      `${row.file}:${row.line}`, row.durationMs].map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('\n');
    writeFileSync(path.join(directory, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8">
<title>QA Retail official run</title><style>body{font:16px system-ui;margin:2rem}td,th{padding:.5rem;border:1px solid #bbb}table{border-collapse:collapse}</style>
<h1>QA Retail: ${escape(report.status)}</h1><p>Selected: ${report.selected}; executed: ${report.executed}.</p>
<p>Safe summary, NOT native Playwright HTML. No credentials, request bodies, steps, recordings or raw error messages retained.</p>
<p>Execution is not business approval. CP-037/038 use a mocked response. CP-061 still needs manual review.</p>
<table><tr><th>Scenario</th><th>CP</th><th>Level</th><th>Status</th><th>Source</th><th>ms</th></tr>${rows}</table></html>`, { flag: 'wx' });
  }
}
module.exports = OfficialReporter;
