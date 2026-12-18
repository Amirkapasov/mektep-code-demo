import { html, render, useEffect, useState } from '/vendor/preact.js';
import { api, desktopDeviceId, liveConnect, liveDisconnect, liveOn, liveSend, store, useStore } from './api.js';
import { Avatar, Icon, Modal, ThemePicker, ThemeToggle, achIcon, go, openDialog, toast } from './ui.js';
import { ChangePassword, Login } from './pages/auth.js';
import { AssignmentPage, Assignments, Grades, Home, Tasks } from './pages/student.js';
import { TaskPage } from './pages/task.js';
import { Feed, Leaderboard, Profile } from './pages/social.js';
import { Monitor } from './pages/monitor.js';
import { Computers, Internet } from './pages/network.js';
import { AssignmentEditor, Gradebook, Journal, TeacherAssignments, TaskEditor, TeacherTasks } from './pages/content.js';
import { Classes, Review } from './pages/people.js';

// ── Маршрутизация по hash ──────────────────────────────────────────────────
export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function useRoute() {
  const [route, setRoute] = useState(parseHash());
  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

const isTeacher = (u) => u && (u.role === 'teacher' || u.role === 'admin');

function resolve(route, user) {
  const [a, b, c] = route.parts;
  const q = route.query;
  const teacher = isTeacher(user);
  if (!a) return teacher ? html`<${Monitor} />` : html`<${Home} />`;
  switch (a) {
    case 'tasks': return html`<${Tasks} />`;
    case 'task': return html`<${TaskPage} key=${`${b}-${q.a || ''}`} id=${b} assignmentId=${q.a} />`;
    case 'assignments': return html`<${Assignments} />`;
    case 'assignment': return html`<${AssignmentPage} key=${b} id=${b} />`;
    case 'grades': return html`<${Grades} />`;
    case 'feed': return html`<${Feed} />`;
    case 'leaderboard': return html`<${Leaderboard} />`;
    case 'profile': return html`<${Profile} key=${b || 'me'} id=${b || 'me'} />`;
    case 't':
      if (!teacher) return html`<${Home} />`;
      switch (b) {
        case 'monitor': return html`<${Monitor} key=${c || ''} roomId=${c} />`;
        case 'internet': return html`<${Internet} />`;
        case 'computers': return html`<${Computers} />`;
        case 'tasks': return html`<${TeacherTasks} />`;
        case 'task': return html`<${TaskEditor} key=${c} id=${c} />`;
        case 'assignments': return html`<${TeacherAssignments} />`;
        case 'assignment': return c === 'new' || q.edit ? html`<${AssignmentEditor} key=${c} id=${c} />` : html`<${Journal} key=${c} id=${c} />`;
        case 'grades': return html`<${Gradebook} />`;
        case 'review': return html`<${Review} />`;
        case 'classes': return html`<${Classes} key=${c || ''} classId=${c} />`;
        default: return html`<${Monitor} />`;
      }
    default: return html`<div class="page"><div class="empty"><div class="big"><${Icon} name="compass" size=${26} /></div>Страница не найдена. <a href="#/">На главную</a></div></div>`;
  }
}

// ── Навигация: светлая шапка с горизонтальным меню ─────────────────────────
const STUDENT_NAV = [
  ['', 'Главная'], ['tasks', 'Практика'], ['assignments', 'Задания'], ['grades', 'Оценки'], ['feed', 'Лента'], ['leaderboard', 'Рейтинг'],
];
const TEACHER_NAV = [
  ['t/monitor', 'Монитор'], ['t/internet', 'Интернет'], ['t/assignments', 'Задания'], ['t/grades', 'Оценки'], ['t/tasks', 'Банк задач'],
  ['t/review', 'Проверка'], ['t/classes', 'Классы'], ['t/computers', 'Компьютеры'], ['feed', 'Лента'], ['leaderboard', 'Рейтинг'],
];

function Header({ user, route }) {
  const info = useStore((s) => s.info);
  const hands = useStore((s) => s.hands);
  const watched = useStore((s) => s.watched);
  const handRaised = useStore((s) => s.handRaised);
  const statsVersion = useStore((s) => s.statsVersion);
  const [stats, setStats] = useState(null);
  const student = user.role === 'student';
  useEffect(() => { if (student) api('/learn/me-stats').then(setStats, () => {}); }, [statsVersion]);

  const nav = isTeacher(user) ? TEACHER_NAV : STUDENT_NAV;
  const current = route.parts.join('/');
  const active = (to) => (to === '' ? current === '' : current === to || current.startsWith(`${to}/`)
    || (to === 't/assignments' && current.startsWith('t/assignment')) || (to === 't/tasks' && current.startsWith('t/task/'))
    || (to === 'tasks' && current.startsWith('task/')) || (to === 'assignments' && current.startsWith('assignment/'))
    || (to === 't/monitor' && current === '' && isTeacher(user)));

  return html`<header class="hdr"><div class="hdr-in">
    <a class="logo" href="#/"><span class="logo-mark">${'</>'}</span>
      <span class="logo-text"><b>${info?.appName || 'Mektep Code'}</b><span>${info?.schoolName}</span></span></a>
    <nav class="hnav">
      ${nav.map(([to, label]) => html`<a href=${`#/${to}`} class=${active(to) ? 'active' : ''}>${label}
        ${to === 't/monitor' && hands.length > 0 && html`<span class="count" title="Поднятые руки"><${Icon} name="hand" size=${12} />${hands.length}</span>`}</a>`)}
    </nav>
    <div class="hdr-right">
      ${watched && html`<span class="watch-pill" title="Учитель сейчас видит ваш экран">Учитель смотрит</span>`}
      ${student && html`<button class="btn btn-sm ${handRaised ? 'btn-dark' : ''}" onClick=${() => liveSend({ type: 'hand', raised: !handRaised })}
          title="Попросить помощи у учителя"><${Icon} name="hand" size=${15} /><span class="help-text">${handRaised ? 'Рука поднята' : 'Нужна помощь'}</span></button>`}
      ${stats && html`
        <span class="stat-pill fire ${stats.streak ? '' : 'dead'}" title=${stats.todayDone ? 'Стрик: сегодня засчитано' : 'Стрик: решите задачу сегодня'}><${Icon} name="flame" size=${15} />${stats.streak}</span>
        <span class="stat-pill xp" title=${`Опыт · уровень ${stats.level}`}><${Icon} name="star" size=${15} />${stats.xp}</span>`}
      <${ThemeToggle} />
      <${UserMenu} user=${user} />
    </div>
  </div></header>`;
}

function UserMenu({ user }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!e.target.closest?.('.umenu')) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);
  const role = user.role === 'student' ? `Ученик · ${user.className || ''}` : user.role === 'admin' ? 'Администратор' : 'Учитель';
  return html`<div class="umenu">
    <button class="umenu-btn" onClick=${() => setOpen(!open)} title=${user.fullName} aria-haspopup="menu" aria-expanded=${open}>
      <${Avatar} name=${user.fullName} color=${user.color} size=${32} /><${Icon} name="chevron-down" size=${14} class="i-muted" /></button>
    ${open && html`<div class="umenu-pop" role="menu" onClick=${() => setOpen(false)}>
      <div class="umenu-who"><b>${user.fullName}</b><span>${role}</span></div>
      <a href="#/profile">Профиль</a>
      ${user.role === 'student' && html`<a href="#/assignments">Мои задания</a><a href="#/grades">Мои оценки</a>`}
      <div class="umenu-sec"><div class="tiny muted" style="margin-bottom:6px">Тема оформления</div><${ThemePicker} /></div>
      <button onClick=${logout}>Выйти</button>
    </div>`}
  </div>`;
}

function StatusBanners() {
  const live = useStore((s) => s.live);
  if (live) return null;
  return html`<div class="page" style="padding-top:12px;padding-bottom:0"><div class="alert row"><${Icon} name="wifi-off" size=${16} />Нет связи с сервером — переподключаемся…</div></div>`;
}

// ── Реакции на события в реальном времени ──────────────────────────────────
function setupLive() {
  liveOn('notify', (m) => toast(m.title, { text: m.text, icon: 'bell', onClick: m.link ? () => go(m.link.replace(/^#/, '')) : undefined, timeout: 7000 }));
  liveOn('message', (m) => openDialog((close) => html`<${Modal} title=${m.title || 'Сообщение от учителя'} onClose=${() => close()}
      footer=${html`<button class="btn btn-primary" onClick=${() => close()}>Понятно</button>`}>
      <p style="font-size:17px">${m.text}</p>${m.from && html`<div class="muted small">— ${m.from}</div>`}
    <//>`));
  liveOn('lock', (m) => store.set({ locked: { title: m.title, text: m.text } }));
  liveOn('unlock', () => store.set({ locked: null }));
  liveOn('open_url', (m) => toast('Учитель открыл ссылку', { text: m.url, icon: 'link', timeout: 10000, onClick: () => window.open(m.url, '_blank', 'noopener') }));
  liveOn('watched', (m) => store.set({ watched: !!m.on }));
  liveOn('blocked_notice', (m) => toast('Сайт закрыт учителем', { text: m.domain, icon: 'ban', kind: 'bad' }));
  liveOn('achievement', (m) => toast(`Достижение: ${m.achievement.title}`, { text: m.achievement.desc, icon: achIcon(m.achievement.code), kind: 'ok' }));
  liveOn('hand', (m) => store.set({ handRaised: !!m.raised }));
  liveOn('hands', (m) => {
    const known = new Set(store.get().hands.map((h) => `${h.userId}|${h.at}`));
    store.set({ hands: m.hands });
    if (m.snapshot) return; // список при подключении — не новость
    for (const h of m.hands.filter((x) => !known.has(`${x.userId}|${x.at}`))) {
      toast(`${h.fullName} просит помощи`, { icon: 'hand', text: h.deviceLabel ? `Компьютер: ${h.deviceLabel}` : '', onClick: () => go(h.roomId ? `/t/monitor/${h.roomId}` : '/t/monitor') });
    }
  });
}

async function logout() {
  try { await api.post('/auth/logout'); } catch { /* всё равно выходим */ }
  liveDisconnect();
  store.set({ user: null, watched: false, locked: null, handRaised: false, hands: [] });
  go('/');
}

function LockOverlay() {
  const locked = useStore((s) => s.locked);
  if (!locked) return null;
  return html`<div class="lock-overlay"><div>
    <div class="lock-ico"><${Icon} name="eye" size=${56} stroke=${1.6} /></div>
    <h1>${locked.title || 'Внимание на доску'}</h1>
    ${locked.text && html`<p>${locked.text}</p>`}
    <p class="small" style="margin-top:24px;opacity:.6">Экран заблокирован учителем</p>
  </div></div>`;
}

function App() {
  const user = useStore((s) => s.user);
  const route = useRoute();
  useEffect(() => {
    if (user) liveConnect();
  }, [user?.id]);
  if (user === undefined) return html`<div class="boot">Загрузка…</div>`;
  if (!user) return html`<${Login} />`;
  if (user.mustChangePassword) return html`<${ChangePassword} forced />`;
  return html`<div class="app">
    <${Header} user=${user} route=${route} />
    <main class="main">
      <${StatusBanners} />
      ${resolve(route, user)}
    </main>
    <${LockOverlay} />
  </div>`;
}

async function boot() {
  setupLive();
  const [info, me] = await Promise.all([
    api('/public/info').catch(() => null),
    (async () => {
      const deviceId = await desktopDeviceId();
      return api(`/auth/me${deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : ''}`).catch(() => ({ user: null }));
    })(),
  ]);
  if (info) document.title = info.appName;
  store.set({ info, user: me.user, deviceId: me.deviceId });
  render(html`<${App} />`, document.getElementById('app'));
}

boot();
