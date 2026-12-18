// Воркер для JavaScript-решений: имитирует то, что нужно ученику от Node —
// require('fs').readFileSync(0), console.log, process.stdout.write и readline.
self.postMessage({ type: 'ready' });

const fmt = (a) => {
  if (typeof a === 'string') return a;
  if (a === undefined) return 'undefined';
  if (typeof a === 'object' && a !== null) { try { return JSON.stringify(a); } catch { return String(a); } }
  return String(a);
};

self.onmessage = ({ data: { id, code, input } }) => {
  let stdout = '';
  let stderr = '';
  let error = false;
  let syntax = false;
  const text = String(input ?? '');
  const lineHandlers = [];
  const closeHandlers = [];
  const exit = { exit: true };
  const consoleShim = {
    log: (...a) => { stdout += `${a.map(fmt).join(' ')}\n`; },
    info: (...a) => { stdout += `${a.map(fmt).join(' ')}\n`; },
    error: (...a) => { stderr += `${a.map(fmt).join(' ')}\n`; },
    warn: (...a) => { stderr += `${a.map(fmt).join(' ')}\n`; },
  };
  const processShim = {
    argv: ['node', 'main.js'],
    env: {},
    stdout: { write: (s) => { stdout += String(s); return true; } },
    stderr: { write: (s) => { stderr += String(s); return true; } },
    stdin: {},
    exit: () => { throw exit; },
  };
  const requireShim = (name) => {
    const m = String(name).replace(/^node:/, '');
    if (m === 'fs') return { readFileSync: () => text };
    if (m === 'readline') {
      return {
        createInterface: () => {
          const rl = {
            on(ev, fn) { if (ev === 'line') lineHandlers.push(fn); if (ev === 'close') closeHandlers.push(fn); return rl; },
            close() {},
          };
          return rl;
        },
      };
    }
    throw new Error(`Модуль «${m}» недоступен в демо-версии`);
  };
  const t0 = performance.now();
  try {
    let fn;
    try {
      fn = new Function('require', 'console', 'process', 'module', 'exports', code);
    } catch (e) {
      syntax = true;
      throw e;
    }
    fn(requireShim, consoleShim, processShim, { exports: {} }, {});
    if (lineHandlers.length || closeHandlers.length) {
      const lines = text.split(/\r?\n/);
      if (lines.at(-1) === '') lines.pop();
      for (const l of lines) lineHandlers.forEach((h) => h(l));
      closeHandlers.forEach((h) => h());
    }
  } catch (e) {
    if (e !== exit) {
      error = true;
      stderr += `${e?.name || 'Error'}: ${e?.message || e}`;
    }
  }
  self.postMessage({ id, stdout, stderr, error, syntax, ms: performance.now() - t0 });
};
