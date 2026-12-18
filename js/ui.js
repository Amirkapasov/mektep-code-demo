// Общие компоненты интерфейса.
import { html, render, useEffect, useRef, useState, useCallback } from '/vendor/preact.js';

import { Icon, achIcon, hasIcon, policyIcon } from './icons.js';

export { html, useEffect, useRef, useState, useCallback };
export { Icon, achIcon, policyIcon };

export const go = (to) => { location.hash = to; };

export function greeting(fullName) {
  const h = new Date().getHours();
  const word = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
  return `${word}, ${firstName(fullName)}!`;
}

// ── Форматирование ─────────────────────────────────────────────────────────
const rtf = new Intl.RelativeTimeFormat('ru', { numeric: 'auto' });
export function timeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'только что';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), 'day');
  return fmtDate(iso);
}
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : '');
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '');

export function dueLabel(iso) {
  const ms = Date.parse(iso) - Date.now();
  if (ms < 0) return { text: `срок прошёл ${fmtDate(iso)}`, soon: true };
  const h = ms / 3600000;
  if (h < 24) return { text: `сдать через ${Math.max(1, Math.round(h))} ч`, soon: true };
  return { text: `до ${fmtDateTime(iso)}`, soon: h < 48 };
}

export function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
export const days = (n) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;

export function toLocalInput(iso) {
  const d = iso ? new Date(iso) : new Date();
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ── Безопасный мини-markdown ──────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function inline(s) {
  return s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>');
}
export function mdToHtml(src) {
  const out = [];
  const blocks = String(src ?? '').replace(/\r\n/g, '\n').split(/```/);
  blocks.forEach((block, i) => {
    if (i % 2 === 1) {
      out.push(`<pre><code>${esc(block.replace(/^[a-z]*\n/, ''))}</code></pre>`);
      return;
    }
    for (const para of esc(block).split(/\n{2,}/)) {
      const t = para.trim();
      if (!t) continue;
      const lines = t.split('\n');
      if (lines.every((l) => /^\s*[-*] /.test(l))) out.push(`<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`);
      else out.push(`<p>${inline(lines.join('<br>'))}</p>`);
    }
  });
  return out.join('');
}
export const Md = ({ text, class: cls = 'md' }) => html`<div class=${cls} dangerouslySetInnerHTML=${{ __html: mdToHtml(text) }} />`;

// ── Мелкие компоненты ──────────────────────────────────────────────────────
export function Avatar({ name = '?', color = '#0891b2', size = 34 }) {
  const parts = String(name).trim().split(/\s+/);
  const initials = (parts.length > 1 ? parts[1][0] + parts[0][0] : parts[0].slice(0, 2)) || '?';
  return html`<span class="avatar" style=${{ width: `${size}px`, height: `${size}px`, background: color, fontSize: `${Math.round(size * 0.38)}px` }}>${initials}</span>`;
}

/** «Сейтқали Айгерім» → «Айгерім С.» */
export function shortName(full) {
  const p = String(full || '').trim().split(/\s+/);
  return p.length > 1 ? `${p[1]} ${p[0][0]}.` : p[0];
}
export function firstName(full) {
  const p = String(full || '').trim().split(/\s+/);
  return p.length > 1 ? p[1] : p[0];
}

export const DIFF = { easy: ['Лёгкая', 'b-easy'], medium: ['Средняя', 'b-medium'], hard: ['Сложная', 'b-hard'] };
export const Difficulty = ({ value }) => html`<span class="badge ${DIFF[value]?.[1]}">${DIFF[value]?.[0] || value}</span>`;
export const KIND = { homework: ['Домашка', 'b-brand', 'home'], classwork: ['Классная', 'b-violet', 'school'], exam: ['Контрольная', 'b-bad', 'file-check'] };
export const Kind = ({ value }) => html`<span class="badge ${KIND[value]?.[1]}"><${Icon} name=${KIND[value]?.[2]} size=${13} />${KIND[value]?.[0]}</span>`;
// ── Оценки ────────────────────────────────────────────────────────────────
/** Оттенок оценки: «отлично», «хорошо», «удовлетворительно», «плохо» — для 5- и 10-балльной шкалы. */
export function gradeTone(g, scale = 5) {
  if (g == null) return '';
  const p = scale === 10 ? g / 10 : (g - 1) / 4;
  return p >= 0.85 ? 'gr5' : p >= 0.65 ? 'gr4' : p >= 0.4 ? 'gr3' : 'gr2';
}
export const Grade = ({ value, scale = 5, manual, big }) => (value == null ? null
  : html`<span class="grade ${gradeTone(value, scale)} ${big ? 'big' : ''}" title=${manual ? 'Оценка учителя' : 'Оценка по результату'}>${value}${manual ? html`<i class="grade-dot"></i>` : ''}</span>`);
export const avgFmt = (x) => (x == null ? '—' : String(x).replace('.', ','));

export const VERDICT = {
  accepted: ['Принято', 'b-ok', 'check'], wrong_answer: ['Неверный ответ', 'b-bad', 'x'], runtime_error: ['Ошибка выполнения', 'b-bad', 'alert'],
  time_limit: ['Превышено время', 'b-warn', 'timer'], compile_error: ['Синтаксическая ошибка', 'b-bad', 'code'], system_error: ['Ошибка проверки', 'b-warn', 'alert'],
};
export const Verdict = ({ value }) => html`<span class="badge ${VERDICT[value]?.[1]}"><${Icon} name=${VERDICT[value]?.[2]} size=${13} />${VERDICT[value]?.[0] || value}</span>`;
export const MODE = { open: ['Чёрный список', 'b-ok'], whitelist: ['Белый список', 'b-warn'], offline: ['Только платформа', 'b-bad'] };

export const Spinner = () => html`<div class="spinner"></div>`;
/** Пустое состояние; icon — имя иконки из icons.js */
export const Empty = ({ icon = 'inbox', title, children }) => html`<div class="empty"><div class="big"><${Icon} name=${hasIcon(icon) ? icon : 'inbox'} size=${26} /></div><div class="bold">${title}</div><div class="small">${children}</div></div>`;
export const Progress = ({ value = 0, kind = '' }) => html`<div class="progress ${kind}"><i style=${{ width: `${Math.max(0, Math.min(100, value * 100))}%` }}></i></div>`;

export function Tabs({ tabs, value, onChange }) {
  return html`<div class="tabs">${tabs.map(([id, label]) => html`<button class=${value === id ? 'on' : ''} onClick=${() => onChange(id)}>${label}</button>`)}</div>`;
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return html`<div class="modal-backdrop" onMouseDown=${(e) => e.target === e.currentTarget && onClose?.()}>
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head"><h2>${title}</h2>${onClose && html`<button class="btn btn-ghost btn-icon" onClick=${onClose} aria-label="Закрыть"><${Icon} name="x" size=${18} /></button>`}</div>
      <div class="modal-body">${children}</div>
      ${footer && html`<div class="modal-foot">${footer}</div>`}
    </div>
  </div>`;
}

// ── Тосты и диалоги (императивно) ──────────────────────────────────────────
let toastHost = null;
const toasts = [];
function renderToasts() {
  if (!toastHost) { toastHost = document.createElement('div'); document.body.appendChild(toastHost); }
  render(html`<div class="toasts">${toasts.map((t) => html`<div key=${t.id} class="toast ${t.kind || ''}" onClick=${() => { t.onClick?.(); dismiss(t.id); }}>
    ${t.icon && hasIcon(t.icon) && html`<span class="t-ico"><${Icon} name=${t.icon} size=${18} /></span>`}
    <div><div class="t-title">${t.title}</div>${t.text && html`<div class="t-text">${t.text}</div>`}</div>
  </div>`)}</div>`, toastHost);
}
function dismiss(id) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) { toasts.splice(i, 1); renderToasts(); }
}
export function toast(title, { text, kind, icon, timeout = 4500, onClick } = {}) {
  const id = Math.random().toString(36).slice(2);
  toasts.push({ id, title, text, kind, icon, onClick });
  if (toasts.length > 5) toasts.shift();
  renderToasts();
  setTimeout(() => dismiss(id), timeout);
}
export const toastError = (e) => toast(e?.message || 'Ошибка', { kind: 'bad', icon: 'alert' });

let dialogHost = null;
/** Открыть модалку как промис: openDialog((close) => html`...`) */
export function openDialog(renderFn) {
  if (!dialogHost) { dialogHost = document.createElement('div'); document.body.appendChild(dialogHost); }
  return new Promise((resolve) => {
    const close = (v) => { render(null, dialogHost); resolve(v); };
    render(renderFn(close), dialogHost);
  });
}

export function confirmDialog(title, text, { ok = 'Да', danger } = {}) {
  return openDialog((close) => html`<${Modal} title=${title} onClose=${() => close(false)}
    footer=${html`<button class="btn" onClick=${() => close(false)}>Отмена</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" onClick=${() => close(true)}>${ok}</button>`}>
    <p class="soft">${text}</p>
  <//>`);
}

export function promptDialog(title, { label, placeholder, value = '', multiline, ok = 'Отправить' } = {}) {
  return openDialog((close) => {
    function Body() {
      const [v, setV] = useState(value);
      const submit = () => v.trim() && close(v.trim());
      return html`<${Modal} title=${title} onClose=${() => close(null)}
        footer=${html`<button class="btn" onClick=${() => close(null)}>Отмена</button><button class="btn btn-primary" onClick=${submit}>${ok}</button>`}>
        <label class="field"><span>${label}</span>
          ${multiline
    ? html`<textarea class="textarea" rows="4" placeholder=${placeholder} value=${v} onInput=${(e) => setV(e.target.value)} autofocus />`
    : html`<input class="input" placeholder=${placeholder} value=${v} onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && submit()} autofocus />`}
        </label>
      <//>`;
    }
    return html`<${Body} />`;
  });
}

// ── Хук загрузки данных ────────────────────────────────────────────────────
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const reload = useCallback(async (silent) => {
    if (!silent) setState((s) => ({ ...s, loading: true }));
    try { setState({ loading: false, data: await fn(), error: null }); } catch (error) { setState({ loading: false, data: null, error }); }
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload, setData: (data) => setState((s) => ({ ...s, data: typeof data === 'function' ? data(s.data) : data })) };
}

export function Loader({ state, children }) {
  if (state.error) return html`<div class="alert bad">${state.error.message}</div>`;
  if (state.loading && !state.data) return html`<${Spinner} />`;
  return children(state.data);
}

// ── Редактор кода (CodeMirror 5) ───────────────────────────────────────────
export function CodeEditor({ value, language = 'python', onChange, readOnly = false, size = '', onSubmit }) {
  const host = useRef(null);
  const cm = useRef(null);
  const cbs = useRef({});
  cbs.current = { onChange, onSubmit };
  useEffect(() => {
    const ed = window.CodeMirror(host.current, {
      value: value ?? '', mode: language, lineNumbers: true, indentUnit: language === 'python' ? 4 : 2, tabSize: 4,
      readOnly, matchBrackets: true, autoCloseBrackets: !readOnly, lineWrapping: false, viewportMargin: size === 'auto' ? Infinity : 10,
      extraKeys: {
        Tab: (c) => (c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection(' '.repeat(c.getOption('indentUnit')), 'end')),
        'Shift-Tab': (c) => c.indentSelection('subtract'),
        'Ctrl-Enter': () => cbs.current.onSubmit?.(),
        'Cmd-Enter': () => cbs.current.onSubmit?.(),
      },
    });
    ed.on('change', () => cbs.current.onChange?.(ed.getValue()));
    cm.current = ed;
    setTimeout(() => ed.refresh(), 0);
    return () => { host.current && (host.current.innerHTML = ''); };
  }, []);
  useEffect(() => { if (cm.current && value != null && value !== cm.current.getValue()) cm.current.setValue(value); }, [value]);
  useEffect(() => {
    if (!cm.current) return;
    cm.current.setOption('mode', language);
    cm.current.setOption('indentUnit', language === 'python' ? 4 : 2);
  }, [language]);
  return html`<div class="editor-host ${size}" ref=${host}></div>`;
}

export const CodeView = ({ code }) => html`<pre class="code-view">${code}</pre>`;

// ── Тепловая карта активности ──────────────────────────────────────────────
export function Heatmap({ data }) {
  const map = new Map(data.days.map((d) => [d.day, d]));
  const cells = [];
  const start = new Date(`${data.from}T12:00:00Z`);
  const end = Date.parse(`${data.to}T12:00:00Z`);
  for (let d = new Date(start); d.getTime() <= end + 6 * 86400000; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    const row = map.get(key);
    const future = d.getTime() > end;
    let cls = future ? 'out' : '';
    if (row && row.accepted > 0) cls = `l${Math.min(4, row.accepted)}`;
    else if (row?.frozen) cls = 'fz';
    const title = row ? `${key}: ${row.accepted ? `решений — ${row.accepted}` : 'заморозка'}` : key;
    cells.push(html`<i class=${cls} title=${title}></i>`);
  }
  return html`<div class="heatmap">${cells}</div>`;
}

// ── Стрик ──────────────────────────────────────────────────────────────────
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export function StreakCard({ streak }) {
  const dead = streak.current === 0;
  const today = streak.week[streak.week.length - 1]?.day;
  let status;
  if (dead) status = 'Реши задачу сегодня — и начнётся новый стрик!';
  else if (streak.todayDone) status = 'Сегодня засчитано. Возвращайся завтра.';
  else if (streak.pendingFreeze) status = `Пропуск закроет заморозка — реши задачу сегодня, чтобы не потерять ${days(streak.current)}.`;
  else status = 'Реши задачу сегодня, чтобы не потерять стрик!';
  return html`<div class="card streak-card ${dead ? 'dead' : ''}">
    <div class="row between">
      <div>
        <div class="small bold soft">Стрик</div>
        <div class="row" style="gap:6px"><span class="streak-num">${streak.current}</span><span class="soft bold">${plural(streak.current, 'день', 'дня', 'дней')}<br/>подряд</span></div>
      </div>
      <span class="flame"><${Icon} name="flame" size=${26} /></span>
    </div>
    <div class="week">${streak.week.map((d) => {
      const wd = WD[(new Date(`${d.day}T12:00:00Z`).getUTCDay() + 6) % 7];
      return html`<div class="d"><div class="wd ${d.done ? 'done' : ''} ${d.frozen ? 'frozen' : ''} ${d.day === today ? 'today' : ''}">${d.done ? html`<${Icon} name="check" size=${13} stroke=${3} />` : d.frozen ? html`<${Icon} name="snowflake" size=${13} />` : ''}</div>${wd}</div>`;
    })}</div>
    <div class="small" style="margin-top:12px">${status}</div>
    <div class="row tiny soft" style="margin-top:8px">
      <span class="row" style="gap:5px"><${Icon} name="award" size=${14} />Рекорд: ${days(streak.best)}</span><span class="right row" style="gap:5px"><${Icon} name="snowflake" size=${14} />Заморозки: ${streak.freezes}/2</span>
    </div>
  </div>`;
}

export function copyText(text) {
  navigator.clipboard?.writeText(text).then(() => toast('Скопировано', { icon: 'copy', timeout: 1500 }), () => {});
}

export function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ── Тема оформления (логика — в /js/theme.js, он применяет тему до отрисовки) ──
export function useTheme() {
  const [, force] = useState(0);
  useEffect(() => {
    const on = () => force((n) => n + 1);
    addEventListener('themechange', on);
    return () => removeEventListener('themechange', on);
  }, []);
  const t = window.mektepTheme;
  return { pref: t ? t.pref() : 'system', resolved: t ? t.resolved() : 'light', set: (mode) => t && t.set(mode) };
}

export function ThemeToggle() {
  const { resolved, set } = useTheme();
  const dark = resolved === 'dark';
  const label = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
  return html`<button type="button" class="btn btn-ghost btn-icon theme-toggle" onClick=${() => set(dark ? 'light' : 'dark')} title=${label} aria-label=${label}><${Icon} name=${dark ? 'sun' : 'moon'} size=${18} /></button>`;
}

export function ThemePicker() {
  const { pref, set } = useTheme();
  const opts = [['light', 'sun', 'Светлая'], ['dark', 'moon', 'Тёмная'], ['system', 'laptop', 'Авто']];
  return html`<div class="seg" role="radiogroup" aria-label="Тема оформления">
    ${opts.map(([id, ico, label]) => html`<button type="button" role="radio" aria-checked=${pref === id} class=${pref === id ? 'on' : ''}
      onClick=${(e) => { e.stopPropagation(); set(id); }} title=${id === 'system' ? 'Как в настройках компьютера' : label}><${Icon} name=${ico} size=${13} /> ${label}</button>`)}
  </div>`;
}
