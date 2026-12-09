const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

test('provenance records both Git identities and portable input hashes with a canonical fingerprint', () => {
  const { captureProvenance, fingerprint } = require('../e2e/local-provenance.cjs');
  const frontendDir = path.resolve(__dirname, '../..');
  const backendDir = path.resolve(frontendDir, '../retail-demo-backend-alumnos');
  const evidence = captureProvenance(frontendDir, backendDir);
  assert.equal(evidence.schemaVersion, 1);
  for (const repo of ['frontend', 'backend']) {
    assert.match(evidence.repositories[repo].commit, /^[a-f0-9]{40}$/);
    assert.equal(typeof evidence.repositories[repo].dirty, 'boolean');
    assert.ok(evidence.inputs.some((input) => input.repository === repo && input.path === 'package-lock.json'));
  }
  assert.ok(evidence.inputs.some((input) => input.repository === 'frontend' && input.path === 'index.html'));
  assert.ok(evidence.inputs.some((input) => input.path === 'tests/e2e/playwright.config.js'));
  assert.ok(evidence.inputs.every((input) => !path.isAbsolute(input.path) && !input.path.includes('\\')));
  assert.equal(evidence.inputFingerprintSha256, fingerprint(evidence.inputs));
  assert.equal(fingerprint([...evidence.inputs].reverse()), evidence.inputFingerprintSha256);
  assert.notEqual(fingerprint([{ ...evidence.inputs[0], sha256: 'changed' }, ...evidence.inputs.slice(1)]), evidence.inputFingerprintSha256);
});
