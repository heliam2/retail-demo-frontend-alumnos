const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { MANIFEST } = require('../e2e/local-v137.cjs');
const { parseOfficialArgs } = require('../e2e/local-v137.cjs');
const { EVIDENCE_CASES, evidenceEnabled, readStagedEvidence, publishEvidence, missingFailureEvidence, indexName } = require('../e2e/local-evidence.cjs');
const { casesFor, renderDashboard } = require('../e2e/oficial-dashboard.cjs');

test('evidence is opt-in and only for the isolated headless full campaign', () => {
  const scope = ['--scope', 'candidatos-si'];
  assert.equal(parseOfficialArgs(scope).evidence, undefined);
  assert.equal(parseOfficialArgs([...scope, '--evidence']).evidence, true);
  for (const extra of ['--list', '--headed', 'CP-023', '--evidence'])
    assert.throws(() => parseOfficialArgs([...scope, '--evidence', extra]));
  assert.equal(parseOfficialArgs(['--evidence']).scope, 'candidatos-si');
  assert.equal(parseOfficialArgs([...scope, '--evidence']).nativeHtml, undefined);
  assert.equal(parseOfficialArgs([...scope, '--evidence', '--native-html']).nativeHtml, true);
  assert.throws(() => parseOfficialArgs([...scope, '--native-html']), /evidence/i);
  for (const extra of ['--list', '--headed', 'CP-023', '--native-html']) {
    assert.throws(() => parseOfficialArgs([...scope, '--evidence', '--native-html', extra]));
  }
  assert.equal(evidenceEnabled({}), false);
  const env = { QA_V137_EVIDENCE: '1', QA_V137_LOCAL_RUNNER: '1', QA_V137_OFFICIAL: '1', QA_V137_LIST_ONLY: '0',
    CP029_ISOLATED_BACKEND: '1', QA_V137_SCOPE: 'candidatos-si', BASE_URL: 'http://127.0.0.1:4001',
    API_URL: 'http://127.0.0.1:4002/api', VITE_API_URL: 'http://127.0.0.1:4002/api', QA_V137_FIXTURE_KEY: 'test',
    QA_V137_ARTIFACT_DIR: 'test', QA_V137_SELECTED_CASES: JSON.stringify(EVIDENCE_CASES) };
  assert.equal(evidenceEnabled(env), true);
  for (const patch of [{ BASE_URL: 'https://real.example' }, { QA_V137_LIST_ONLY: '1' }, { QA_V137_FIXTURE_KEY: '' },
    { QA_V137_SELECTED_CASES: '["CP-023"]' }, { VITE_API_URL: 'http://127.0.0.1:44/api' }])
    assert.throws(() => evidenceEnabled({ ...env, ...patch }));
});

test('missing failure attachments are reported without changing the case result', () => {
  const report = { tests: [
    { variant: 'CP-023-01', status: 'failed', diagnostic: 'assertion' },
    { variant: 'CP-069-01', status: 'passed' },
  ] };
  const evidence = [{ variant: 'CP-023-01', type: 'png', path: 'evidence/CP-023-01.png' }];
  const missing = missingFailureEvidence(report, evidence);
  assert.deepEqual(missing, [{ variant: 'CP-023-01', type: 'webm' }]);
  const html = renderDashboard(report, { evidenceMissing: missing }, evidence);
  assert.match(html, /Evidencia incompleta.*CP-023-01.*video/s);
  assert.equal(report.tests[0].status, 'failed');
});

test('only allowlisted media from assertion failures is read; path escape fails closed', () => {
  const temp = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'qa-visual-test-'));
  const source = path.join(temp, 'source'), destination = path.join(temp, 'report');
  fs.mkdirSync(source); fs.mkdirSync(destination);
  const report = { tests: [{ variant: 'CP-069-01', status: 'failed', diagnostic: 'assertion' }] };
  const entries = [ { variant: 'CP-069-01', type: 'png', source: 'test.png' },
    { variant: 'CP-069-01', type: 'webm', source: 'test.webm' } ];
  try {
    fs.writeFileSync(path.join(source, 'test.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
    fs.writeFileSync(path.join(source, 'test.webm'), 'html disguised as video');
    fs.writeFileSync(path.join(source, indexName), JSON.stringify(entries));
    const files = readStagedEvidence(source, report);
    assert.equal(files.length, 1);
    assert.equal(publishEvidence(destination, files)[0].path, 'evidence/CP-069-01.png');
    fs.writeFileSync(path.join(temp, 'test.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
    fs.writeFileSync(path.join(source, indexName), JSON.stringify([{ ...entries[0], source: '../test.png' }]));
    assert.deepEqual(readStagedEvidence(source, report), []);
    assert.deepEqual(readStagedEvidence(source, { tests: [{ ...report.tests[0], diagnostic: 'test-error' }] }), []);
  } finally {
    assert.equal(path.dirname(fs.realpathSync(temp)), fs.realpathSync(os.tmpdir()));
    assert.match(path.basename(temp), /^qa-visual-test-/);
    fs.rmSync(temp, { recursive: true });
  }
});

test('dashboard deduplicates CPs, exposes visual evidence and never emits raw diagnostics or active source HTML', () => {
  const report = { status: 'failed', selected: 3, executed: 3, completeness: { valid: true }, tests: [
    { cp: 'CP-029', variant: 'CP-029-01', status: 'passed', file: '<script>source</script>' },
    { cp: 'CP-029', variant: 'CP-029-02', status: 'failed', diagnostic: 'assertion', error: 'SECRET' },
    { cp: 'CP-031', variant: 'CP-031-01', status: 'failed', diagnostic: 'tooling-browser' },
  ] };
  assert.deepEqual(casesFor(report, {}).map(({ cp, status }) => [cp, status]), [['CP-029', 'failed'], ['CP-031', 'pending']]);
  const html = renderDashboard(report, {}, [{ variant: 'CP-029-02', type: 'png', path: 'evidence/CP-029-02.png' },
    { variant: 'CP-029-02', type: 'webm', path: '../private.webm' }]);
  assert.match(html, /evidence\/CP-029-02.png/);
  assert.match(html, /&lt;script&gt;source&lt;\/script&gt;/);
  assert.doesNotMatch(html, /SECRET|\.\.\/private|<script>/);
});

test('dashboard cannot approve an incomplete execution with a passing Playwright aggregate', () => {
  const report = { status: 'passed', selected: 1, executed: 0, passed: 0, failed: 0, completeness: { valid: true },
    tests: [{ cp: 'CP-029', variant: 'CP-029-01', status: 'skipped' }] };
  const html = renderDashboard(report, { exitCode: 1 });
  assert.match(html, /<h1>Ejecución incompleta<\/h1>/);
  assert.doesNotMatch(html, /Ejecución aprobada/);
});

test('VAT evidence retains only the numeric comparison and is shown in the dashboard', () => {
  const Reporter = require('../e2e/oficial-reporter.cjs');
  const reporter = new Reporter();
  const { file } = MANIFEST.find(row => row.cp === 'CP-023');
  const specFile = path.resolve(__dirname, '../e2e', file);
  const title = fs.readFileSync(specFile, 'utf8').match(/test\("([^"]+)"/)[1];
  const spec = { id: 'vat', title, location: { file: specFile, line: 1, column: 1 } };
  const prevSelection = process.env.QA_V137_SELECTED_CASES;
  process.env.QA_V137_SELECTED_CASES = '["CP-023"]';
  const annotations = [{ type: 'vat-comparison', description: JSON.stringify({
    taxableBase: 10000, shownRate: 19, quotedTax: 2100, private: 'RAW_SECRET',
  }) }];
  try {
    reporter.onBegin({}, { allTests: () => [spec] });
    reporter.onTestEnd(spec, { status: 'failed', duration: 10, annotations,
      errors: [{ message: 'AssertionError RAW_SECRET' }] });
    const result = reporter.summary('failed');
    assert.deepEqual(result.tests[0].vatComparison, { taxableBase: 10000, shownRate: 19, quotedTax: 2100 });
    assert.equal(result.tests[0].tool, 'Playwright');
    assert.deepEqual(result.tests[0].riskTrace, { ids: ['R5', 'R7', 'R8'], coverage: 'documentary' });
    const html = renderDashboard(result);
    assert.match(html, /19 %.*1\.900.*21 %.*2\.100/);
    assert.match(html, /R5, R7, R8.*no acredita cobertura directa/);
    assert.doesNotMatch(html + JSON.stringify(result), /RAW_SECRET/);

    reporter.onBegin({}, { allTests: () => [spec] });
    reporter.onTestEnd(spec, { status: 'failed', duration: 10, annotations: [
      { type: 'vat-comparison', description: '{"taxableBase":10000,"shownRate":"RAW_SECRET","quotedTax":2100}' },
    ] });
    assert.equal(reporter.summary('failed').tests[0].vatComparison, undefined);
  } finally {
    if (prevSelection === undefined) delete process.env.QA_V137_SELECTED_CASES;
    else process.env.QA_V137_SELECTED_CASES = prevSelection;
  }
});

test('an official selection is not labelled as covering all official cases', () => {
  const report = { status: 'passed', selected: 1, executed: 1, passed: 1, failed: 0, completeness: { valid: true },
    tests: [{ cp: 'CP-001', variant: 'CP-001-01', level: 'e2e', status: 'passed' }] };
  const html = renderDashboard(report, { exitCode: 0, scope: 'full', selectedCases: ['CP-001'] });
  assert.match(html, /<h1>Ejecución aprobada<\/h1>/);
  assert.match(html, /Alcance: Selección oficial/);
  assert.doesNotMatch(html, /Oficial completo/);
});

test('shipping comparison captures Santiago and validated CLP amounts without raw annotation text', () => {
  const Reporter = require('../e2e/oficial-reporter.cjs');
  const { file } = MANIFEST.find(row => row.cp === 'CP-069');
  const specFile = path.resolve(__dirname, '../e2e', file);
  const title = fs.readFileSync(specFile, 'utf8').match(/test\("([^"]+)"/)[1];
  const spec = { id: 'shipping', title, location: { file: specFile, line: 1, column: 1 } };
  const prevSelection = process.env.QA_V137_SELECTED_CASES;
  process.env.QA_V137_SELECTED_CASES = '["CP-069"]';
  try {
    const reporter = new Reporter();
    const quote = { destination: 'Santiago', subtotal: 45990, expected: 5000, displayed: 0, quoted: 0 };
    const receive = data => {
      reporter.onBegin({}, { allTests: () => [spec] });
      reporter.onTestEnd(spec, { status: 'failed', duration: 10, annotations: [
        { type: 'shipping-comparison', description: JSON.stringify(data) },
      ], errors: [{ message: 'AssertionError RAW_SECRET' }] });
      return reporter.summary('failed');
    };
    const report = receive({ ...quote, private: 'RAW_SECRET' });
    assert.deepEqual(report.tests[0].shippingComparison, quote);
    assert.equal(report.tests[0].tool, 'Playwright');
    assert.deepEqual(report.tests[0].riskTrace, { ids: ['R2'], coverage: 'direct' });
    const html = renderDashboard(report);
    assert.match(html, /Santiago.*45\.990.*5\.000.*Gratis \(\$0\)/);
    assert.match(html, /R2.*Cobertura directa/);
    assert.doesNotMatch(html + JSON.stringify(report), /RAW_SECRET/);
    assert.equal(receive({ ...quote, destination: 'RAW_SECRET' }).tests[0].shippingComparison, undefined);
    assert.equal(receive({ ...quote, displayed: '0' }).tests[0].shippingComparison, undefined);
  } finally {
    if (prevSelection === undefined) delete process.env.QA_V137_SELECTED_CASES;
    else process.env.QA_V137_SELECTED_CASES = prevSelection;
  }
});
