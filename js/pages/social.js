import { api, store, useLive, useStore } from '../api.js';
import { ChangePassword } from './auth.js';
import {
  Avatar, CodeView, Difficulty, Empty, Heatmap, Icon, Kind, Loader, Modal, Progress, achIcon, days, fmtDate, html, openDialog,
  shortName, timeAgo, toast, toastError, useAsync, useState,
} from '../ui.js';

const isTeacher = (u) => u && (u.role === 'teacher' || u.role === 'admin');

// ── Запись ленты ───────────────────────────────────────────────────────────
export function FeedItem({ item, compact, onDelete }) {
  const user = useStore((s) => s.user);
  const [likes, setLikes] = useState(item.likes);
  const [liked, setLiked] = useState(item.liked);
  const [comments, setComments] = useState(null);
  const [count, setCount] = useState(item.comments);
  const [text, setText] = useState('');
  const [code, setCode] = useState(null);
  const d = item.data;
  const u = item.user;

  let what;
  let body = null;
  switch (item.type) {
    case 'solved':
      what = html`решил(а) задачу <a href=${`#/task/${item.task?.id}`}>«${d.taskTitle}»</a>`;
      body = !compact && html`<div class="row wrap" style="margin-top:6px"><${Difficulty} value=${d.difficulty} />
        ${d.xp > 0 && html`<span class="badge b-brand">+${d.xp} XP</span>`}${d.firstTry && html`<span class="badge b-violet"><${Icon} name="target" size=${13} />с первой попытки</span>`}
        <span class="badge">${d.language === 'javascript' ? 'JavaScript' : 'Python'}</span></div>`;
      break;
    case 'achievement':
      what = 'получил(а) достижение';
      body = html`<div class="feed-card ach"><${Icon} name=${achIcon(d.code || d.achievement?.code)} size=${26} class="i-brand" /><div><b>${d.achievement?.title}</b><div class="small soft">${d.achievement?.desc}</div></div></div>`;
      break;
    case 'streak':
      what = 'держит стрик';
      body = html`<div class="feed-card str"><${Icon} name="flame" size=${26} class="i-fire" /><div><b>${days(d.days)} подряд!</b><div class="small soft">Решает задачи каждый день</div></div></div>`;
      break;
    case 'level':
      what = html`достиг(ла) <b>${d.level} уровня</b> <${Icon} name="star" size=${14} class="i-warn" />`;
      break;
    case 'assignment':
      what = 'выдал(а) задание';
      body = html`<a class="feed-card row" href=${`#/assignment/${d.assignmentId}`} style="color:inherit;text-decoration:none"><${Kind} value=${d.kind} /><b>${d.title}</b>${d.subject && html`<span class="subj">${d.subject}</span>`}<span class="right small soft">до ${fmtDate(d.dueAt)}${[d.questions > 0 && ` · тест, ${d.questions} вопр.`, d.tasks > 0 && ` · ${d.tasks} задач`].filter(Boolean).join('')}</span></a>`;
      break;
    case 'announcement':
      what = 'объявление';
      body = html`<div class="feed-card ann"><${Icon} name="megaphone" size=${16} style=${{ marginRight: '6px' }} />${d.text}</div>`;
      break;
    default:
      what = item.type;
  }

  async function like() {
    try { const r = await api(`/feed/${item.id}/like`, { body: {} }); setLiked(r.liked); setLikes(r.likes); } catch (e) { toastError(e); }
  }
  async function toggleComments() {
    if (comments) return setComments(null);
    try { setComments((await api(`/feed/${item.id}/comments`)).comments); } catch (e) { toastError(e); }
  }
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await api(`/feed/${item.id}/comments`, { body: { text } });
      setText('');
      setComments((await api(`/feed/${item.id}/comments`)).comments);
      setCount((c) => c + 1);
    } catch (err) { toastError(err); }
  }
  async function showCode() {
    if (code) return setCode(null);
    try { setCode(await api(`/feed/${item.id}/code`)); } catch (e) { toastError(e); }
  }
  async function remove() {
    try { await api.del(`/feed/${item.id}`); onDelete?.(item.id); } catch (e) { toastError(e); }
  }

  return html`<div class="feed-item">
    <a href=${u ? `#/profile/${u.id}` : '#/'}><${Avatar} name=${u?.fullName || 'Школа'} color=${u?.color || '#0f172a'} size=${compact ? 32 : 40} /></a>
    <div class="body">
      <div class="meta"><a href=${u ? `#/profile/${u.id}` : '#/'} class="bold" style="color:var(--text)">${u ? (compact ? shortName(u.fullName) : u.fullName) : 'Школа'}</a>
        ${u && isTeacher(u) && html`<span class="badge b-dark tiny">учитель</span>`}<span class="what">${what}</span><span class="when">${timeAgo(item.createdAt)}</span></div>
      ${body}
      ${!compact && html`<div class="feed-actions">
        <button class=${liked ? 'liked' : ''} onClick=${like}><${Icon} name="heart" style=${liked ? { fill: 'currentColor' } : undefined} />${likes || ''}</button>
        <button onClick=${toggleComments}><${Icon} name="message-circle" />${count || ''}</button>
        ${item.type === 'solved' && (item.canViewCode
    ? html`<button onClick=${showCode}><${Icon} name=${code ? 'eye-off' : 'eye'} />${code ? 'Скрыть код' : 'Код решения'}</button>`
    : html`<button title="Решите задачу сами — и код откроется" onClick=${() => toast('Сначала решите эту задачу сами', { icon: 'lock', text: 'Потом сможете сравнить решения' })}><${Icon} name="lock" />Код</button>`)}
        ${isTeacher(user) && html`<button class="right" onClick=${remove} title="Удалить запись"><${Icon} name="trash" /></button>`}
      </div>`}
      ${code && html`<div style="margin-top:8px"><${CodeView} code=${code.code} /></div>`}
      ${comments && html`<div class="comments">
        ${comments.map((c) => html`<div class="comment"><${Avatar} name=${c.user.fullName} color=${c.user.color} size=${26} />
          <div class="bubble"><b>${shortName(c.user.fullName)}</b>${isTeacher(c.user) && html` <span class="badge b-dark tiny">учитель</span>`} ${c.text}<div class="tiny muted">${timeAgo(c.createdAt)}</div></div></div>`)}
        <form class="row" onSubmit=${send}><input class="input" style="height:34px" placeholder="Написать комментарий…" maxlength="500" value=${text} onInput=${(e) => setText(e.target.value)} /><button class="btn btn-sm btn-primary" aria-label="Отправить"><${Icon} name="send" size=${15} /></button></form>
      </div>`}
    </div>
  </div>`;
}

// ── Лента ──────────────────────────────────────────────────────────────────
export function Feed() {
  const user = useStore((s) => s.user);
  const teacher = isTeacher(user);
  const [classId, setClassId] = useState('');
  const classes = useAsync(() => (teacher ? api('/admin/classes') : Promise.resolve(null)), []);
  const state = useAsync(() => api(`/feed${classId ? `?classId=${classId}` : ''}`), [classId]);
  const [fresh, setFresh] = useState(false);
  const [more, setMore] = useState([]);
  const [end, setEnd] = useState(false);
  const [deleted, setDeleted] = useState(new Set());
  useLive('feed_new', () => setFresh(true), []);

  async function loadMore() {
    const all = [...(state.data?.items || []), ...more];
    const last = all[all.length - 1];
    if (!last) return;
    try {
      const r = await api(`/feed?before=${last.id}${classId ? `&classId=${classId}` : ''}`);
      setMore([...more, ...r.items]);
      if (r.items.length < 20) setEnd(true);
    } catch (e) { toastError(e); }
  }

  async function announce() {
    let text = '';
    let cls = classId;
    const ok = await openDialog((close) => html`<${Modal} title="Объявление" onClose=${() => close(false)}
      footer=${html`<button class="btn" onClick=${() => close(false)}>Отмена</button><button class="btn btn-primary" onClick=${() => close(true)}>Опубликовать</button>`}>
      <div class="stack"><label class="field"><span>Кому</span><select class="select" onChange=${(e) => { cls = e.target.value; }}>
        <option value="">Всей школе</option>${(classes.data?.classes || []).map((c) => html`<option value=${c.id} selected=${String(c.id) === String(classId)}>${c.name}</option>`)}</select></label>
      <label class="field"><span>Текст</span><textarea class="textarea" rows="4" maxlength="1000" onInput=${(e) => { text = e.target.value; }} placeholder="Например: завтра контрольная по циклам!" /></label></div>
    <//>`);
    if (!ok || !text.trim()) return;
    try { await api('/feed', { body: { text, classId: cls ? Number(cls) : null } }); setFresh(false); setMore([]); state.reload(); } catch (e) { toastError(e); }
  }

  return html`<div class="page" style="max-width:820px">
    <div class="page-head"><div><h1>Лента</h1><p>Успехи класса, задания и объявления. Код решения открывается, когда вы решили задачу сами.</p></div>
      ${teacher && html`<div class="row"><select class="select" style="width:auto" value=${classId} onChange=${(e) => { setClassId(e.target.value); setMore([]); setEnd(false); }}>
        <option value="">Все классы</option>${(classes.data?.classes || []).map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>
        <button class="btn btn-primary" onClick=${announce}><${Icon} name="megaphone" />Объявление</button></div>`}
    </div>
    ${fresh && html`<div class="new-banner"><button class="btn btn-dark btn-sm" onClick=${() => { setFresh(false); setMore([]); setEnd(false); state.reload(); }}><${Icon} name="arrow-up" size=${15} />Новые записи</button></div>`}
    <${Loader} state=${state}>${(d) => {
    const items = [...d.items, ...more].filter((i) => !deleted.has(i.id));
    if (!items.length) return html`<div class="card"><${Empty} icon="sprout" title="Лента пока пустая">Решите задачу — и здесь появится первая запись.<//></div>`;
    return html`<div class="stack" style="gap:12px">
        ${items.map((item) => html`<div class="card" key=${item.id}><${FeedItem} item=${item} onDelete=${(id) => setDeleted(new Set([...deleted, id]))} /></div>`)}
        ${!end && d.items.length >= 20 && html`<button class="btn" onClick=${loadMore}>Показать ещё</button>`}
      </div>`;
  }}<//>
  </div>`;
}

// ── Рейтинг ────────────────────────────────────────────────────────────────
export function Leaderboard() {
  const user = useStore((s) => s.user);
  const teacher = isTeacher(user);
  const [period, setPeriod] = useState('week');
  const [classId, setClassId] = useState('');
  const classes = useAsync(() => (teacher ? api('/admin/classes') : Promise.resolve(null)), []);
  const state = useAsync(() => api(`/learn/leaderboard?period=${period}${classId ? `&classId=${classId}` : ''}`), [period, classId]);
  return html`<div class="page" style="max-width:900px">
    <div class="page-head"><div><h1>Рейтинг</h1><p>${period === 'week' ? 'XP за эту неделю. Сброс каждый понедельник — у всех есть шанс!' : 'Весь заработанный опыт'}</p></div>
      <div class="row">
        ${teacher && html`<select class="select" style="width:auto" value=${classId} onChange=${(e) => setClassId(e.target.value)}>
          <option value="">Вся школа</option>${(classes.data?.classes || []).map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>`}
        <button class="chip ${period === 'week' ? 'on' : ''}" onClick=${() => setPeriod('week')}>Неделя</button>
        <button class="chip ${period === 'all' ? 'on' : ''}" onClick=${() => setPeriod('all')}>Всё время</button>
      </div></div>
    <${Loader} state=${state}>${(d) => {
    if (!d.rows.length) return html`<div class="card"><${Empty} icon="flag" title="Пока пусто" /></div>`;
    const [a, b, c] = d.rows;
    const P = (r, color, cls = '') => r && html`<a class="p ${cls}" href=${`#/profile/${r.id}`} style="color:inherit;text-decoration:none">
      <div class="medal"><${Icon} name="award" size=${cls ? 32 : 28} style=${{ color }} /></div><${Avatar} name=${r.fullName} color=${r.color} size=${cls ? 60 : 50} />
      <div class="bold" style="margin-top:6px">${shortName(r.fullName)}</div><div class="small" style="color:var(--brand-ink);font-weight:700">${r.xp} XP</div></a>`;
    return html`
        <div class="podium">${P(b, '#9aa3ad')}${P(a, '#d4a106', 'first')}${P(c, '#b8733c')}</div>
        <div class="card" style="padding:6px 0"><table class="table">
          <thead><tr><th style="width:50px">#</th><th>Ученик</th>${teacher && !classId && html`<th>Класс</th>`}<th>Уровень</th><th>Стрик</th><th>Решено</th><th style="text-align:right">XP</th></tr></thead>
          <tbody>${d.rows.map((r) => html`<tr class="click" style=${r.me ? 'background:var(--brand-soft)' : ''} onClick=${() => { location.hash = `#/profile/${r.id}`; }}>
            <td class="bold muted">${r.position}</td>
            <td><div class="row"><${Avatar} name=${r.fullName} color=${r.color} size=${30} /><b>${r.fullName}</b>${r.me && html`<span class="badge b-brand">вы</span>`}</div></td>
            ${teacher && !classId && html`<td>${r.className}</td>`}
            <td><span class="badge b-violet">ур. ${r.level}</span></td><td>${r.streak ? html`<span class="row" style="gap:4px"><${Icon} name="flame" size=${14} class="i-fire" />${r.streak}</span>` : html`<span class="muted">—</span>`}</td><td>${r.solved}</td>
            <td style="text-align:right" class="bold">${r.xp}</td></tr>`)}</tbody></table></div>`;
  }}<//></div>`;
}

// ── Профиль ────────────────────────────────────────────────────────────────
const COLORS = ['#0ea5c6', '#6366f1', '#f97316', '#10b981', '#ec4899', '#8b5cf6', '#14b8a6', '#eab308', '#ef4444', '#3b82f6'];

export function Profile({ id }) {
  const state = useAsync(() => api(`/learn/profile/${id}`), [id]);
  return html`<div class="page" style="max-width:1100px"><${Loader} state=${state}>${(p) => {
    const u = p.user;
    const earned = p.achievements.filter((a) => a.earnedAt).length;
    return html`
      <div class="card" style="margin-bottom:16px">
        <div class="row wrap" style="gap:18px">
          <${Avatar} name=${u.fullName} color=${u.color} size=${84} />
          <div style="flex:1;min-width:220px">
            <h1>${u.fullName}</h1>
            <div class="soft" style="margin-top:4px">${u.role === 'student' ? `Ученик · ${u.className || 'без класса'}` : 'Учитель'} · @${u.username}</div>
            ${u.bio && html`<p style="margin-top:8px">${u.bio}</p>`}
            <div class="tiny muted" style="margin-top:6px">С нами с ${fmtDate(p.createdAt)}${p.lastSeenAt ? ` · был(а) ${timeAgo(p.lastSeenAt)}` : ''}</div>
          </div>
          ${p.isMe && html`<button class="btn" onClick=${() => editProfile(u, () => state.reload(true))}><${Icon} name="pencil" />Редактировать</button>`}
        </div>
        <div class="grid g4" style="margin-top:18px">
          <div class="card flat"><div class="row"><span class="level-badge">${p.level.level}</span><div><div class="bold">${p.level.xp} XP</div><div class="tiny muted">до след. уровня ${p.level.nextLevelAt - p.level.xp}</div></div></div><div style="margin-top:10px"><${Progress} value=${p.level.progress} /></div></div>
          <div class="card flat"><div class="small soft">Стрик</div><div class="big-num row" style="gap:8px"><${Icon} name="flame" size=${22} class="i-fire" />${p.streak.current}</div><div class="tiny muted">рекорд: ${days(p.streak.best)}</div></div>
          <div class="card flat"><div class="small soft">Решено задач</div><div class="big-num row" style="gap:8px"><${Icon} name="check-circle" size=${22} class="i-ok" />${p.stats.solved}</div><div class="tiny muted">${p.stats.attempts ? Math.round((p.stats.accepted / p.stats.attempts) * 100) : 0}% попыток успешны</div></div>
          <div class="card flat"><div class="small soft">Лайки в ленте</div><div class="big-num row" style="gap:8px"><${Icon} name="heart" size=${22} class="i-bad" style=${{ fill: 'currentColor' }} />${p.stats.likes}</div><div class="tiny muted"><${Icon} name="award" size=${13} style=${{ marginRight: '3px' }} />достижений: ${earned}/${p.achievements.length}</div></div>
        </div>
      </div>
      <div class="grid cols-main">
        <div class="stack" style="gap:16px">
          <div class="card"><div class="card-head"><h2>Активность</h2><span class="small muted">полгода</span></div><${Heatmap} data=${p.heatmap} />
            <div class="row tiny muted" style="margin-top:8px">Меньше <span class="heatmap" style="grid-template-rows:13px;display:inline-grid"><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i></span> Больше · <span class="heatmap" style="grid-template-rows:13px;display:inline-grid"><i class="fz"></i></span> заморозка</div></div>
          <div class="card"><div class="card-head"><h2>Достижения</h2><span class="small muted">${earned} из ${p.achievements.length}</span></div>
            <div class="ach-grid">${p.achievements.map((a) => html`<div class="ach ${a.earnedAt ? '' : 'locked'}" title=${a.desc}>
              <div class="ico"><${Icon} name=${achIcon(a.code)} size=${26} /></div><b>${a.title}</b><small>${a.earnedAt ? fmtDate(a.earnedAt) : a.desc}</small></div>`)}</div></div>
        </div>
        <div class="stack" style="gap:16px">
          <div class="card"><h2 style="margin-bottom:12px">По сложности</h2>
            ${[['easy', 'Лёгкие', 'green'], ['medium', 'Средние', 'gold'], ['hard', 'Сложные', '']].map(([k, label, kind]) => html`<div style="margin-bottom:10px">
              <div class="row between small"><span>${label}</span><b>${p.stats.byDifficulty[k] || 0}</b></div>
              <${Progress} value=${Math.min(1, (p.stats.byDifficulty[k] || 0) / 10)} kind=${kind} /></div>`)}
            <div class="small soft" style="margin-top:6px">Языки: ${Object.entries(p.stats.byLanguage).map(([l, n]) => `${l === 'python' ? 'Python' : 'JavaScript'} — ${n}`).join(', ') || '—'}</div>
          </div>
          <div class="card"><h2 style="margin-bottom:10px">Последние решения</h2>
            ${p.recent.length ? p.recent.map((r) => html`<a class="row" href=${`#/task/${r.taskId}`} style="padding:7px 0;border-bottom:1px solid var(--border);color:inherit;text-decoration:none">
              <span class="ellipsis" style="flex:1">${r.title}</span><${Difficulty} value=${r.difficulty} /><span class="tiny muted nowrap">${timeAgo(r.at)}</span></a>`) : html`<div class="muted small">Пока нет</div>`}
          </div>
        </div>
      </div>`;
  }}<//></div>`;
}

function editProfile(u, done) {
  openDialog((close) => {
    function Body() {
      const [bio, setBio] = useState(u.bio || '');
      const [color, setColor] = useState(u.color);
      const [tab, setTab] = useState('profile');
      async function save() {
        try {
          await api.put('/learn/profile', { bio, color });
          store.set((s) => ({ user: { ...s.user, bio, color } }));
          done(); close(); toast('Профиль сохранён', { icon: 'check' });
        } catch (e) { toastError(e); }
      }
      return html`<${Modal} title="Профиль" onClose=${() => close()}
        footer=${tab === 'profile' && html`<button class="btn" onClick=${() => close()}>Отмена</button><button class="btn btn-primary" onClick=${save}>Сохранить</button>`}>
        <div class="tabs"><button class=${tab === 'profile' ? 'on' : ''} onClick=${() => setTab('profile')}>Оформление</button><button class=${tab === 'pw' ? 'on' : ''} onClick=${() => setTab('pw')}>Пароль</button></div>
        ${tab === 'profile' ? html`<div class="stack">
          <div class="row"><${Avatar} name=${u.fullName} color=${color} size=${56} /><div class="row wrap">${COLORS.map((c) => html`<button onClick=${() => setColor(c)} style=${{ width: '28px', height: '28px', borderRadius: '50%', background: c, border: c === color ? '3px solid var(--text)' : '2px solid var(--surface)', cursor: 'pointer', boxShadow: '0 0 0 1px var(--border)' }}></button>`)}</div></div>
          <label class="field"><span>О себе</span><input class="input" maxlength="200" value=${bio} onInput=${(e) => setBio(e.target.value)} placeholder="Например: люблю Python и олимпиады" /></label>
        </div>` : html`<${ChangePassword} onDone=${() => { close(); toast('Пароль изменён', { icon: 'key' }); }} />`}
      <//>`;
    }
    return html`<${Body} />`;
  });
}
