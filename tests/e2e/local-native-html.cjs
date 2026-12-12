// Native Playwright output contains technical details. Never add it to the
// sanitized report or stage it in the shareable report directory.
const fs = require('node:fs');
const path = require('node:path');

function nativePaths(reportDir) {
  if (typeof reportDir !== 'string' || !path.isAbsolute(reportDir) || !fs.lstatSync(reportDir).isDirectory()) {
    throw new Error('Native HTML requires the isolated official report directory.');
  }
  const official = fs.realpathSync(path.dirname(reportDir));
  const parent = path.dirname(official);
  const runId = path.basename(reportDir);
  if (path.basename(official) !== 'oficial' || path.basename(parent) !== 'playwright-report' ||
      !/^[a-z\d-]+$/i.test(runId) || fs.realpathSync(reportDir) !== path.join(official, runId)) {
    throw new Error('Unsafe native report root.');
  }
  const root = path.join(parent, 'nativo-local');
  return { root, runId, directory: path.join(root, `.staging-${runId}`), destination: path.join(root, runId) };
}

function verifyStage({ root, runId, directory, destination }) {
  if (!path.isAbsolute(root) || path.basename(root) !== 'nativo-local' ||
      path.basename(path.dirname(root)) !== 'playwright-report' || !/^[a-z\d-]+$/i.test(runId) ||
      directory !== path.join(root, `.staging-${runId}`) || destination !== path.join(root, runId) ||
      fs.realpathSync(root) !== root) throw new Error('Unsafe native staging path.');
  const staged = fs.lstatSync(directory, { throwIfNoEntry: false });
  if (staged && (!staged.isDirectory() || fs.realpathSync(directory) !== directory)) {
    throw new Error('Unsafe native staging directory.');
  }
  return Boolean(staged);
}

function createNativeStage(reportDir) {
  const stage = nativePaths(reportDir);
  fs.mkdirSync(stage.root, { recursive: true, mode: 0o700 });
  verifyStage(stage);
  if (fs.lstatSync(stage.destination, { throwIfNoEntry: false })) throw new Error('Native report already exists.');
  fs.mkdirSync(stage.directory, { mode: 0o700 });
  return stage;
}

function nativeHtmlReporter(env, evidence) {
  if (env.QA_V137_NATIVE_HTML !== '1') return undefined;
  if (!evidence) throw new Error('Native HTML requires isolated visual evidence.');
  const stage = nativePaths(env.QA_V137_REPORT_DIR);
  if (!verifyStage(stage)) throw new Error('Missing native staging directory.');
  return ['html', { outputFolder: stage.directory, open: 'never' }];
}

function publishNativeReport(stage) {
  if (!verifyStage(stage) || fs.lstatSync(stage.destination, { throwIfNoEntry: false })) {
    throw new Error('Missing staging or native report already exists.');
  }
  const verifyTree = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const child = path.join(directory, entry.name);
      if (entry.isDirectory()) verifyTree(child);
      else if (!entry.isFile()) throw new Error('Unsafe file in native report.');
    }
  };
  verifyTree(stage.directory);
  const index = fs.lstatSync(path.join(stage.directory, 'index.html'));
  if (!index.isFile() || index.size === 0) throw new Error('Missing native Playwright HTML.');
  fs.renameSync(stage.directory, stage.destination);
  return path.join(stage.destination, 'index.html');
}

function discardNativeStage(stage) {
  if (verifyStage(stage)) fs.rmSync(stage.directory, { recursive: true });
}

function canRetainNativeReport(report, { exitCode, unchanged, interrupted, cleanup }) {
  return [0, 1].includes(exitCode) && unchanged && !interrupted &&
    cleanup.isolatedServicesStopped && cleanup.temporaryCopyRemoved && cleanup.errors.length === 0 &&
    report.completeness?.valid === true && report.selected > 0 &&
    report.completeness.expected === report.selected && report.completeness.discovered === report.selected &&
    report.executed === report.selected && report.tests.length === report.selected &&
    report.tests.every(row => row.status === 'passed' || (row.status === 'failed' && row.diagnostic === 'assertion'));
}

module.exports = { createNativeStage, nativeHtmlReporter, publishNativeReport, discardNativeStage, canRetainNativeReport };
