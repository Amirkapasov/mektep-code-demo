import { api, desktopDeviceId, store, useStore } from '../api.js';
import { Icon, ThemeToggle, html, useState } from '../ui.js';

export function Login() {
  const info = useStore((s) => s.info);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e, u = username, p = password) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const deviceId = await desktopDeviceId();
      const r = await api('/auth/login', { body: { username: u.trim(), password: p, deviceId } });
      store.set({ user: r.user, deviceId: r.deviceId });
      location.hash = '#/';
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const demo = (u, p) => { setUsername(u); setPassword(p); submit(null, u, p); };

  return html`<div class="login">
    <div class="login-art">
      <div class="row"><span class="logo-mark">${'</>'}</span><b style="font-size:18px">${info?.appName || 'Mektep Code'}</b></div>
      <div>
        <h1>Цифровой компьютерный класс для уроков программирования</h1>
        <p class="soft" style="font-size:16px;margin:14px 0 28px;max-width:520px">Задачи с автопроверкой, домашки, стрики и лента класса — а учителю монитор всех компьютеров и контроль интернета.</p>
        <div class="feat">
          <div><span class="icon-tile fire" style="margin-bottom:10px"><${Icon} name="flame" size=${20} /></span><b>Стрик и уровни</b>Решай каждый день, получай XP и достижения</div>
          <div><span class="icon-tile" style="margin-bottom:10px"><${Icon} name="zap" size=${20} /></span><b>Автопроверка</b>Код проверяется тестами за секунды</div>
          <div><span class="icon-tile" style="margin-bottom:10px"><${Icon} name="message" size=${20} /></span><b>Лента класса</b>Решения одноклассников — после твоего</div>
          <div><span class="icon-tile" style="margin-bottom:10px"><${Icon} name="monitor" size=${20} /></span><b>Монитор класса</b>Экраны, режимы интернета, «внимание на доску»</div>
        </div>
      </div>
      <div class="small muted">${info?.schoolName}</div>
    </div>
    <div class="login-form">
      <div class="login-theme"><${ThemeToggle} /></div>
      <form class="login-box stack" onSubmit=${submit} style="gap:14px">
        <div><h1>Вход</h1><p class="soft" style="margin-top:6px">Логин и пароль выдаёт учитель</p></div>
        <label class="field"><span>Логин</span><input class="input" autocomplete="username" value=${username} onInput=${(e) => setUsername(e.target.value)} placeholder="например, aigerim.seitqali" autofocus /></label>
        <label class="field"><span>Пароль</span><input class="input" type="password" autocomplete="current-password" value=${password} onInput=${(e) => setPassword(e.target.value)} /></label>
        ${error && html`<div class="alert bad">${error}</div>`}
        <button class="btn btn-primary btn-lg" disabled=${busy || !username || !password}>${busy ? 'Входим…' : 'Войти'}</button>
        ${window.mektepDesktop && html`<div class="alert info small"><${Icon} name="laptop" size=${14} style=${{ marginRight: '6px' }} />Этот компьютер подключён к классу: учитель видит статус компьютера, а во время урока — экран.</div>`}
        ${info?.demo && html`<div class="demo-box">
          <b>Демо-режим.</b> Войти как:
          <div class="row wrap" style="margin-top:8px">
            <button type="button" class="btn btn-sm" onClick=${() => demo('aigerim.seitqali', 'student123')}><${Icon} name="graduation-cap" size=${15} />Ученица Айгерім</button>
            <button type="button" class="btn btn-sm" onClick=${() => demo('dana.abenova', 'student123')}><${Icon} name="graduation-cap" size=${15} />Ученица Дана</button>
            <button type="button" class="btn btn-sm" onClick=${() => demo('teacher', 'teacher123')}><${Icon} name="user" size=${15} />Учитель</button>
          </div>
        </div>`}
      </form>
    </div>
  </div>`;
}

export function ChangePassword({ forced, onDone }) {
  const user = useStore((s) => s.user);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (next !== repeat) return setError('Пароли не совпадают');
    try {
      await api('/auth/password', { body: { current, next } });
      store.set({ user: { ...user, mustChangePassword: false } });
      onDone?.();
    } catch (err) { setError(err.message); }
  }
  const form = html`<form class="stack" onSubmit=${submit} style="gap:12px">
    <label class="field"><span>${forced ? 'Пароль, который выдал учитель' : 'Текущий пароль'}</span><input class="input" type="password" autocomplete="current-password" value=${current} onInput=${(e) => setCurrent(e.target.value)} /></label>
    <label class="field"><span>Новый пароль</span><input class="input" type="password" autocomplete="new-password" value=${next} onInput=${(e) => setNext(e.target.value)} /><small>Не короче 6 символов</small></label>
    <label class="field"><span>Повторите пароль</span><input class="input" type="password" autocomplete="new-password" value=${repeat} onInput=${(e) => setRepeat(e.target.value)} /></label>
    ${error && html`<div class="alert bad">${error}</div>`}
    <button class="btn btn-primary" disabled=${!current || next.length < 6}>Сохранить пароль</button>
  </form>`;
  if (!forced) return form;
  return html`<div class="login-form" style="min-height:100vh"><div class="login-box stack" style="gap:16px">
    <div><h1>Придумайте свой пароль</h1><p class="soft" style="margin-top:6px">${user.fullName}, это первый вход. Замените временный пароль на свой — его будете знать только вы.</p></div>
    ${form}
  </div></div>`;
}
