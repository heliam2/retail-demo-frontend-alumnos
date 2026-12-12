// Visual attachments are opt-in and never copied from an unowned browser run.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const EVIDENCE_CASES = Object.freeze(['CP-023', 'CP-069']);
const indexName = 'qa-visual-index.json';
const types = { png: { mime: 'image/png', attachment: 'screenshot', max: 4 * 1024 ** 2, magic: '89504e470d0a1a0a' },
  webm: { mime: 'video/webm', attachment: 'video', max: 8 * 1024 ** 2, magic: '1a45dfa3' } };

function evidenceEnabled(env) {
  if (env.QA_V137_EVIDENCE !== '1') return false;
  const frontend = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(env.BASE_URL || '');
  const api = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/api$/.exec(env.API_URL || '');
  let cases;
  try { cases = JSON.parse(env.QA_V137_SELECTED_CASES); } catch { /* reject below */ }
  if (env.QA_V137_LOCAL_RUNNER !== '1' || env.QA_V137_OFFICIAL !== '1' || env.QA_V137_LIST_ONLY !== '0' ||
      env.CP029_ISOLATED_BACKEND !== '1' || env.QA_V137_SCOPE !== 'candidatos-si' ||
      !frontend || !api || +frontend[1] > 65535 || +api[1] > 65535 || frontend[1] === api[1] ||
      env.API_URL !== env.VITE_API_URL || !env.QA_V137_FIXTURE_KEY || !env.QA_V137_ARTIFACT_DIR ||
      !Array.isArray(cases) || cases.length !== EVIDENCE_CASES.length || !EVIDENCE_CASES.every(cp => cases.includes(cp))) {
    throw new Error('Visual evidence requires the isolated official loopback campaign.');
  }
  return true;
}

function describeAttachments(variant, attachments, artifactDir) {
  const files = [];
  if (!/^CP-\d{3}-\d{2}$/.test(variant) || !EVIDENCE_CASES.includes(variant.slice(0, 6))) return files;
  for (const [type, meta] of Object.entries(types)) {
    const file = attachments.find(a => a.name === meta.attachment && a.contentType === meta.mime &&
      typeof a.path === 'string' && path.extname(a.path) === `.${type}`);
    if (file) files.push({ variant, type, source: path.relative(artifactDir, file.path) });
  }
  return files;
}

function confinedFile(root, candidate, max) {
  const absolute = path.resolve(root, candidate);
  if (!absolute.startsWith(root + path.sep) || fs.realpathSync(absolute) !== absolute) throw new Error('Unsafe evidence path');
  const info = fs.lstatSync(absolute);
  if (!info.isFile() || info.nlink !== 1 || info.size < 1 || info.size > max) throw new Error('Unsafe evidence file');
  return fs.readFileSync(absolute);
}

function readStagedEvidence(artifactDir, report) {
  try {
    const root = path.resolve(artifactDir);
    if (fs.realpathSync(root) !== root || !fs.lstatSync(root).isDirectory()) return [];
    const list = JSON.parse(confinedFile(root, indexName, 16 * 1024));
    if (!Array.isArray(list) || list.length > 12) return [];
    const failed = new Set(report.tests.filter(row => row.status === 'failed' && row.diagnostic === 'assertion').map(row => row.variant));
    const kept = [];
    for (const entry of list) {
      const { variant, type, source } = entry;
      const meta = Object.hasOwn(types, type) && types[type];
      if (!meta || !/^CP-\d{3}-\d{2}$/.test(variant) || !EVIDENCE_CASES.includes(variant.slice(0, 6)) ||
          !failed.has(variant) || typeof source !== 'string' || path.isAbsolute(source) || path.extname(source) !== `.${type}` ||
          kept.some(file => file.variant === variant && file.type === type)) continue;
      const buffer = confinedFile(root, source, meta.max);
      if (!buffer.subarray(0, meta.magic.length / 2).equals(Buffer.from(meta.magic, 'hex'))) continue;
      kept.push({ variant, type, buffer });
    }
    return kept;
  } catch { return []; } // Fail closed; no raw file paths or error information escape staging.
}

function publishEvidence(reportDir, files) {
  if (!files.length) return [];
  const dir = path.join(reportDir, 'evidence');
  fs.mkdirSync(dir, { mode: 0o700 });
  return files.map(({ variant, type, buffer }) => {
    const basename = `${variant}.${type}`;
    fs.writeFileSync(path.join(dir, basename), buffer, { flag: 'wx', mode: 0o600 });
    return { variant, type, path: `evidence/${basename}`, bytes: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex') };
  });
}

function missingFailureEvidence(report, evidence) {
  return report.tests.filter(row => row.status === 'failed' && row.diagnostic === 'assertion' &&
    /^CP-\d{3}-\d{2}$/.test(row.variant) && EVIDENCE_CASES.includes(row.variant.slice(0, 6)))
    .flatMap(({ variant }) => Object.keys(types)
      .filter(type => !evidence.some(file => file.variant === variant && file.type === type))
      .map(type => ({ variant, type })));
}

module.exports = { EVIDENCE_CASES, indexName, evidenceEnabled, describeAttachments, readStagedEvidence, publishEvidence,
  missingFailureEvidence };
