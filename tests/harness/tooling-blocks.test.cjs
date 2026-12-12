const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const runner = require('../e2e/local-v137.cjs');
const Reporter = require('../e2e/oficial-reporter.cjs');
const root = path.resolve(__dirname, '../..');

test('typed tooling failures propagate aggregate tooling-failed and exit2; assertions remain1 and listing0', () => {
  const complete = { valid: true, expected: 1, discovered: 1 };
  for (const [message, diagnostic] of [["browserType.launch: Executable doesn't exist PRIVATE_CANARY", 'tooling-browser'],
    ['ECONNREFUSED PRIVATE_CANARY', 'tooling-connectivity']]) {
    const reporter = new Reporter();
    const spec = { id: diagnostic, title: 'CP-023: checkout', location: { file: path.join(root, 'tests/e2e/checkout/iva-cotizacion.spec.js'), line: 7 } };
    reporter.onBegin({}, { allTests: () => [spec] });
    reporter.completeness = complete;
    reporter.onTestEnd(spec, { status: 'failed', duration: 0, errors: [{ message }] });
    const report = reporter.summary('failed');
    assert.equal(report.tests[0].diagnostic, diagnostic);
    assert.equal(report.status, 'tooling-failed');
    assert.equal(runner.officialExitCode(1, report, false), 2);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE_CANARY|ECONNREFUSED|browserType/);
  }
  const base = { completeness: complete, selected: 1, executed: 1, failed: 1 };
  assert.equal(runner.officialExitCode(1, { ...base, status: 'tooling-failed' }, false), 2);
  assert.equal(runner.officialExitCode(1, { ...base, status: 'failed', tests: [{ diagnostic: 'tooling-browser' }] }, false), 2);
  assert.equal(runner.officialExitCode(1, { ...base, status: 'failed', tests: [{ diagnostic: 'tooling-connectivity' }] }, false), 2);
  assert.equal(runner.officialExitCode(1, { ...base, status: 'failed', tests: [{ diagnostic: 'assertion' }] }, false), 1);
  assert.equal(runner.officialExitCode(0, { ...base, status: 'listed', executed: 0, failed: 0 }, true), 0);
});

for (const dependency of ['@playwright/test', 'vite']) {
  test(`missing ${dependency} preserves sanitized report, metadata, cleanup and exit2 without removing dependencies`, () => {
    const temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'qa-missing-tool-control-'));
    const reportRoot = path.join(root, 'playwright-report/oficial');
    fs.mkdirSync(reportRoot, { recursive: true });
    const before = new Set(fs.readdirSync(reportRoot));
    const hook = path.join(temporary, 'missing-package.cjs');
    const target = dependency + '/package.json';
    fs.writeFileSync(hook, `const Module=require('node:module');const load=Module._load;
      Module._load=function(id,...args){if(id===${JSON.stringify(target)}){const error=new Error('PRIVATE_DEPENDENCY_CANARY');error.code='MODULE_NOT_FOUND';throw error;}return load.call(this,id,...args);};`);
    try {
      const result = spawnSync(process.execPath, ['--require', hook, 'tests/e2e/local-v137.cjs', '--official', '--list'],
        { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30_000 });
      assert.equal(result.status, 2, 'missing dependency must remain a tooling block');
      const added = fs.readdirSync(reportRoot).filter((name) => !before.has(name));
      assert.equal(added.length, 1);
      const directory = path.join(reportRoot, added[0]);
      const metadata = JSON.parse(fs.readFileSync(path.join(directory, 'metadata.json')));
      const report = JSON.parse(fs.readFileSync(path.join(directory, 'results.json')));
      const cleanup = JSON.parse(fs.readFileSync(path.join(directory, 'cleanup.json')));
      assert.equal(metadata.exitCode, 2);
      assert.equal(metadata.versions[dependency === 'vite' ? 'vite' : 'playwright'], null);
      assert.equal(report.status, 'tooling-failed');
      assert.equal(report.diagnostic, 'tooling-dependency');
      assert.equal(report.executed, 0);
      assert.equal(cleanup.isolatedServicesStopped, true);
      assert.deepEqual(cleanup.errors, []);
      assert.doesNotMatch(JSON.stringify({ metadata, report, cleanup }) + result.stdout + result.stderr, /PRIVATE_DEPENDENCY_CANARY/);
    } finally {
      const resolved = fs.realpathSync(temporary);
      assert.equal(path.dirname(resolved), fs.realpathSync(os.tmpdir()));
      assert.ok(path.basename(resolved).startsWith('qa-missing-tool-control-'));
      fs.rmSync(resolved, { recursive: true });
    }
  });
}
