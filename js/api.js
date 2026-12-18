// HTTP-клиент, live-сокет и глобальное состояние.
import { useEffect, useState } from '/vendor/preact.js';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method, body } = {}) {
  const res = await fetch(`/api${path}`, {
    method: method || (body !== undefined ? 'POST' : 'GET'),
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = await res.json(); } catch { /* пустой ответ */ }
  if (!res.ok) {
    if (res.status === 401 && store.get().user) store.set({ user: null });
    throw new ApiError(res.status, data?.error, data?.message || `Ошибка ${res.status}`);
  }
  return data;
}
api.put = (path, body) => api(path, { method: 'PUT', body });
api.del = (path) => api(path, { method: 'DELETE' });
api.post = (path, body = {}) => api(path, { method: 'POST', body });

// ── Простое хранилище с подпиской ──────────────────────────────────────────
function createStore(initial) {
  let state = initial;
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      subs.forEach((fn) => fn(state));
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

export const store = createStore({
  user: undefined,      // undefined — ещё не знаем, null — не вошёл
  info: null,           // { appName, schoolName, demo }
  deviceId: null,
  watched: false,       // учитель смотрит экран
  locked: null,         // { title, text } — блокировка экрана учителем
  handRaised: false,
  hands: [],            // для учителя: поднятые руки
  live: false,          // соединение realtime
});

export function useStore(selector = (s) => s) {
  const [value, setValue] = useState(() => selector(store.get()));
  useEffect(() => {
    const off = store.subscribe((s) => setValue(() => selector(s)));
    setValue(() => selector(store.get())); // то, что изменилось между рендером и подпиской
    return off;
  }, []);
  return value;
}

// ── Realtime ───────────────────────────────────────────────────────────────
const handlers = new Map();
let ws = null;
let queue = [];
let retry = 1000;
let wanted = false;

export function liveOn(type, fn) {
  if (!handlers.has(type)) handlers.set(type, new Set());
  handlers.get(type).add(fn);
  return () => handlers.get(type)?.delete(fn);
}

export function useLive(type, fn, deps = []) {
  useEffect(() => liveOn(type, fn), deps);
}

export function liveSend(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  else queue.push(msg);
}

export function liveConnect() {
  wanted = true;
  if (ws && ws.readyState <= 1) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws/live`);
  ws.onopen = () => {
    retry = 1000;
    store.set({ live: true });
    const pending = queue;
    queue = [];
    pending.forEach((m) => ws.send(JSON.stringify(m)));
    emit({ type: 'reconnected' });
  };
  ws.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    emit(msg);
  };
  ws.onclose = () => {
    store.set({ live: false });
    ws = null;
    if (wanted) setTimeout(liveConnect, retry);
    retry = Math.min(retry * 2, 15000);
  };
}

export function liveDisconnect() {
  wanted = false;
  queue = [];
  ws?.close();
}

function emit(msg) {
  handlers.get(msg.type)?.forEach((fn) => { try { fn(msg); } catch (err) { console.error(err); } });
  handlers.get('*')?.forEach((fn) => fn(msg));
}

// ── Десктоп-программа (Electron) ───────────────────────────────────────────
export async function desktopDeviceId() {
  const d = window.mektepDesktop;
  if (!d) return null;
  try {
    const info = typeof d.getInfo === 'function' ? await d.getInfo() : null;
    return info?.deviceId || d.deviceId || null;
  } catch {
    return d.deviceId || null;
  }
}
