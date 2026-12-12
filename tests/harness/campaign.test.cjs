const test = require('node:test');
const assert = require('node:assert/strict');
const { parseOfficialArgs } = require('../e2e/local-v137.cjs');
test('strict Playwright selection contains only the two checkout defect regressions', () => {
  const selection = parseOfficialArgs(['--scope', 'candidatos-si']);
  assert.deepEqual(selection.cases, ['CP-023', 'CP-069']);
  assert.equal(selection.scope, 'candidatos-si');
  assert.deepEqual(parseOfficialArgs(['--scope', 'candidatos-si', 'CP-069']).cases, ['CP-069']);
  for (const removed of ['CP-075', 'CP-076']) {
    assert.throws(() => parseOfficialArgs([removed]), /out of scope/i);
  }
  assert.throws(() => parseOfficialArgs(['--scope', 'candidatos-si', 'CP-010']));
  assert.throws(() => parseOfficialArgs(['--scope', 'candidatos-si', 'CP-031']), /out of scope/i);
  assert.throws(() => parseOfficialArgs(['--scope', 'unknown']));
});
