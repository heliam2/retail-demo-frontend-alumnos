const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const root = path.resolve(__dirname, '../..');
const runnerPath = path.join(root, 'tests/e2e/local-v137.cjs');
function runner() {
  assert.match(readFileSync(runnerPath, 'utf8'), /require\.main === module/,
    'Importing the harness must not start services');
  return require(runnerPath);
}

test('official command reuses the isolated runner', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json')));
  assert.equal(pkg.scripts['test:e2e:oficial'], 'node tests/e2e/local-v137.cjs --official');
});
test('official scope excludes demos and explicit CP045/074 without deleting tests', () => {
  const { OFFICIAL_CASES, OFFICIAL_FILES, parseOfficialArgs } = runner();
  assert.equal(OFFICIAL_FILES.length, 8);
  assert.ok(OFFICIAL_FILES.every((file) => !/demo|admin/i.test(file)));
  assert.ok(!OFFICIAL_CASES.includes('CP-045') && !OFFICIAL_CASES.includes('CP-074'));
  assert.ok(OFFICIAL_CASES.includes('CP-037') && OFFICIAL_CASES.includes('CP-038'));
  assert.match(parseOfficialArgs([]).grep, /CP-029/);
  assert.match(readFileSync(path.join(root, 'tests/e2e/resenas/resenas.spec.js'), 'utf8'), /CP-045/);
});
test('selectors narrow to known delivery CPs and never accept arbitrary CLI flags', () => {
  const { parseOfficialArgs } = runner();
  assert.deepEqual(parseOfficialArgs(['--grep', 'CP-029', '--headed']).cases, ['CP-029']);
  assert.deepEqual(parseOfficialArgs(['CP-001', 'CP-070', '--list']).cases, ['CP-001', 'CP-070']);
  for (const args of [['--grep', 'CP-'], ['--grep', '.*'], ['CP-045'], ['CP-074'],
    ['CP-027'], ['demo-clase11'], ['--config', 'remote.js'], ['--pass-with-no-tests'],
    ['--project', 'admin'], ['--grep'], ['--grep', 'CP-029|CP-074']]) {
    assert.throws(() => parseOfficialArgs(args), /official|oficial|CP/i, args.join(' '));
  }
});
test('child environment does not inherit secrets, remote URLs or injected Node options', () => {
  const env = runner().safeEnvironment({ Path: 'tools', SystemRoot: 'C:\\Windows',
    API_URL: 'https://remote.test', JWT_SECRET: 'secret', NODE_OPTIONS: '--require evil',
    VITE_SECRET: 'secret', QA_V137_OFFICIAL: '0', HTTPS_PROXY: 'remote' });
  assert.deepEqual(env, { Path: 'tools', SystemRoot: 'C:\\Windows' });
});
test('reports are fresh even within the same clock tick', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'qa-official-test-'));
  try {
    const a = runner().createReportDirectory(dir);
    const b = runner().createReportDirectory(dir);
    assert.notEqual(a, b);
    assert.equal(path.dirname(a), dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('zero selection, no execution and failures cannot become green', () => {
  const { officialExitCode } = runner();
  const completeness = { valid: true, expected: 2, discovered: 2 };
  assert.equal(officialExitCode(0, { selected: 0, executed: 0, status: 'passed' }, false), 2);
  assert.equal(officialExitCode(0, { selected: 2, executed: 0, status: 'passed', completeness }, false), 1);
  assert.equal(officialExitCode(1, { selected: 2, executed: 2, status: 'failed', completeness }, false), 1);
  assert.equal(officialExitCode(0, { selected: 2, executed: 2, status: 'passed', completeness }, false), 0);
  assert.equal(officialExitCode(0, { selected: 2, executed: 0, status: 'listed', completeness }, true), 0);
  assert.equal(officialExitCode(0, { selected: 2, executed: 2, failed: 1, status: 'passed', completeness }, false), 1);
  assert.equal(officialExitCode(0, { selected: 1, executed: 1, status: 'passed', completeness }, false), 2);
});
test('official config retains no authentication recordings and has bounded discovery', () => {
  const config = readFileSync(path.join(root, 'tests/e2e/playwright.config.js'), 'utf8');
  assert.match(config, /OFFICIAL_FILES/);
  assert.match(config, /OFFICIAL[^\n]*'off'/);
  assert.match(config, /oficial-reporter\.cjs/);
  assert.match(readFileSync(runnerPath, 'utf8'), /envFile: false/);
});
test('safe report whitelist drops bodies, tokens, steps, paths and attachments', () => {
  runner();
  const Reporter = require('../e2e/oficial-reporter.cjs');
  const reporter = new Reporter();
  const spec = { id: 'private', title: 'CP-037: secret-password', location: {
    file: path.join(root, 'tests/e2e/favoritos/favoritos.spec.js'), line: 12, column: 3 } };
  reporter.onBegin({}, { allTests: () => [spec] });
  reporter.onTestEnd(spec, { status: 'failed', duration: 20, errors: [{ message: 'token secret-password' }],
    stdout: ['secret-password'], attachments: [{ body: 'secret-password' }], steps: ['secret-password'] });
  const report = reporter.summary('failed');
  const serialized = JSON.stringify(report);
  assert.doesNotMatch(serialized, /secret-password|private|C:\\\\|attachments|stdout|steps/);
  assert.equal(report.tests[0].level, 'ui-integration-mocked');
  assert.equal(report.selected, 1);
  assert.equal(report.executed, 1);
});
test('missing browser tooling is not classified as a business assertion failure', () => {
  runner();
  const Reporter = require('../e2e/oficial-reporter.cjs');
  const reporter = new Reporter();
  const spec = { id: 'browser', title: 'CP-010: catalogue', location: {
    file: path.join(root, 'tests/e2e/catalogo/catalogo.spec.js'), line: 9, column: 1 } };
  reporter.onBegin({}, { allTests: () => [spec] });
  reporter.onTestEnd(spec, { status: 'failed', duration: 0,
    errors: [{ message: "browserType.launch: Executable doesn't exist at private-path" }] });
  assert.equal(reporter.summary('failed').tests[0].diagnostic, 'tooling-browser');
});
test('the safe report refuses overwrite and does not persist native HTML source or steps', () => {
  runner();
  const Reporter = require('../e2e/oficial-reporter.cjs');
  const dir = mkdtempSync(path.join(tmpdir(), 'qa-official-report-test-'));
  try {
    Reporter.writeReport(dir, { status: 'tooling-failed', selected: 0, executed: 0, tests: [] });
    assert.throws(() => Reporter.writeReport(dir, { status: 'passed', tests: [] }), /EEXIST/);
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'results.json'))).status, 'tooling-failed');
    assert.match(readFileSync(path.join(dir, 'index.html'), 'utf8'), /NOT native Playwright HTML/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('frontend explicitly exposes only its validated owned API with env files disabled', () => {
  const { frontendOptions } = runner();
  const config = frontendOptions('http://127.0.0.1:44123/api', 44124);
  assert.equal(config.envFile, false);
  assert.equal(config.define['import.meta.env.VITE_API_URL'], '"http://127.0.0.1:44123/api"');
  assert.equal(config.server.host, '127.0.0.1');
  assert.equal(config.server.strictPort, true);
  for (const api of ['https://remote.test/api', 'http://localhost:4000/api', 'http://127.0.0.1:0/api',
    'http://user:pass@127.0.0.1:4000/api', 'http://127.0.0.1:4000/other']) {
    assert.throws(() => frontendOptions(api, 44124), /owned|loopback|port/i);
  }
});
test('frozen exact variant identities reject missing, renamed and malformed discovery', () => {
  const { validateManifest } = runner();
  const manifest = require('../e2e/oficial-manifest.json').variants;
  assert.equal(validateManifest(manifest, runner().OFFICIAL_CASES).valid, true);
  assert.equal(validateManifest(manifest.slice(1), runner().OFFICIAL_CASES).valid, false);
  assert.equal(validateManifest(manifest.slice(1), runner().OFFICIAL_CASES).missing.length, 1);
  const cp029 = manifest.filter((row) => row.cp === 'CP-029');
  assert.equal(cp029.length, 2);
  assert.equal(validateManifest(cp029, ['CP-029']).valid, true);
  assert.equal(validateManifest(cp029.slice(1), ['CP-029']).valid, false);
  assert.equal(validateManifest([{ ...cp029[0], titleSha256: 'renamed' }, cp029[1]], ['CP-029']).valid, false);
  assert.equal(validateManifest([...cp029, cp029[0]], ['CP-029']).valid, false);
});
test('completeness block is exit two, not success or a product failure', () => {
  assert.equal(runner().officialExitCode(0, { selected: 33, executed: 33, status: 'blocked' }, false), 2);
});
test('legacy HTML cannot erase sibling official reports', () => {
  const config = readFileSync(path.join(root, 'tests/e2e/playwright.config.js'), 'utf8');
  assert.match(config, /outputFolder: '\.\.\/\.\.\/playwright-report\/docente'/);
});
