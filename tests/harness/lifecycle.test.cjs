const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

function service(fail = false) {
  const code = fail ? 'process.exit(17)' : `const server=require('node:net').createServer();
    server.listen(0,'127.0.0.1',()=>process.send(server.address().port));
    process.on('disconnect',()=>server.close(()=>process.exit(0)));`;
  return spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true });
}
const closed = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port });
  socket.once('connect', () => { socket.destroy(); resolve(false); });
  socket.once('error', () => resolve(true));
});

for (const failure of ['backend', 'frontend', 'interruption']) {
  test(`${failure} startup/interruption closes owned children, ports and temporary copies without changing sources`, async () => {
    const { createLifecycle } = require('../e2e/local-lifecycle.cjs');
    const lifecycle = createLifecycle({ startupTimeout: 3000, stopTimeout: 1000 });
    const source = fs.readFileSync(__filename);
    let port;
    try {
      const backend = lifecycle.register(service(failure === 'backend'), 'backend');
      if (failure === 'backend') await assert.rejects(lifecycle.ready(backend), /start|readiness|exit/i);
      else {
        port = await lifecycle.ready(backend);
        if (failure === 'frontend') {
          const frontend = lifecycle.register(service(true), 'frontend');
          await assert.rejects(lifecycle.ready(frontend), /start|readiness|exit/i);
        } else {
          const pending = lifecycle.wait(backend);
          lifecycle.interrupt();
          await assert.rejects(pending, /interrupt/i);
        }
      }
    } finally {
      const cleanup = await lifecycle.close();
      assert.equal(cleanup.isolatedServicesStopped, true);
      assert.equal(cleanup.temporaryCopyRemoved, true);
      assert.ok(cleanup.children.every((child) => child.stopped));
      assert.equal(fs.existsSync(lifecycle.directory), false);
      if (port) assert.equal(await closed(port), true);
      assert.deepEqual(fs.readFileSync(__filename), source);
    }
  });
}

test('cleanup failures are reported truthfully instead of success', async () => {
  const { createLifecycle } = require('../e2e/local-lifecycle.cjs');
  const lifecycle = createLifecycle({ removeOwned: () => { throw new Error('synthetic removal failure'); } });
  try {
    const cleanup = await lifecycle.close();
    assert.equal(cleanup.temporaryCopyRemoved, false);
    assert.equal(cleanup.isolatedServicesStopped, true);
    assert.equal(cleanup.errors.length, 1);
    assert.ok(fs.existsSync(lifecycle.directory));
  } finally {
    const resolved = fs.realpathSync(lifecycle.directory);
    assert.equal(path.dirname(resolved), fs.realpathSync(require('node:os').tmpdir()));
    assert.ok(path.basename(resolved).startsWith('qa-retail-v137-'));
    fs.rmSync(resolved, { recursive: true });
  }
});
