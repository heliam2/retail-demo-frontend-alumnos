const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function createLifecycle({ startupTimeout = 60_000, stopTimeout = 5_000,
  removeOwned = (directory) => fs.rmSync(directory, { recursive: true }) } = {}) {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(tempRoot, 'qa-retail-v137-'));
  const resources = [];
  const interruption = new AbortController();
  let closing;
  const stopped = (child) => child.exitCode !== null || child.signalCode !== null;

  function observe(child, needsReadiness) {
    return new Promise((resolve, reject) => {
      let timer;
      const done = (error, value) => {
        clearTimeout(timer);
        child.removeListener('error', errorHandler);
        child.removeListener('exit', exitHandler);
        child.removeListener('message', messageHandler);
        interruption.signal.removeEventListener('abort', abortHandler);
        error ? reject(error) : resolve(value);
      };
      const errorHandler = () => done(new Error('Isolated service could not start.'));
      const exitHandler = (code) => needsReadiness
        ? done(new Error('Isolated service exited before readiness.')) : done(null, code ?? 1);
      const messageHandler = (port) => {
        if (!needsReadiness) return;
        if (Number.isInteger(port) && port > 0 && port < 65536) done(null, port);
        else done(new Error('Invalid isolated service readiness port.'));
      };
      const abortHandler = () => done(new Error('Interrupted isolated execution.'));
      child.once('error', errorHandler);
      child.once('exit', exitHandler);
      if (needsReadiness) child.once('message', messageHandler);
      interruption.signal.addEventListener('abort', abortHandler, { once: true });
      if (interruption.signal.aborted) return abortHandler();
      if (stopped(child)) return exitHandler(child.exitCode);
      if (needsReadiness) timer = setTimeout(() => done(new Error('Isolated service startup timed out.')), startupTimeout);
    });
  }

  function stopChild({ child, label }) {
    return new Promise((resolve) => {
      const result = () => ({ label, pid: child.pid || null, stopped: stopped(child) });
      if (stopped(child) || !child.pid) return resolve(result());
      let timer, deadline;
      const finish = () => { clearTimeout(timer); clearTimeout(deadline); resolve(result()); };
      const terminate = () => {
        // Limit termination to a PID owned by this invocation, including browsers.
        if (process.platform === 'win32') spawnSync('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        else child.kill('SIGKILL');
      };
      child.once('exit', finish);
      timer = setTimeout(terminate, stopTimeout);
      deadline = setTimeout(finish, stopTimeout + 5_000);
      if (child.connected) child.disconnect();
      else if (process.platform === 'win32') terminate();
      else child.kill('SIGTERM');
    });
  }

  async function close() {
    if (closing) return closing;
    closing = (async () => {
      const errors = [], children = [];
      for (const resource of [...resources].reverse()) {
        try { children.push(await stopChild(resource)); }
        catch { children.push({ label: resource.label, pid: resource.child.pid || null, stopped: false }); errors.push('An owned child could not be stopped.'); }
      }
      try {
        const resolved = fs.realpathSync(directory);
        if (resolved !== directory || path.dirname(resolved) !== tempRoot ||
            !path.basename(resolved).startsWith('qa-retail-v137-') || fs.lstatSync(directory).isSymbolicLink()) {
          throw new Error('Unsafe fixture cleanup path.');
        }
        removeOwned(resolved);
      } catch { errors.push('Owned temporary copy cleanup was not verified.'); }
      return { isolatedServicesStopped: children.every((child) => child.stopped),
        temporaryCopyRemoved: !fs.existsSync(directory), children, errors };
    })();
    return closing;
  }

  return { directory, register(child, label) { resources.push({ child, label }); return child; },
    ready: (child) => observe(child, true), wait: (child) => observe(child, false),
    interrupt: () => interruption.abort(), close };
}

module.exports = { createLifecycle };
