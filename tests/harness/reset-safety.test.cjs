const test = require('node:test');
const assert = require('node:assert/strict');

const keys = ['API_URL', 'VITE_API_URL', 'QA_V137_LOCAL_RUNNER', 'CP029_ISOLATED_BACKEND', 'QA_V137_FIXTURE_KEY'];
const valid = { API_URL: 'http://127.0.0.1:43123/api', VITE_API_URL: 'http://127.0.0.1:43123/api',
  QA_V137_LOCAL_RUNNER: '1', CP029_ISOLATED_BACKEND: '1', QA_V137_FIXTURE_KEY: 'owned-synthetic-key' };

async function withEnvironment(values, action) {
  const before = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) values[key] === undefined ? delete process.env[key] : process.env[key] = values[key];
    const fixtures = await import('../e2e/support/datos/fixtures.js?control=' + Math.random());
    return await action(fixtures);
  } finally {
    for (const key of keys) before[key] === undefined ? delete process.env[key] : process.env[key] = before[key];
  }
}

function transport({ status = 200, body = { isolated: true }, error } = {}) {
  const calls = [];
  return { calls,
    async get(url, options) { calls.push({ method: 'GET', url, options }); if (error) throw new Error(error);
      return { status: () => status, json: async () => body }; },
    async post(url, options) { calls.push({ method: 'POST', url, options });
      return { status: () => 200, ok: () => true, json: async () => ({ status: 'reset' }) }; },
  };
}

test('reset refuses missing ownership configuration and noncanonical targets before any HTTP', async () => {
  const invalid = keys.map((key) => ({ ...valid, [key]: undefined }));
  for (const target of ['http://localhost:43123/api', 'http://127.0.0.1:0/api', 'http://127.0.0.1:65536/api',
    'https://127.0.0.1:43123/api', 'http://127.0.0.1:43123/api/', 'http://remote.test/api',
    'http://user:pass@127.0.0.1:43123/api', 'http://127.0.0.1:43123/api?x=1']) {
    invalid.push({ ...valid, API_URL: target, VITE_API_URL: target });
  }
  invalid.push({ ...valid, VITE_API_URL: 'http://127.0.0.1:43124/api' }, { ...valid, QA_V137_FIXTURE_KEY: ' ' });
  for (const env of invalid) await withEnvironment(env, async ({ resetearSistema }) => {
    const request = transport();
    await assert.rejects(resetearSistema(request), /aislad|loopback|runner|API|fixture/i);
    assert.equal(request.calls.length, 0);
  });
});

test('failed ownership handshake cannot send a reset POST, including redirects and transport failures', async () => {
  for (const response of [{ status: 404 }, { status: 302 }, { body: { isolated: false } },
    { body: { isolated: true, unexpected: true } }, { error: 'handshake unavailable' }]) {
    await withEnvironment(valid, async ({ resetearSistema }) => {
      const request = transport(response);
      await assert.rejects(resetearSistema(request));
      assert.equal(request.calls.filter((call) => call.method === 'POST').length, 0);
    });
  }
});

test('reset verifies the fixture secret without redirects before the sole reset POST', async () => {
  await withEnvironment(valid, async ({ resetearSistema }) => {
    const request = transport();
    assert.deepEqual(await resetearSistema(request), { status: 'reset' });
    assert.deepEqual(request.calls.map((call) => call.method), ['GET', 'POST']);
    assert.equal(request.calls[0].url, 'http://127.0.0.1:43123/__qa_v137/context');
    assert.deepEqual(request.calls[0].options, { headers: { 'x-qa-fixture': valid.QA_V137_FIXTURE_KEY }, maxRedirects: 0 });
    assert.equal(request.calls[1].options.maxRedirects, 0);
  });
});
