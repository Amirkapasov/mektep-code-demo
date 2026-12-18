// Воркер с Python (Pyodide). Каждый запуск — чистое пространство имён, stdin/stdout — строки.
import { loadPyodide } from '../vendor/pyodide/pyodide.mjs';

// Ошибки форматирует сам Python, оставляя в трассировке только строки из main.py.
const HELPER = `
import linecache as _lc
import traceback as _tb

def _mektep_run(src, g):
    _lc.cache['main.py'] = (len(src), None, src.splitlines(True), 'main.py')
    try:
        code = compile(src, 'main.py', 'exec')
    except (SyntaxError, ValueError) as e:
        return ('syntax', ''.join(_tb.format_exception_only(type(e), e)))
    try:
        exec(code, g)
    except SystemExit:
        return ('ok', '')
    except BaseException as e:
        frames = [f for f in _tb.extract_tb(e.__traceback__) if f.filename == 'main.py']
        text = 'Traceback (most recent call last):\\n' + ''.join(_tb.format_list(frames)) + ''.join(_tb.format_exception_only(type(e), e))
        return ('error', text)
    return ('ok', '')
`;

let py;
let runner;
try {
  py = await loadPyodide({ indexURL: new URL('../vendor/pyodide/', import.meta.url).href });
  py.runPython(HELPER);
  runner = py.globals.get('_mektep_run');
  self.postMessage({ type: 'ready' });
} catch (e) {
  self.postMessage({ type: 'fatal', message: String(e?.message || e) });
}

self.onmessage = ({ data: { id, code, input } }) => {
  const decoder = new TextDecoder();
  let stdout = '';
  let stderr = '';
  py.setStdout({ write: (buf) => { stdout += decoder.decode(buf, { stream: true }); return buf.length; } });
  py.setStderr({ write: (buf) => { stderr += new TextDecoder().decode(buf); return buf.length; } });
  const bytes = new TextEncoder().encode(String(input ?? ''));
  let pos = 0;
  py.setStdin({
    read(buf) {
      const n = Math.min(buf.length, bytes.length - pos);
      buf.set(bytes.subarray(pos, pos + n));
      pos += n;
      return n;
    },
  });
  const globals = py.globals.get('dict')();
  globals.set('__name__', '__main__');
  const t0 = performance.now();
  let kind = 'ok';
  try {
    const res = runner(code, globals);
    const [k, text] = res.toJs();
    res.destroy();
    kind = k;
    stderr += text;
  } catch (e) {
    kind = 'error';
    stderr += String(e?.message || e);
  } finally {
    try { py.runPython('import sys\nsys.stdout.flush()\nsys.stderr.flush()'); } catch { /* ничего */ }
    globals.destroy();
  }
  const ms = performance.now() - t0;
  self.postMessage({ id, stdout, stderr: stderr.replace(/\n+$/, ''), error: kind !== 'ok', syntax: kind === 'syntax', ms });
};
