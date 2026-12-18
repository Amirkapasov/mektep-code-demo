import { api, useStore } from '../api.js';
import {
  Avatar, Difficulty, Empty, Grade, Icon, Kind, Loader, Progress, StreakCard, avgFmt, confirmDialog, dueLabel, fmtDate, fmtDateTime, greeting, html,
  plural, shortName, timeAgo, toast, toastError, useAsync, useEffect, useState,
} from '../ui.js';
import { FeedItem } from './social.js';
import { AnswerReview } from './content.js';

const MEDAL = ['#d4a106', '#9aa3ad', '#b8733c'];
const MORE = 'display:inline-flex;align-items:center;gap:4px';

export function Home() {
  const user = useStore((s) => s.user);
  const state = useAsync(() => api('/learn/dashboard'));
  return html`<div class="page"><${Loader} state=${state}>${(d) => html`
    <div class="hero">
      <div>
        <h1>${greeting(user.fullName)}</h1>
        <p class="soft" style="margin-top:4px">${new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })} · ${user.className || ''}</p>
      </div>
    </div>
    ${d.continueTask && html`<div class="card continue">
      <div style="flex:1;min-width:0"><div class="c-label">Продолжить обучение</div><div class="c-title ellipsis">${d.continueTask.title}</div></div>
      <a class="btn btn-primary" href=${`#/task/${d.continueTask.id}`}>Продолжить<${Icon} name="arrow-right" size=${16} /></a>
    </div>`}

    ${d.exam && html`<div class="alert bad row" style="margin-bottom:16px;gap:8px;align-items:flex-start"><${Icon} name="file-check" size=${16} style="flex:none;margin-top:2px" /><div>Идёт контрольная «${d.exam.title}». Лента и решения одноклассников скрыты до ${new Date(d.exam.due_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}. <a href=${`#/assignment/${d.exam.id}`} style=${MORE}>К контрольной<${Icon} name="arrow-right" size=${14} /></a></div></div>`}

    <div class="grid g4" style="margin-bottom:16px">
      <${StreakCard} streak=${d.streak} />
      <div class="card">
        <div class="small bold soft">Уровень</div>
        <div class="row" style="margin:10px 0 14px"><span class="level-badge">${d.level.level}</span>
          <div><div class="big-num">${d.level.xp} <span class="small soft">XP</span></div><div class="small muted">до ур. ${d.level.level + 1}: ${d.level.nextLevelAt - d.level.xp} XP</div></div></div>
        <${Progress} value=${d.level.progress} />
        <div class="row small soft" style="margin-top:12px"><span class="row" style="gap:5px"><${Icon} name="check-circle" size=${14} />Решено: <b>${d.solvedCount}</b></span><span class="right row" style="gap:5px"><${Icon} name="award" size=${14} />Достижений: <b>${d.achievementsCount}</b></span></div>
      </div>
      <div class="card">
        <div class="small bold soft">Цель дня</div>
        <div class="row" style="margin-top:12px;gap:14px">
          <div class="ring" style=${{ '--p': Math.min(100, (d.daily.done / d.daily.goal) * 100) }}><span>${d.daily.done}/${d.daily.goal}</span></div>
          <div class="small">${d.daily.done >= d.daily.goal ? html`<b>Цель выполнена!</b><br/><span class="soft">Можно решать дальше ради XP</span>` : html`Решите ещё <b>${d.daily.goal - d.daily.done}</b> ${plural(d.daily.goal - d.daily.done, 'задачу', 'задачи', 'задач')} сегодня`}</div>
        </div>
        <a class="btn btn-sm" style="margin-top:16px;width:100%" href="#/tasks"><${Icon} name="code" size=${15} />К задачам</a>
      </div>
      <div class="card">
        <div class="small bold soft">Рейтинг недели</div>
        ${d.rank ? html`
          <div class="big-num" style="margin:10px 0 2px">#${d.rank.position} <span class="small soft">из ${d.rank.of}</span></div>
          <div class="small soft">${d.rank.weekXp} XP на этой неделе</div>` : html`<div class="muted small" style="margin-top:12px">Пока нет данных</div>`}
        <a class="btn btn-sm" style="margin-top:16px;width:100%" href="#/leaderboard"><${Icon} name="trophy" size=${15} />Весь рейтинг</a>
      </div>
    </div>

    <div class="grid cols-main">
      <div class="stack" style="gap:16px">
        <div class="card">
          <div class="card-head"><h2>Задания</h2><a href="#/assignments" class="small" style=${MORE}>Все задания<${Icon} name="arrow-right" size=${14} /></a></div>
          ${d.assignments.length ? html`<div class="stack">${d.assignments.map((a) => html`<${AssignmentCard} a=${a} scale=${d.gradeScale} />`)}</div>`
    : html`<${Empty} icon="clipboard" title="Нет активных заданий">Загляните в практику — там задачи для тренировки.<//>`}
        </div>
        <div class="card">
          <div class="card-head"><h2>Лента класса</h2><a href="#/feed" class="small" style=${MORE}>Вся лента<${Icon} name="arrow-right" size=${14} /></a></div>
          ${d.feed.length ? html`<div class="feed">${d.feed.map((item) => html`<${FeedItem} item=${item} compact />`)}</div>` : html`<${Empty} icon="sprout" title="Пока тихо" />`}
        </div>
      </div>
      <div class="stack" style="gap:16px">
        <div class="card">
          <div class="card-head"><h2>Топ недели</h2></div>
          ${d.top.map((r, i) => html`<a class="lb-row ${r.id === user.id ? 'me' : ''}" href=${`#/profile/${r.id}`} style="color:inherit;text-decoration:none">
            <span class="lb-pos" style=${i < 3 ? `color:${MEDAL[i]}` : ''}>${i + 1}</span><${Avatar} name=${r.fullName} color=${r.color} size=${30} />
            <span class="ellipsis bold">${shortName(r.fullName)}</span><span class="right small bold" style="color:var(--brand-ink)">${r.xp} XP</span></a>`)}
        </div>
        <div class="card">
          <h3 style="margin-bottom:8px">Как работает стрик</h3>
          <div class="small soft stack" style="gap:6px">
            <div class="row" style="gap:8px;align-items:flex-start"><${Icon} name="flame" size=${15} class="i-fire" style="flex:none;margin-top:1px" /><span>День засчитывается, если решена хотя бы одна задача.</span></div>
            <div class="row" style="gap:8px;align-items:flex-start"><${Icon} name="snowflake" size=${15} style="flex:none;margin-top:1px;color:var(--info-ink)" /><span>За каждые 7 дней подряд — заморозка (до 2). Она спасёт стрик, если пропустите день.</span></div>
            <div class="row" style="gap:8px;align-items:flex-start"><${Icon} name="star" size=${15} class="i-brand" style="flex:none;margin-top:1px" /><span>XP: лёгкая — 10, средняя — 20, сложная — 40. С первой попытки — бонус +20%.</span></div>
            <div class="row" style="gap:8px;align-items:flex-start"><${Icon} name="lightbulb" size=${15} class="i-warn" style="flex:none;margin-top:1px" /><span>Подсказка уменьшает награду на 25%.</span></div>
          </div>
        </div>
      </div>
    </div>
  `}<//></div>`;
}

export function AssignmentCard({ a, scale }) {
  const due = dueLabel(a.dueAt);
  const r = a.result;
  const quizOnly = a.questions > 0 && !a.total;
  const done = r ? r.status === 'submitted' || r.status === 'graded' : a.total > 0 && a.solved === a.total;
  const status = r?.grade != null ? html`<span class="row" style="gap:6px"><span class="small soft">Оценка</span><${Grade} value=${r.grade} scale=${scale} manual=${r.manual} /></span>`
    : done ? html`<span class="badge b-ok"><${Icon} name="check" size=${13} stroke=${2.5} />Сдано</span>`
      : r?.status === 'missed' ? html`<span class="badge b-bad">Не сдано</span>`
        : html`<span class="due ${due.soon ? 'soon' : 'soft'}" style="display:inline-flex;align-items:center;gap:4px"><${Icon} name="clock" size=${13} />${due.text}</span>`;
  return html`<a class="assign" href=${`#/assignment/${a.id}`}>
    <div class="row between" style="align-items:flex-start"><div style="min-width:0">
        <div class="row wrap" style="gap:6px;margin-bottom:4px"><${Kind} value=${a.kind} />${a.subject && html`<span class="subj">${a.subject}</span>`}</div>
        <div class="title">${a.title}</div></div>
      ${status}</div>
    ${quizOnly ? html`<div class="small soft row" style="gap:6px"><${Icon} name="list-checks" size=${14} />Тест · ${a.questions} ${plural(a.questions, 'вопрос', 'вопроса', 'вопросов')}${r?.percent != null ? ` · ${r.percent}%` : ''}</div>`
    : html`<div class="row"><div style="flex:1"><${Progress} value=${a.total ? a.solved / a.total : 0} kind=${done ? 'green' : ''} /></div><span class="small bold soft">${a.solved}/${a.total}</span></div>`}
  </a>`;
}

export const TOPIC_ORDER = ['Ввод и вывод', 'Условия', 'Циклы', 'Строки', 'Списки', 'Алгоритмы'];

// Практика как программа курса: темы — модули, задачи — шаги «1.1, 1.2 …».
export function practiceModules(tasks) {
  const rank = (t) => { const i = TOPIC_ORDER.indexOf(t); return i < 0 ? 99 : i; };
  const topics = [...new Set(tasks.map((t) => t.topic || 'Разное'))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'ru'));
  return topics.map((topic, i) => ({
    no: i + 1,
    topic,
    tasks: tasks.filter((t) => (t.topic || 'Разное') === topic).map((t, j) => ({ ...t, no: `${i + 1}.${j + 1}` })),
  }));
}

export function Tasks() {
  const state = useAsync(() => api('/learn/tasks'));
  const [diff, setDiff] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  return html`<div class="page narrow"><${Loader} state=${state}>${(d) => {
    const solved = d.tasks.filter((t) => t.solved).length;
    const match = (t) => (!diff || t.difficulty === diff) && (!status || (status === 'solved' ? t.solved : !t.solved))
      && (!q || t.title.toLowerCase().includes(q.toLowerCase()));
    if (d.exam) {
      return html`<div class="page-head"><div><h1>${d.exam.title}</h1><p>Идёт контрольная — доступны только её задания</p></div>
          <a class="btn btn-primary" href=${`#/assignment/${d.exam.id}`}>Открыть контрольную<${Icon} name="arrow-right" size=${15} /></a></div>
        <div class="card module"><div class="task-list">${d.tasks.map((t, i) => html`<${TaskRow} t=${{ ...t, no: i + 1 }} />`)}</div></div>`;
    }
    const modules = practiceModules(d.tasks).map((m) => ({ ...m, shown: m.tasks.filter(match) })).filter((m) => m.shown.length);
    return html`
      <div class="crumbs"><a href="#/">Главная</a><span class="sep">/</span><span>Практика</span></div>
      <div class="card course-head">
        <div style="flex:2;min-width:240px">
          <h1>Практика по программированию</h1>
          <p class="soft" style="margin:6px 0 0">${practiceModules(d.tasks).length} модулей · ${d.tasks.length} задач с автопроверкой. Каждая решённая задача приносит XP и продлевает стрик.</p>
        </div>
        <div class="ch-progress">
          <div class="row between small" style="margin-bottom:6px"><span class="soft">Пройдено</span><b>${solved} из ${d.tasks.length}</b></div>
          <${Progress} value=${d.tasks.length ? solved / d.tasks.length : 0} />
        </div>
      </div>
      <div class="row wrap" style="margin-bottom:16px">
        <input class="input" style="flex:1;min-width:200px" placeholder="Поиск по задачам" value=${q} onInput=${(e) => setQ(e.target.value)} />
        <select class="select" style="width:auto" value=${diff} onChange=${(e) => setDiff(e.target.value)}>
          <option value="">Любая сложность</option><option value="easy">Лёгкие</option><option value="medium">Средние</option><option value="hard">Сложные</option></select>
        <select class="select" style="width:auto" value=${status} onChange=${(e) => setStatus(e.target.value)}>
          <option value="">Все задачи</option><option value="todo">Нерешённые</option><option value="solved">Решённые</option></select>
      </div>
      ${modules.length ? modules.map((m) => {
    const done = m.tasks.filter((t) => t.solved).length;
    return html`<div class="card module">
          <div class="module-head">
            <span class="module-no ${done === m.tasks.length ? 'done' : ''}">${done === m.tasks.length ? html`<${Icon} name="check" size=${16} stroke=${3} />` : m.no}</span>
            <h2>${m.no}. ${m.topic}</h2>
            <span class="m-meta">${done}/${m.tasks.length}<${Progress} value=${m.tasks.length ? done / m.tasks.length : 0} /></span>
          </div>
          <div class="task-list">${m.shown.map((t) => html`<${TaskRow} t=${t} />`)}</div>
        </div>`;
  }) : html`<div class="card"><${Empty} icon="search" title="Ничего не найдено">Попробуйте изменить фильтры.<//></div>`}`;
  }}<//></div>`;
}

export function TaskRow({ t, assignmentId }) {
  return html`<a class="task-row" href=${`#/task/${t.id}${assignmentId ? `?a=${assignmentId}` : ''}`}>
    <span class="task-status ${t.solved ? 'solved' : t.attempts ? 'tried' : ''}" title=${t.solved ? 'Решено' : t.attempts ? 'Есть попытки' : 'Не начато'}>${t.solved ? html`<${Icon} name="check" size=${12} stroke=${3} />` : t.attempts ? '•' : ''}</span>
    <span class="t-no">${t.no ?? ''}</span>
    <div class="ellipsis"><div class="t-title ellipsis">${t.title}</div>
      <div class="tiny muted">${[t.solvers != null && `решили ${t.solvers}`, t.attempts && !t.solved && `попыток: ${t.attempts}`].filter(Boolean).join(' · ')}</div></div>
    <span class="hide-sm"><${Difficulty} value=${t.difficulty} /></span>
    <span class="small hide-sm" style="color:var(--brand-ink);min-width:56px;text-align:right">+${t.xp} XP</span>
  </a>`;
}

export function Assignments() {
  const state = useAsync(() => api('/learn/assignments'));
  const [subject, setSubject] = useState('');
  return html`<div class="page"><div class="page-head"><div><h1>Задания</h1><p>Тесты, домашки, классные работы и контрольные по всем предметам</p></div>
      <a class="btn" href="#/grades"><${Icon} name="bar-chart" size=${15} />Мои оценки</a></div>
    <${Loader} state=${state}>${(d) => {
    if (!d.assignments.length) return html`<div class="card"><${Empty} icon="clipboard" title="Заданий пока нет">Когда учитель выдаст домашку, она появится здесь.<//></div>`;
    const subjects = [...new Set(d.assignments.map((a) => a.subject).filter(Boolean))];
    const list = d.assignments.filter((a) => !subject || a.subject === subject);
    const active = list.filter((a) => a.state === 'active').sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    const past = list.filter((a) => a.state === 'past');
    return html`<div class="stack" style="gap:18px">
        ${subjects.length > 1 && html`<div class="chips"><button class="chip sm ${subject ? '' : 'on'}" onClick=${() => setSubject('')}>Все предметы</button>
          ${subjects.map((x) => html`<button class="chip sm ${subject === x ? 'on' : ''}" onClick=${() => setSubject(x)}>${x}</button>`)}</div>`}
        ${active.length > 0 && html`<div><h3 style="margin-bottom:10px">Актуальные</h3><div class="grid g2">${active.map((a) => html`<${AssignmentCard} a=${a} scale=${d.gradeScale} />`)}</div></div>`}
        ${past.length > 0 && html`<div><h3 style="margin-bottom:10px">Прошедшие</h3><div class="grid g2">${past.map((a) => html`<${AssignmentCard} a=${a} scale=${d.gradeScale} />`)}</div></div>`}
      </div>`;
  }}<//></div>`;
}

export function AssignmentPage({ id }) {
  const state = useAsync(() => api(`/learn/assignments/${id}`), [id]);
  return html`<div class="page narrow"><${Loader} state=${state}>${({ assignment: a, quiz, gradeScale }) => {
    const due = dueLabel(a.dueAt);
    const r = a.result;
    return html`
      <div class="crumbs"><a href="#/">Главная</a><span class="sep">/</span><a href="#/assignments">Задания</a></div>
      <div class="page-head"><div><div class="row wrap"><${Kind} value=${a.kind} />${a.subject && html`<span class="subj">${a.subject}</span>`}<h1>${a.title}</h1></div>
        <p class="row" style="gap:6px"><${Icon} name="clock" size=${14} style="flex:none" /><span><span class=${due.soon && a.state === 'active' ? 'due soon' : ''}>Срок сдачи: ${fmtDateTime(a.dueAt)}</span>${a.latePenalty && a.kind !== 'exam' ? ` · после срока −${a.latePenalty}% баллов` : ''}${a.kind === 'exam' ? ' · после срока сдать нельзя' : ''}</span></p></div>
        ${r?.grade != null && !quiz ? html`<div class="row" style="gap:10px"><span class="small soft">Оценка</span><${Grade} value=${r.grade} scale=${gradeScale} manual=${r.manual} big /></div>`
    : a.total > 0 && !quiz && html`<div style="min-width:220px"><div class="row between small bold"><span>Задачи на код</span><span>${a.solved}/${a.total}</span></div><${Progress} value=${a.total ? a.solved / a.total : 0} kind=${a.solved === a.total ? 'green' : ''} /></div>`}</div>
      ${r?.comment && html`<div class="alert row" style="margin-bottom:14px;gap:8px"><${Icon} name="message" size=${16} style="flex:none" /><span><b>Учитель:</b> ${r.comment}</span></div>`}
      ${a.description && html`<div class="card" style="margin-bottom:14px"><p class="soft" style="margin:0">${a.description}</p></div>`}
      ${quiz && html`<${QuizSection} a=${a} quiz=${quiz} scale=${gradeScale} onDone=${() => state.reload(true)} />`}
      ${a.tasks.length > 0 && html`${quiz && html`<h2 style="margin:24px 0 10px">Задачи на код</h2>`}<div class="card module"><div class="task-list">${a.tasks.map((t, i) => html`<${TaskRow} t=${{ ...t, no: i + 1 }} assignmentId=${a.id} />`)}</div></div>`}`;
  }}<//></div>`;
}

// ── Тест в задании ─────────────────────────────────────────────────────────
function QuizSection({ a, quiz, scale, onDone }) {
  const user = useStore((x) => x.user);
  const [retake, setRetake] = useState(false);
  const last = quiz.attempts[quiz.attempts.length - 1];
  if (user.role !== 'student') {
    return html`<div class="alert" style="margin-bottom:12px">Так тест видят ученики после срока сдачи — с правильными ответами.</div>
      <div class="stack" style="gap:10px">${quiz.questions.map((q, i) => html`<${QuestionCard} q=${q} n=${i + 1} value=${undefined} locked showKey />`)}</div>`;
  }
  if (quiz.attempts.length && !retake) {
    const best = quiz.attempts.reduce((m, x) => (x.percent > m.percent ? x : m), quiz.attempts[0]);
    return html`
      <div class="card result-card" style="margin-bottom:16px">
        ${a.result?.grade != null && html`<${Grade} value=${a.result.grade} scale=${scale} manual=${a.result.manual} big />`}
        <div style="flex:1;min-width:200px">
          <div class="bold" style="font-size:18px">Тест сдан${best.late ? ' после срока' : ''}</div>
          <div class="soft">${best.points} из ${best.max} ${plural(best.max, 'балла', 'баллов', 'баллов')} · ${best.percent}%${quiz.attempts.length > 1 ? ` · лучшая из ${quiz.attempts.length} попыток` : ''}</div>
          <div class="small muted" style="margin-top:4px">Сдано ${fmtDateTime(last.submittedAt)}</div>
        </div>
        ${quiz.canSubmit && html`<button class="btn" onClick=${() => setRetake(true)}><${Icon} name="rotate-ccw" size=${15} />Пройти ещё раз · осталось ${quiz.attemptsLeft}</button>`}
      </div>
      ${quiz.reviewOpen && quiz.review ? html`<h2 style="margin:0 0 10px">Разбор</h2><div class="stack" style="gap:10px">${quiz.questions.map((q, i) => html`<${AnswerReview} q=${q} n=${i + 1} given=${quiz.review.answers[q.id]} correct=${quiz.review.correct[q.id]} />`)}</div>`
    : html`<div class="card row" style="gap:10px"><${Icon} name="eye-off" size=${18} class="i-muted" style="flex:none" /><span class="soft">Правильные ответы откроются после срока сдачи — ${fmtDateTime(a.dueAt)}.</span></div>`}`;
  }
  if (!quiz.canSubmit) {
    return html`<div class="card"><${Empty} icon="clock" title=${a.kind === 'exam' ? 'Контрольная завершена' : 'Тест закрыт'}>${a.kind === 'exam' ? 'Срок сдачи прошёл — сдать работу уже нельзя.' : 'Попытки закончились.'}<//></div>`;
  }
  return html`<${QuizForm} a=${a} quiz=${quiz} userId=${user.id} onDone=${() => { setRetake(false); onDone(); }} />`;
}

function QuizForm({ a, quiz, userId, onDone }) {
  const key = `mektep-quiz-${a.id}-${userId}-${quiz.attempts.length}`;
  const [answers, setAnswers] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } });
  const [busy, setBusy] = useState(false);
  useEffect(() => { localStorage.setItem(key, JSON.stringify(answers)); }, [answers]);
  const answered = (q) => { const v = answers[q.id]; return v != null && v !== '' && !(Array.isArray(v) && !v.length); };
  const count = quiz.questions.filter(answered).length;
  const past = Date.parse(a.dueAt) < Date.now();
  async function submit() {
    const missing = quiz.questions.length - count;
    const text = `${missing ? `Без ответа: ${missing} ${plural(missing, 'вопрос', 'вопроса', 'вопросов')}. ` : ''}${quiz.attemptsLeft > 1 ? `После сдачи останется попыток: ${quiz.attemptsLeft - 1}.` : 'Это единственная попытка — изменить ответы после сдачи будет нельзя.'}`;
    if (!(await confirmDialog('Сдать тест?', text, { ok: 'Сдать' }))) return;
    setBusy(true);
    try {
      const r = await api(`/learn/assignments/${a.id}/attempt`, { body: { answers } });
      localStorage.removeItem(key);
      toast(r.result?.grade != null ? `Тест сдан · оценка ${r.result.grade}` : 'Тест сдан', { icon: 'check', kind: 'ok', text: `${r.points} из ${r.max} баллов · ${r.percent}%` });
      onDone();
    } catch (e) { toastError(e); setBusy(false); }
  }
  return html`
    ${past && html`<div class="alert bad" style="margin-bottom:12px">Срок сдачи прошёл. Тест можно сдать, но ${a.latePenalty ? `результат уменьшится на ${a.latePenalty}%` : 'он будет отмечен как сданный после срока'}.</div>`}
    <div class="stack" style="gap:10px">${quiz.questions.map((q, i) => html`<${QuestionCard} q=${q} n=${i + 1} value=${answers[q.id]} onChange=${(v) => setAnswers((x) => ({ ...x, [q.id]: v }))} />`)}</div>
    <div class="quiz-bar">
      <div style="flex:1"><div class="small bold">Отвечено ${count} из ${quiz.questions.length}</div><${Progress} value=${quiz.questions.length ? count / quiz.questions.length : 0} /></div>
      <span class="small muted hide-sm">Ответы сохраняются на этом компьютере</span>
      <button class="btn btn-primary" disabled=${busy} onClick=${submit}><${Icon} name="send" size=${15} />Сдать тест</button>
    </div>`;
}

function QuestionCard({ q, n, value, onChange, locked, showKey }) {
  const picked = (i) => (q.type === 'single' ? value === i : Array.isArray(value) && value.includes(i));
  const toggle = (i) => {
    if (locked) return;
    if (q.type === 'single') onChange(i);
    else { const cur = Array.isArray(value) ? value : []; onChange(cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((x, y) => x - y)); }
  };
  return html`<div class="card quiz-q">
    <div class="q-n">Вопрос ${n} · ${q.points} ${plural(q.points, 'балл', 'балла', 'баллов')}${q.type === 'multiple' && html`<span class="badge">несколько ответов</span>`}</div>
    <div class="q-text">${q.text}</div>
    ${q.type === 'text' ? (showKey ? html`<div class="small">Правильно: <b>${(q.answer || []).join(' / ')}</b></div>`
    : html`<input class="input" style="max-width:360px" placeholder="Ваш ответ" value=${value ?? ''} disabled=${locked} onInput=${(e) => onChange(e.target.value)} />`)
    : q.options.map((o, i) => html`<label class="answer-opt ${locked ? 'locked' : ''} ${showKey && q.answer?.includes(i) ? 'right' : picked(i) ? 'picked' : ''}">
        <input type=${q.type === 'single' ? 'radio' : 'checkbox'} name=${`ans-${q.id}`} checked=${picked(i)} disabled=${locked} onChange=${() => toggle(i)} /><span style="flex:1">${o}</span></label>`)}
  </div>`;
}

// ── Оценки ученика ─────────────────────────────────────────────────────────
export function Grades() {
  const state = useAsync(() => api('/learn/grades'));
  return html`<div class="page"><div class="page-head"><div><h1>Мои оценки</h1><p>Оценки за тесты и задания по предметам. Точка в углу — оценку поставил учитель.</p></div></div>
    <${Loader} state=${state}>${(d) => (!d.subjects.length ? html`<div class="card"><${Empty} icon="bar-chart" title="Оценок пока нет">Они появятся, когда вы сдадите первое задание.<//></div>` : html`
      <div class="grid g2">${d.subjects.map((sub) => {
    const graded = sub.items.filter((i) => i.grade != null);
    const pending = sub.items.filter((i) => i.status === 'todo');
    const missed = sub.items.filter((i) => i.status === 'missed');
    return html`<div class="card subject-card">
          <div class="row between" style="margin-bottom:12px"><h3 style="margin:0">${sub.name}</h3>
            <div class="row" style="gap:6px"><span class="small soft">Средний</span><b style="font-size:20px">${avgFmt(sub.average)}</b></div></div>
          ${graded.length ? html`<div class="grades-line" style="margin-bottom:10px">${[...graded].reverse().map((i) => html`<a href=${`#/assignment/${i.id}`} title=${`${i.title} · ${fmtDate(i.dueAt)}${i.percent != null ? ` · ${i.percent}%` : ''}${i.comment ? ` · ${i.comment}` : ''}`}><${Grade} value=${i.grade} scale=${d.gradeScale} manual=${i.manual} /></a>`)}</div>
            <div class="stack" style="gap:2px">${graded.slice(0, 4).map((i) => html`<a class="row small" href=${`#/assignment/${i.id}`} style="color:inherit;gap:8px;padding:3px 0">
              <span class="soft nowrap" style="min-width:44px">${fmtDate(i.dueAt)}</span><span class="ellipsis" style="flex:1">${i.title}${i.comment ? html`<span class="muted"> — ${i.comment}</span>` : ''}</span>
              ${i.percent != null && html`<span class="soft">${i.percent}%</span>`}<b style="min-width:14px;text-align:right">${i.grade}</b></a>`)}
              ${graded.length > 4 && html`<span class="tiny muted">и ещё ${graded.length - 4}</span>`}</div>`
    : html`<div class="small muted">Оценок пока нет</div>`}
          ${(pending.length > 0 || missed.length > 0) && html`<div class="stack" style="gap:4px;margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
            ${pending.map((i) => html`<a class="row small" href=${`#/assignment/${i.id}`} style="color:inherit;gap:6px"><${Icon} name="clock" size=${13} class="i-warn" /><span class="ellipsis" style="flex:1">${i.title}</span><span class="soft nowrap">до ${fmtDate(i.dueAt)}</span></a>`)}
            ${missed.map((i) => html`<a class="row small" href=${`#/assignment/${i.id}`} style="color:inherit;gap:6px"><${Icon} name="alert" size=${13} class="i-bad" /><span class="ellipsis" style="flex:1">${i.title}</span><span class="nowrap" style="color:var(--bad-ink)">не сдано</span></a>`)}</div>`}
        </div>`;
  })}</div>`)}<//></div>`;
}

export { timeAgo };
