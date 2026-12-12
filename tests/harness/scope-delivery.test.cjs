const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseOfficialArgs, OFFICIAL_FILES, MANIFEST } = require('../e2e/local-v137.cjs');

test('only the two delivery browser specs exist and all official entrypoints select them', () => {
  const expected = ['checkout/despacho-santiago.spec.js', 'checkout/iva-cotizacion.spec.js'];
  const e2e = path.resolve(__dirname, '../e2e');
  const specs = fs.readdirSync(e2e, { recursive: true })
    .filter(name => /\.spec\.[cm]?[jt]sx?$/i.test(name)).map(name => name.replaceAll('\\', '/')).sort();
  assert.deepEqual(specs, expected);
  assert.deepEqual([...OFFICIAL_FILES].sort(), expected);
  assert.deepEqual(MANIFEST.map(row => row.variant).sort(), ['CP-023-01', 'CP-069-01']);
  assert.deepEqual(parseOfficialArgs([]).cases, ['CP-023', 'CP-069']);
  assert.equal(parseOfficialArgs([]).scope, 'candidatos-si');
  const { scripts } = require('../../package.json');
  assert.ok(!scripts['test:e2e:demo'] && !scripts['test:e2e:ui']);
  for (const cp of ['CP-010', 'CP-015', 'CP-028', 'CP-039', 'CP-061', 'CP-070']) {
    assert.throws(() => parseOfficialArgs([cp]), /out of scope/i);
  }
});
