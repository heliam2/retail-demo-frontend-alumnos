const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

function fingerprint(inputs) {
  const canonical = inputs.map(({ repository, path: filename, bytes, sha256 }) =>
    ({ repository, path: filename, bytes, sha256 }))
    .sort((a, b) => (a.repository + '/' + a.path).localeCompare(b.repository + '/' + b.path, 'en'));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

function captureProvenance(frontendDir, backendDir) {
  const repositories = {}, inputs = [];
  for (const [repository, root] of [['frontend', frontendDir], ['backend', backendDir]]) {
    const git = (args) => {
      const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true });
      if (result.status !== 0) throw new Error('Cannot identify a candidate Git snapshot.');
      return result.stdout.trim();
    };
    repositories[repository] = { commit: git(['rev-parse', 'HEAD']), dirty: git(['status', '--porcelain']).length > 0 };
    function add(relative) {
      const full = path.join(root, relative);
      if (fs.lstatSync(full).isSymbolicLink()) throw new Error('Linked execution inputs are not allowed.');
      const content = fs.readFileSync(full);
      inputs.push({ repository, path: relative.replaceAll('\\', '/'), bytes: content.length,
        sha256: createHash('sha256').update(content).digest('hex') });
    }
    for (const directory of ['src', 'tests']) {
      for (const relative of fs.readdirSync(path.join(root, directory), { recursive: true }).sort()) {
        const filename = path.join(directory, relative);
        if (fs.statSync(path.join(root, filename)).isFile()) add(filename);
      }
    }
    for (const filename of ['package.json', 'package-lock.json', 'index.html', 'vite.config.js',
      'postcss.config.js', 'tailwind.config.js', 'openapi.yaml', 'eslint.config.js']) {
      if (fs.existsSync(path.join(root, filename))) add(filename);
    }
  }
  inputs.sort((a, b) => (a.repository + '/' + a.path).localeCompare(b.repository + '/' + b.path, 'en'));
  return { schemaVersion: 1, repositories, inputs, inputFingerprintSha256: fingerprint(inputs) };
}

module.exports = { captureProvenance, fingerprint };
