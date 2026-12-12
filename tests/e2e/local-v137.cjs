// Runs Playwright against a fresh, loopback-bound copy of the real backend.
const { randomUUID, createHash } = require('node:crypto');
const { cpSync, mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:net');
const { spawn, fork } = require('node:child_process');
const path = require('node:path');
const { createLifecycle } = require('./local-lifecycle.cjs');
const { captureProvenance } = require('./local-provenance.cjs');
const { EVIDENCE_CASES, readStagedEvidence, publishEvidence, missingFailureEvidence } = require('./local-evidence.cjs');
const { createNativeStage, canRetainNativeReport, publishNativeReport, discardNativeStage } = require('./local-native-html.cjs');

const FRONTEND_DIR = path.resolve(__dirname, '../..');
const MANIFEST = require('./oficial-manifest.json').variants;
const OFFICIAL_CASES = EVIDENCE_CASES;
const OFFICIAL_FILES = [...new Set(MANIFEST.filter(row => OFFICIAL_CASES.includes(row.cp)).map(row => row.file))];
const OFFICIAL_EXCLUSIONS = [1, 10, 11, 12, 13, 14, 15, 20, 21, 28, 29, 31, 32, 34, 35, 36, 37, 38, 39,
  40, 41, 45, 46, 47, 48, 49, 55, 58, 61, 66, 70, 74].map(id => `CP-${String(id).padStart(3, '0')}`);

function parseOfficialArgs(args) {
  const cases = [];
  let list = false;
  let headed = false;
  let scope;
  let evidence = false;
  let nativeHtml = false;
  for (let index = 0; index < args.length; index++) {
    let arg = args[index];
    if (arg === '--scope') {
      if (scope || args[++index] !== 'candidatos-si') throw new Error('Unknown or repeated campaign scope.');
      scope = 'candidatos-si'; continue;
    }
    if (arg === '--list') { list = true; continue; }
    if (arg === '--headed') { headed = true; continue; }
    if (arg === '--evidence' && !evidence) { evidence = true; continue; }
    if (arg === '--native-html' && !nativeHtml) { nativeHtml = true; continue; }
    if (arg === '--grep') arg = args[++index];
    if (!OFFICIAL_CASES.includes(arg)) throw new Error(`Official selection accepts only existing delivery CP-NNN, --grep CP-NNN, --list and --headed. ${OFFICIAL_EXCLUSIONS.join(', ')} are out of scope.`);
    if (!cases.includes(arg)) cases.push(arg);
  }
  if (nativeHtml && !evidence) throw new Error('Native HTML requires --evidence.');
  if (evidence && (list || headed || cases.length)) throw new Error('Official evidence requires the full delivery scope, headless.');
  const selected = cases.length ? cases : [...OFFICIAL_CASES];
  return { cases: selected, list, headed, scope: scope || 'candidatos-si',
    ...(evidence ? { evidence: true } : {}), ...(nativeHtml ? { nativeHtml: true } : {}),
    grep: `(?:^|\\s)(${selected.join('|')}):` };
}

// No inherited API targets, proxies, Node injection options or user secrets.
function safeEnvironment(source = process.env) {
  const allowed = /^(path|systemroot|windir|comspec|pathext|temp|tmp|userprofile|localappdata|appdata|home|homedrive|homepath|programfiles|programfiles\(x86\)|commonprogramfiles|term|colorterm)$/i;
  return Object.fromEntries(Object.entries(source).filter(([key]) => allowed.test(key)));
}

function createReportDirectory(root) {
  mkdirSync(root, { recursive: true });
  const directory = path.join(root, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}`);
  mkdirSync(directory); // Never overwrite a previous run, even on a clock collision.
  return directory;
}

function officialExitCode(code, report, list) {
  if (report?.status === 'tooling-failed' || report?.tests?.some((row) =>
    ['tooling-browser', 'tooling-connectivity'].includes(row.diagnostic))) return 2;
  if (report?.status === 'blocked' || !report?.completeness?.valid ||
    report.completeness.expected !== report.selected || report.completeness.discovered !== report.selected) return 2;
  return code === 0 && report?.selected > 0 &&
    (list ? report.status === 'listed' : report.status === 'passed' && !report.failed && report.executed === report.selected) ? 0 : 1;
}

function toolVersions() {
  const version = (dependency) => {
    try { return require(dependency + '/package.json').version || null; }
    catch { return null; }
  };
  return { node: process.version, playwright: version('@playwright/test'), vite: version('vite') };
}

function validateManifest(discovered, cases) {
  const expected = MANIFEST.filter((row) => cases.includes(row.cp));
  const key = (row) => `${row.file}::${row.titleSha256}`;
  const keys = discovered.map(key);
  const expectedKeys = new Set(expected.map(key));
  const missing = expected.filter((row) => !keys.includes(key(row))).map((row) => row.variant);
  const unexpected = keys.filter((value, index) => !expectedKeys.has(value) || keys.indexOf(value) !== index).length;
  return { valid: cases.length > 0 && cases.every((cp) => OFFICIAL_CASES.includes(cp)) && !missing.length && !unexpected,
    expected: expected.length, discovered: discovered.length, missing, unexpected };
}

function frontendOptions(apiURL, port) {
  const match = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/api$/.exec(apiURL || '');
  if (!match || +match[1] < 1 || +match[1] > 65535 || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Frontend requires the owned canonical loopback API and valid port.');
  }
  return { root: FRONTEND_DIR, envFile: false,
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(apiURL) },
    server: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'error' };
}

function sourceHashes(directory) {
  const files = {};
  function visit(current) {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile()) files[path.relative(directory, file).replaceAll('\\', '/')] = createHash('sha256').update(readFileSync(file)).digest('hex');
      else throw new Error('Source links are not allowed in the isolated copy.');
    }
  }
  visit(directory);
  return files;
}

async function startFrontend() {
  const { createServer } = await import('vite');
  const port = Number(process.argv[3]);
  const options = frontendOptions(process.env.VITE_API_URL, port);
  const server = await createServer(options);
  process.on('disconnect', () => server.close().then(() => process.exit(0)));
  await server.listen();
  // Public, read-only transport preflight. Fail before business tests on a stale API target.
  const transformed = await fetch(`http://127.0.0.1:${port}/src/api.js`).then((response) => response.text());
  const products = await fetch(`${process.env.VITE_API_URL}/products`).then((response) => response.ok ? response.json() : null);
  if (!transformed.includes(JSON.stringify(process.env.VITE_API_URL)) || !Array.isArray(products) || products.length === 0) {
    await server.close();
    throw new Error('Owned frontend/API public preflight failed.');
  }
  process.send(port);
}

async function startBackend(copy) {
  const express = require('express');
  const app = express();
  const backend = require(path.join(copy, 'src', 'app.js'));
  const db = require(path.join(copy, 'src', 'db.js'));
  const productIds = new Set(db.getState().products.map(({ id }) => id));
  const onlyFixture = (req, res, next) => {
    const key = process.env.QA_V137_FIXTURE_KEY;
    if (!key || req.get('x-qa-fixture') !== key) return res.sendStatus(404);
    return next();
  };

  // Only this loopback wrapper can arrange catalogue data; the app and its
  // read/checkout responses stay real. Only seeded products and three fields are editable.
  app.get('/__qa_v137/context', onlyFixture, (req, res) => res.json({ isolated: true }));
  app.post('/__qa_v137/catalogue-product', onlyFixture, express.json({ limit: '1kb' }), (req, res) => {
    const { productId, changes } = req.body || {};
    if (!productIds.has(productId) || !changes || typeof changes !== 'object' || Array.isArray(changes)) {
      return res.sendStatus(400);
    }
    const fields = Object.entries(changes);
    if (!fields.length || fields.some(([key, value]) => {
      if (key === 'price' || key === 'stock') return !Number.isSafeInteger(value) || value < 0;
      if (key === 'name') return typeof value !== 'string' || !value.trim() || value.length > 120;
      return true;
    })) {
      return res.sendStatus(400);
    }
    const product = db.getState().products.find(({ id }) => id === productId);
    if (!product) return res.sendStatus(404);
    Object.assign(product, changes);
    db.persist();
    return res.sendStatus(204);
  });

  // Test setup only, outside the product router. Rewrites dates on newly
  // created synthetic orders so insertion order need not equal date order.
  app.post('/__qa_v137/order-dates', onlyFixture, express.json({ limit: '4kb' }), (req, res) => {
    const entries = Object.entries(req.body || {});
    const orders = db.getState().orders;
    if (entries.length !== 2 || entries.some(([id, date]) =>
      !orders.some((order) => String(order.id) === id) ||
      typeof date !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(date) ||
      !Number.isFinite(Date.parse(date)))) return res.sendStatus(400);
    for (const [id, date] of entries) orders.find((order) => String(order.id) === id).createdAt = date;
    db.persist();
    return res.sendStatus(204);
  });
  app.use(backend);
  const server = app.listen(0, '127.0.0.1', () => process.send(server.address().port));
  process.on('disconnect', () => server.close(() => process.exit(0)));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function run() {
  const [mode, ...args] = process.argv.slice(2);
  const official = mode === '--official';
  const reportDir = official ? createReportDirectory(path.join(FRONTEND_DIR, 'playwright-report/oficial')) : null;
  let selection;
  let copy;
  let backend;
  let frontend;
  let playwright;
  let hashes;
  let backendDir;
  let lifecycle;
  let provenance;
  let failureDiagnostic;
  let stagedEvidence = [];
  let nativeStage;
  const versions = toolVersions();
  let phase = 'selection';
  let transport;
  const startedAt = new Date().toISOString();
  let interrupted = false;
  const interrupt = () => { interrupted = true; lifecycle?.interrupt(); };
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  const fixtureKey = randomUUID();
  try {
    selection = official ? parseOfficialArgs(args) : null;
    phase = 'prerequisites';
    if (!versions.playwright || !versions.vite) {
      failureDiagnostic = 'tooling-dependency';
      throw new Error('A required locked local dependency is unavailable.');
    }
    if (!mode) throw new Error('Uso: node tests/e2e/local-v137.cjs <ruta-backend> [argumentos Playwright]');
    backendDir = official ? path.resolve(FRONTEND_DIR, '../retail-demo-backend-alumnos') : path.resolve(mode);
    if (official) {
      hashes = { frontend: sourceHashes(path.join(FRONTEND_DIR, 'src')), backend: sourceHashes(path.join(backendDir, 'src')),
        automation: sourceHashes(__dirname) };
      provenance = captureProvenance(FRONTEND_DIR, backendDir);
      writeFileSync(path.join(reportDir, 'sources.json'), JSON.stringify(hashes, null, 2), { flag: 'wx' });
    }
    lifecycle = createLifecycle();
    copy = lifecycle.directory;
    cpSync(path.join(backendDir, 'src'), path.join(copy, 'src'), { recursive: true, errorOnExist: true });
    const commonEnv = { ...safeEnvironment(), NODE_ENV: 'test',
      NODE_PATH: path.join(backendDir, 'node_modules'), JWT_SECRET: randomUUID(), QA_V137_FIXTURE_KEY: fixtureKey };
    if (official && !selection.list) {
      phase = 'discovery';
      const discoveryDir = path.join(reportDir, 'discovery');
      mkdirSync(discoveryDir);
      const discoveryEnv = { ...commonEnv, QA_V137_OFFICIAL: '1', QA_V137_SELECTED_CASES: JSON.stringify(selection.cases),
        QA_V137_REPORT_DIR: discoveryDir, QA_V137_OFFICIAL_GREP: selection.grep, QA_V137_LIST_ONLY: '1',
        QA_V137_ARTIFACT_DIR: path.join(copy, 'browser-artifacts'), BASE_URL: 'http://127.0.0.1:1' };
      playwright = spawn(process.execPath, [require.resolve('@playwright/test/cli'), 'test', '--config',
        'tests/e2e/playwright.config.js', '--list'], { cwd: FRONTEND_DIR, env: discoveryEnv, stdio: 'ignore' });
      lifecycle.register(playwright, 'discovery');
      const discoveryCode = await lifecycle.wait(playwright);
      const discovered = JSON.parse(readFileSync(path.join(discoveryDir, 'results.json')));
      if (officialExitCode(discoveryCode, discovered, true) !== 0) {
        require('./oficial-reporter.cjs').writeReport(reportDir, discovered, true);
        process.exitCode = 2;
        return;
      }
    }
    phase = 'isolated-services';
    if (!selection?.list) backend = fork(__filename, ['--server', copy], { cwd: copy, env: commonEnv,
      ...(official ? { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] } : {}) });
    if (backend) lifecycle.register(backend, 'backend');
    const apiPort = backend ? await lifecycle.ready(backend) : 1;
    const frontendPort = await freePort();
    const apiUrl = `http://127.0.0.1:${apiPort}/api`;
    const baseURL = `http://127.0.0.1:${frontendPort}`;
    const env = { ...commonEnv, API_URL: apiUrl, VITE_API_URL: apiUrl, BASE_URL: baseURL,
      CP029_ISOLATED_BACKEND: '1', QA_V137_LOCAL_RUNNER: '1',
      ...(official ? { QA_V137_OFFICIAL: '1', QA_V137_OFFICIAL_GREP: selection.grep,
        QA_V137_SELECTED_CASES: JSON.stringify(selection.cases),
        QA_V137_REPORT_DIR: reportDir, QA_V137_ARTIFACT_DIR: path.join(copy, 'browser-artifacts'),
        QA_V137_LIST_ONLY: selection.list ? '1' : '0', QA_V137_SCOPE: selection.scope || 'full',
        QA_V137_DEFER_DASHBOARD: '1' } : {}) };
    if (!selection?.list) {
      frontend = fork(__filename, ['--frontend', String(frontendPort)], { cwd: FRONTEND_DIR, env,
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      lifecycle.register(frontend, 'frontend');
      await lifecycle.ready(frontend);
      transport = { frontend: baseURL, api: apiUrl, publicPreflight: 'passed' };
    }
    if (interrupted) throw new Error('Interrupted before browser execution.');
    const cli = require.resolve('@playwright/test/cli');
    phase = 'playwright';
    const options = official ? [...(selection.list ? ['--list'] : []), ...(selection.headed ? ['--headed'] : [])]
      : args.length ? args : ['--grep', 'CP-'];
    if (selection?.nativeHtml) nativeStage = createNativeStage(reportDir);
    const playwrightEnv = { ...env, ...(selection?.evidence ? { QA_V137_EVIDENCE: '1' } : {}),
      ...(nativeStage ? { QA_V137_NATIVE_HTML: '1' } : {}) };
    playwright = spawn(process.execPath, [cli, 'test', '--config', 'tests/e2e/playwright.config.js', ...options], {
      cwd: FRONTEND_DIR, env: playwrightEnv, stdio: official ? 'ignore' : 'inherit' });
    lifecycle.register(playwright, 'playwright');
    const code = await lifecycle.wait(playwright);
    if (official) {
      const result = JSON.parse(readFileSync(path.join(reportDir, 'results.json')));
      process.exitCode = officialExitCode(code, result, selection.list);
      if (selection.evidence && !interrupted && process.exitCode === 1) stagedEvidence = readStagedEvidence(env.QA_V137_ARTIFACT_DIR, result);
    } else process.exitCode = code;
  } catch (error) {
    process.exitCode = 2;
    failureDiagnostic ||= error.code === 'MODULE_NOT_FOUND' ? 'tooling-dependency' : 'tooling-prerequisite';
    console.error(official ? 'Official run failed: selection, prerequisites or tooling. See the safe report; no raw authentication diagnostics retained.' : error.message);
  } finally {
    try {
      const cleanup = lifecycle ? await lifecycle.close() : {
        isolatedServicesStopped: true, temporaryCopyRemoved: false, children: [], errors: [],
      };
      if (!cleanup.isolatedServicesStopped || (copy && !cleanup.temporaryCopyRemoved) || cleanup.errors.length) process.exitCode = 2;
      if (official) {
        const Reporter = require('./oficial-reporter.cjs');
        if (!existsSync(path.join(reportDir, 'results.json'))) Reporter.writeReport(reportDir, {
          status: 'tooling-failed', diagnostic: failureDiagnostic || 'tooling-prerequisite', phase, selected: 0, executed: 0, tests: [] }, true);
        let unchanged = false;
        if (hashes) unchanged = JSON.stringify(hashes) === JSON.stringify({
          frontend: sourceHashes(path.join(FRONTEND_DIR, 'src')), backend: sourceHashes(path.join(backendDir, 'src')),
          automation: sourceHashes(__dirname) });
        if (hashes && !unchanged) process.exitCode = 2;
        if (provenance && captureProvenance(FRONTEND_DIR, backendDir).inputFingerprintSha256 !== provenance.inputFingerprintSha256) {
          unchanged = false;
          process.exitCode = 2;
        }
        writeFileSync(path.join(reportDir, 'cleanup.json'), JSON.stringify({
          ...cleanup,
          sourceHashesUnchanged: hashes ? unchanged : null, interrupted,
        }, null, 2), { flag: 'wx' });
        const report = JSON.parse(readFileSync(path.join(reportDir, 'results.json')));
        const evidence = selection?.evidence && hashes && unchanged && !interrupted && process.exitCode === 1 &&
          cleanup.isolatedServicesStopped && cleanup.temporaryCopyRemoved && !cleanup.errors.length ? publishEvidence(reportDir, stagedEvidence) : [];
        const evidenceMissing = selection?.evidence ? missingFailureEvidence(report, evidence) : [];
        let nativeHtmlStatus = selection?.nativeHtml ? 'withheld' : 'off';
        let nativeIndex;
        if (nativeStage && canRetainNativeReport(report, { exitCode: process.exitCode, unchanged, interrupted, cleanup })) {
          try {
            nativeIndex = publishNativeReport(nativeStage);
            nativeHtmlStatus = 'local-only';
          } catch {
            nativeHtmlStatus = 'unavailable';
          }
        }
        const metadata = { startedAt,
          endedAt: new Date().toISOString(), exitCode: process.exitCode || 0,
          command: selection?.nativeHtml ? 'npm.cmd run test:entrega -- --evidence --native-html' : 'npm.cmd run test:e2e:oficial',
          selectedCases: selection?.cases || [], listOnly: selection?.list || false,
          scope: selection?.scope || 'full',
          transport: transport || null,
          versions,
          manifestSha256: createHash('sha256').update(readFileSync(path.join(__dirname, 'oficial-manifest.json'))).digest('hex'),
          provenance: provenance || null,
          evidenceMode: selection?.evidence ? 'local-synthetic-failures' : 'off', evidence, evidenceMissing,
          nativeHtmlStatus,
        };
        writeFileSync(path.join(reportDir, 'metadata.json'), JSON.stringify(metadata, null, 2), { flag: 'wx' });
        Reporter.writeDashboard(reportDir, report, metadata, evidence);
        console.log(`Reportes oficiales (JSON + HTML saneado): ${reportDir}`);
        if (nativeIndex) console.log(`HTML nativo (solo revisión local): ${nativeIndex}`);
        else if (selection?.nativeHtml) console.warn('No se conservó el HTML nativo local.');
        if (evidenceMissing.length) console.warn(`Evidencia incompleta: faltan ${evidenceMissing.length} adjuntos.`);
        console.log(`Seleccionados: ${report.selected}; ejecutados: ${report.executed}; pasaron: ${report.passed || 0}; fallidos: ${report.failed || 0}.`);
        console.log(`Resultado: ${process.exitCode === 0 ? selection?.list ? 'listado, no ejecutado' : 'passed' : 'failed'}; código ${process.exitCode || 0}`);
      }
    } finally {
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', interrupt);
      if (nativeStage) discardNativeStage(nativeStage);
    }
  }
}

module.exports = { OFFICIAL_CASES, OFFICIAL_EXCLUSIONS, OFFICIAL_FILES, MANIFEST, parseOfficialArgs, safeEnvironment,
  createReportDirectory, officialExitCode, frontendOptions, validateManifest };
if (require.main === module) {
  const action = process.argv[2] === '--server' && process.send ? () => startBackend(process.argv[3])
    : process.argv[2] === '--frontend' && process.send ? startFrontend : run;
  action().catch(() => { console.error('Local execution blocked by prerequisites, tooling or report finalization.'); process.exitCode = 2; });
}
