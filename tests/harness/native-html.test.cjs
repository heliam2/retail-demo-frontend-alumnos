const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createNativeStage, nativeHtmlReporter, publishNativeReport, discardNativeStage,
  canRetainNativeReport } = require('../e2e/local-native-html.cjs');

function withReport(t) {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(tempRoot, 'qa-native-html-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(root)), tempRoot);
    fs.rmSync(root, { recursive: true });
  });
  const reportDir = path.join(root, 'playwright-report', 'oficial', 'sample-run');
  fs.mkdirSync(reportDir, { recursive: true });
  return reportDir;
}

test('native HTML is opt-in, uses the same run ID and stays out of the safe report directory', t => {
  const reportDir = withReport(t);
  assert.equal(nativeHtmlReporter({ QA_V137_REPORT_DIR: reportDir }, false), undefined);
  const env = { QA_V137_NATIVE_HTML: '1', QA_V137_REPORT_DIR: reportDir };
  assert.throws(() => nativeHtmlReporter(env, false), /evidence/i);
  const stage = createNativeStage(reportDir);
  assert.deepEqual(nativeHtmlReporter(env, true), ['html', { outputFolder: stage.directory, open: 'never' }]);
  fs.writeFileSync(path.join(stage.directory, 'index.html'), '<!doctype html><title>Native</title>');
  fs.mkdirSync(path.join(stage.directory, 'data'));
  fs.writeFileSync(path.join(stage.directory, 'data', 'clip.webm'), 'fixture attachment');
  assert.equal(publishNativeReport(stage), path.join(stage.destination, 'index.html'));
  discardNativeStage(stage);
  assert.ok(fs.existsSync(path.join(stage.destination, 'data', 'clip.webm')));
  assert.deepEqual(fs.readdirSync(reportDir), []);
  assert.ok(!fs.existsSync(stage.directory));
  assert.throws(() => createNativeStage(reportDir), /exists/i);
});

test('incomplete staging is discarded without deleting an existing native report', t => {
  const reportDir = withReport(t);
  const stage = createNativeStage(reportDir);
  fs.mkdirSync(stage.destination);
  const historic = path.join(stage.destination, 'index.html');
  fs.writeFileSync(historic, 'previous run');
  assert.throws(() => publishNativeReport(stage));
  discardNativeStage(stage);
  assert.equal(fs.readFileSync(historic, 'utf8'), 'previous run');
  assert.ok(!fs.existsSync(stage.directory));
  assert.throws(() => discardNativeStage({ ...stage, directory: reportDir }), /unsafe/i);
});

test('only a full valid run with intact inputs and verified cleanup may retain native HTML', () => {
  const report = { status: 'failed', selected: 2, executed: 2, completeness: { valid: true, expected: 2, discovered: 2 },
    tests: [{ status: 'failed', diagnostic: 'assertion' }, { status: 'passed' }] };
  const state = { exitCode: 1, unchanged: true, interrupted: false,
    cleanup: { isolatedServicesStopped: true, temporaryCopyRemoved: true, errors: [] } };
  assert.equal(canRetainNativeReport(report, state), true);
  assert.equal(canRetainNativeReport(report, { ...state, unchanged: false }), false);
  assert.equal(canRetainNativeReport(report, { ...state, interrupted: true }), false);
  assert.equal(canRetainNativeReport(report, { ...state, cleanup: { ...state.cleanup, temporaryCopyRemoved: false } }), false);
  assert.equal(canRetainNativeReport({ ...report, tests: [{ status: 'timedOut' }, { status: 'passed' }] }, state), false);
});
