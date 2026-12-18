import { api, useLive, useStore } from '../api.js';
import {
  Avatar, CodeView, Empty, Icon, Loader, Modal, Verdict, confirmDialog, copyText, fmtDateTime, go, html, openDialog, promptDialog, timeAgo,
  toast, toastError, useAsync, useState,
} from '../ui.js';

// ── Просмотр и проверка решения ────────────────────────────────────────────
export async function openSubmission(id, onSaved) {
  if (!id) return;
  let data;
  try { data = await api(`/admin/submissions/${id}`); } catch (e) { toastError(e); return; }
  const s = data.submission;
  openDialog((close) => {
    function Body() {
      const [comment, setComment] = useState(s.teacherComment || '');
      const [score, setScore] = useState(s.teacherScore ?? '');
      async function save() {
        try { await api.put(`/admin/submissions/${s.id}/review`, { comment, score }); toast('Отзыв отправлен ученику', { icon: 'send' }); onSaved?.(); close(); } catch (e) { toastError(e); }
      }
      return html`<${Modal} wide title=${`${s.userName} — ${s.taskTitle}`} onClose=${() => close()}
        footer=${html`<button class="btn" onClick=${() => close()}>Закрыть</button><button class="btn btn-primary" onClick=${save}><${Icon} name="save" />Сохранить отзыв</button>`}>
        <div class="row wrap" style="margin-bottom:12px"><${Verdict} value=${s.verdict} /><span class="small soft">${s.passed}/${s.total} тестов · ${s.score}% · ${s.language === 'python' ? 'Python' : 'JavaScript'} · ${fmtDateTime(s.createdAt)}</span>
          ${s.late && html`<span class="badge b-warn">после срока</span>`}${s.similarity != null && html`<span class="badge ${s.similarity >= 0.8 ? 'b-bad' : ''}">сходство ${Math.round(s.similarity * 100)}%</span>`}</div>
        ${data.similar ? html`<div class="alert bad" style="margin-bottom:10px"><${Icon} name="alert" size=${15} /> Решение на ${Math.round(s.similarity * 100)}% совпадает по структуре с решением ${data.similar.userName} (${fmtDateTime(data.similar.createdAt)}). Переименование переменных не учитывается.</div>
          <div class="diff"><div><div class="small bold" style="margin-bottom:4px">${s.userName}</div><${CodeView} code=${s.code} /></div><div><div class="small bold" style="margin-bottom:4px">${data.similar.userName}</div><${CodeView} code=${data.similar.code} /></div></div>`
    : html`<${CodeView} code=${s.code} />`}
        <div class="tests" style="padding:12px 0 0">${s.results.map((t) => html`<span class=${t.verdict === 'ok' ? 't-ok' : t.verdict === 'skipped' ? 't-skip' : 't-bad'} title=${t.verdict} style="grid-auto-flow:column;gap:3px">${t.hidden && html`<${Icon} name="lock" size=${11} />`}${t.n}</span>`)}</div>
        ${s.results.find((t) => t.stderr) && html`<div class="console err" style="border-radius:10px;margin-top:8px">${s.results.find((t) => t.stderr).stderr}</div>`}
        <div class="grid" style="grid-template-columns:1fr 160px;margin-top:14px;gap:12px">
          <label class="field"><span>Комментарий ученику</span><textarea class="textarea" rows="3" value=${comment} onInput=${(e) => setComment(e.target.value)} placeholder="Например: хорошо, но можно без второго цикла" /></label>
          <label class="field"><span>Оценка вручную, %</span><input class="input" type="number" min="0" max="100" value=${score} onInput=${(e) => setScore(e.target.value)} placeholder="авто" /><small>Пусто — по тестам</small></label>
        </div>
        ${s.reviewedBy && html`<div class="tiny muted">Проверил(а): ${s.reviewedBy}, ${fmtDateTime(s.reviewedAt)}</div>`}
      <//>`;
    }
    return html`<${Body} />`;
  });
}

// ── Проверка: поток решений ────────────────────────────────────────────────
export function Review() {
  const classes = useAsync(() => api('/admin/classes'));
  const [f, setF] = useState({ classId: '', verdict: '', flagged: false });
  const qs = new URLSearchParams({ ...(f.classId && { classId: f.classId }), ...(f.verdict && { verdict: f.verdict }), ...(f.flagged && { flagged: '1' }) }).toString();
  const state = useAsync(() => api(`/admin/submissions?${qs}`), [qs]);
  const [live, setLive] = useState([]);
  useLive('submission', (m) => setLive((l) => [m.submission, ...l].slice(0, 20)), []);
  return html`<div class="page">
    <div class="page-head"><div><h1>Проверка</h1><p>Все решения учеников. Автопроверка уже поставила баллы — вам остаётся спорное и отзывы.</p></div>
      <div class="row wrap">
        <select class="select" style="width:auto" value=${f.classId} onChange=${(e) => setF({ ...f, classId: e.target.value })}><option value="">Все классы</option>${(classes.data?.classes || []).map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>
        <select class="select" style="width:auto" value=${f.verdict} onChange=${(e) => setF({ ...f, verdict: e.target.value })}>
          <option value="">Любой результат</option><option value="accepted">Принято</option><option value="wrong_answer">Неверный ответ</option><option value="runtime_error">Ошибка выполнения</option><option value="time_limit">Превышено время</option><option value="compile_error">Синтаксис</option></select>
        <label class="check"><input type="checkbox" checked=${f.flagged} onChange=${(e) => setF({ ...f, flagged: e.target.checked })} /> <${Icon} name="alert" size=${14} class="i-bad" />Похожие решения</label>
      </div></div>
    ${live.length > 0 && html`<div class="card" style="margin-bottom:14px;border-color:var(--info-border)"><div class="row" style="margin-bottom:8px"><span class="watch-pill" style="background:var(--brand-soft);color:var(--brand-ink)">Прямо сейчас</span></div>
      <div class="stack" style="gap:6px">${live.map((s) => html`<div class="row small" style="cursor:pointer" onClick=${() => openSubmission(s.id)}>
        <b>${s.userName}</b><span class="soft ellipsis">${s.taskTitle}</span><${Verdict} value=${s.verdict} />${s.flagged && html`<span class="badge b-bad" title="Похоже на чужое решение"><${Icon} name="alert" size=${13} /></span>`}<span class="right tiny muted">${timeAgo(s.at)}</span></div>`)}</div></div>`}
    <${Loader} state=${state}>${(d) => (!d.submissions.length ? html`<div class="card"><${Empty} icon="inbox" title="Решений не найдено" /></div>` : html`
      <div class="card" style="padding:6px 0"><div class="table-wrap"><table class="table">
        <thead><tr><th>Ученик</th><th>Задача</th><th>Результат</th><th>Тесты</th><th></th><th>Когда</th></tr></thead>
        <tbody>${d.submissions.map((s) => html`<tr class="click" onClick=${() => openSubmission(s.id, () => state.reload(true))}>
          <td><div class="row"><${Avatar} name=${s.userName} color=${s.color} size=${26} /><span class="nowrap">${s.userName}</span><span class="tiny muted">${s.className || ''}</span></div></td>
          <td>${s.taskTitle}</td><td><${Verdict} value=${s.verdict} /></td><td class="small">${s.passed}/${s.total}</td>
          <td>${s.similarTo && html`<span class="badge b-bad" title="Похоже на чужое решение"><${Icon} name="alert" size=${13} />${Math.round(s.similarity * 100)}%</span>`}${s.teacherComment && html`<span class="badge b-violet" title="Есть отзыв учителя"><${Icon} name="message" size=${13} /></span>`}${s.late && html`<span class="badge b-warn">опозд.</span>`}</td>
          <td class="small muted nowrap">${timeAgo(s.createdAt)}</td></tr>`)}</tbody></table></div></div>`)}<//>
  </div>`;
}

// ── Классы и ученики ───────────────────────────────────────────────────────
export function Classes({ classId }) {
  const me = useStore((s) => s.user);
  const classes = useAsync(() => api('/admin/classes'));
  const selected = classId || classes.data?.classes[0]?.id;
  async function addClass() {
    const name = await promptDialog('Новый класс', { label: 'Название', placeholder: '9А', ok: 'Создать' });
    if (!name) return;
    try { const r = await api('/admin/classes', { body: { name } }); await classes.reload(true); go(`/t/classes/${r.id}`); } catch (e) { toastError(e); }
  }
  return html`<div class="page">
    <div class="page-head"><div><h1>Классы и ученики</h1><p>Создавайте учеников списком — логины и пароли сгенерируются сами, останется распечатать карточки.</p></div>
      <button class="btn btn-primary" onClick=${addClass}><${Icon} name="plus" />Класс</button></div>
    <${Loader} state=${classes}>${(d) => (!d.classes.length ? html`<div class="card"><${Empty} icon="school" title="Классов пока нет">Создайте первый класс.<//></div>` : html`
      <div class="row wrap" style="margin-bottom:14px">${d.classes.map((c) => html`<button class="chip ${String(c.id) === String(selected) ? 'on' : ''}" onClick=${() => go(`/t/classes/${c.id}`)}>${c.name} <span class="tiny" style="opacity:.7">${c.students}</span></button>`)}</div>
      ${selected && html`<${ClassStudents} key=${selected} id=${selected} onChange=${() => classes.reload(true)} />`}`)}<//>
    ${me.role === 'admin' && html`<${Teachers} />`}
  </div>`;
}

function ClassStudents({ id, onChange }) {
  const state = useAsync(() => api(`/admin/classes/${id}/students`), [id]);
  async function addStudents() {
    const names = await promptDialog('Добавить учеников', { label: 'ФИО — по одному на строку (Фамилия Имя)', multiline: true, placeholder: 'Сейтқали Айгерім\nМұратов Ерлан', ok: 'Создать аккаунты' });
    if (!names) return;
    try {
      const r = await api(`/admin/classes/${id}/students`, { body: { names } });
      state.reload(true); onChange();
      showCredentials(`Класс ${r.class}`, r.created);
    } catch (e) { toastError(e); }
  }
  async function reset(s) {
    if (!(await confirmDialog('Сбросить пароль?', `${s.fullName} получит новый временный пароль и сменит его при входе.`, { ok: 'Сбросить' }))) return;
    try { const r = await api(`/admin/users/${s.id}/reset-password`, { body: {} }); showCredentials('Новый пароль', [r]); state.reload(true); } catch (e) { toastError(e); }
  }
  async function toggleDisabled(s) {
    try { await api.put(`/admin/users/${s.id}`, { disabled: !s.disabled }); state.reload(true); } catch (e) { toastError(e); }
  }
  return html`<${Loader} state=${state}>${(d) => html`<div class="card" style="padding:6px 0">
    <div class="row" style="padding:10px 14px"><h2>${d.class.name}</h2><span class="muted">${d.students.length} учеников</span>
      <a class="btn btn-sm right" href="#/leaderboard"><${Icon} name="trophy" size=${15} />Рейтинг</a><button class="btn btn-sm btn-primary" onClick=${addStudents}><${Icon} name="plus" size=${15} />Ученики списком</button></div>
    ${d.students.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Ученик</th><th>Логин</th><th>Уровень</th><th>Стрик</th><th>Решено</th><th>Компьютер</th><th>Был(а)</th><th></th></tr></thead>
      <tbody>${d.students.map((s) => html`<tr style=${s.disabled ? 'opacity:.5' : ''}>
        <td><a class="row" href=${`#/profile/${s.id}`} style="color:inherit"><${Avatar} name=${s.fullName} color=${s.color} size=${28} /><b>${s.fullName}</b></a></td>
        <td><code class="small">${s.username}</code>${s.mustChangePassword && html` <span class="badge b-warn tiny" title="Ещё не сменил временный пароль">новый</span>`}</td>
        <td><span class="badge b-violet">${s.level}</span> <span class="tiny muted">${s.xp} XP</span></td><td>${s.streak ? html`<span class="nowrap"><${Icon} name="flame" size=${14} class="i-fire" /> ${s.streak}</span>` : '—'}</td><td>${s.solved}</td>
        <td class="small">${s.device || html`<span class="muted">—</span>`}</td><td class="small muted">${s.lastSeenAt ? timeAgo(s.lastSeenAt) : 'не входил(а)'}</td>
        <td class="nowrap"><button class="btn btn-sm btn-ghost" title="Сбросить пароль" onClick=${() => reset(s)}><${Icon} name="key" size=${15} /></button>
          <button class="btn btn-sm btn-ghost" title=${s.disabled ? 'Включить' : 'Отключить доступ'} onClick=${() => toggleDisabled(s)}><${Icon} name=${s.disabled ? 'refresh' : 'ban'} size=${15} /></button></td></tr>`)}</tbody></table></div>`
    : html`<${Empty} icon="graduation-cap" title="В классе пока нет учеников">Нажмите «Ученики списком» и вставьте ФИО.<//>`}
  </div>`}<//>`;
}

function showCredentials(title, list) {
  const school = document.title;
  openDialog((close) => html`<${Modal} wide title=${title} onClose=${() => close()}
    footer=${html`<button class="btn" onClick=${() => copyText(list.map((c) => `${c.fullName}\t${c.username}\t${c.password}`).join('\n'))}><${Icon} name="copy" />Скопировать</button>
      <button class="btn btn-primary" onClick=${() => window.print()}><${Icon} name="printer" />Печать карточек</button>`}>
    <div class="alert" style="margin-bottom:12px">Пароли показываются один раз. Распечатайте карточки и раздайте ученикам — при первом входе они придумают свой пароль.</div>
    <div class="print-area"><div class="cred-grid">${list.map((c) => html`<div class="cred">
      <div class="tiny muted">${school} · ${location.host}</div><div class="bold" style="margin:4px 0 6px">${c.fullName}</div>
      <div class="small">Логин: <span class="mono">${c.username}</span></div><div class="small">Пароль: <span class="mono">${c.password}</span></div></div>`)}</div></div>
  <//>`);
}

function Teachers() {
  const state = useAsync(() => api('/admin/teachers'));
  async function add() {
    const fullName = await promptDialog('Новый учитель', { label: 'ФИО', placeholder: 'Сәрсенқызы Гүлнар', ok: 'Создать' });
    if (!fullName) return;
    try { const r = await api('/admin/teachers', { body: { fullName } }); state.reload(true); showCredentials('Учитель создан', [r]); } catch (e) { toastError(e); }
  }
  return html`<div class="card" style="margin-top:18px">
    <div class="card-head"><h2>Учителя</h2><button class="btn btn-sm" onClick=${add}><${Icon} name="plus" size=${15} />Учитель</button></div>
    <${Loader} state=${state}>${(d) => html`<table class="table"><tbody>${d.teachers.map((t) => html`<tr><td class="bold">${t.fullName}</td><td><code class="small">${t.username}</code></td>
      <td>${t.role === 'admin' ? html`<span class="badge b-dark">админ</span>` : html`<span class="badge">учитель</span>`}</td><td class="small muted">${t.lastSeenAt ? timeAgo(t.lastSeenAt) : 'не входил(а)'}</td></tr>`)}</tbody></table>`}<//>
  </div>`;
}
