// Diagnostic codes only: never retain browser messages, stacks, payloads or DOM.
window.__qaMount = { phase: 'html', code: null };
function recordMountError(error) {
  const name = ['TypeError', 'SyntaxError', 'ReferenceError', 'RangeError', 'Error'].includes(error?.name) ? error.name : 'module-error';
  window.__qaMount = { phase: 'module-error', code: name };
}
window.addEventListener('error', event => recordMountError(event.error));
window.addEventListener('unhandledrejection', event => recordMountError(event.reason));
