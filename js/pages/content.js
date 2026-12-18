import { api, useStore } from '../api.js';
import {
  Avatar, CodeEditor, Difficulty, Empty, Grade, Icon, Kind, Loader, Md, Modal, Tabs, avgFmt, confirmDialog, downloadCsv, dueLabel, fmtDate,
  fmtDateTime, go, html, openDialog, plural, toLocalInput, toast, toastError, useAsync, useState,
} from '../ui.js';
import { openSubmission } from './people.js';

// ── Банк задач ─────────────────────────────────────────────────────────────
export function TeacherTasks() {
  const state = useAsync(() => api('/admin/tasks'));
  const [q, setQ] = useState('');
  return html`<div class="page">
    <div class="page-head"><div><h1>Банк задач</h1><p>Задачи с автопроверкой. Практические видны ученикам всегда, остальные — только в заданиях.</p></div>
      <div class="row"><input class="input" style="width:240px" placeholder="Поиск" value=${q} onInput=${(e) => setQ(e.target.value)} />
      <a class="btn btn-primary" href="#/t/task/new"><${Icon} name="plus" />Новая задача</a></div></div>
    <${Loader} state=${state}>${(d) => {
    const list = d.tasks.filter((t) => !q || `${t.title} ${t.topic}`.toLowerCase().includes(q.toLowerCase()));
    return html`<div class="card" style="padding:6px 0"><div class="table-wrap"><table class="table">
        <thead><tr><th>Задача</th><th>Тема</th><th>Сложность</th><th>Тестов</th><th>Решили</th><th>Попыток</th><th>Практика</th></tr></thead>
        <tbody>${list.map((t) => html`<tr class="click" onClick=${() => go(`/t/task/${t.id}`)}>
          <td class="bold">${t.title}</td><td class="soft">${t.topic}</td><td><${Difficulty} value=${t.difficulty} /></td><td>${t.tests}</td>
          <td>${t.solvers}</td><td class="muted">${t.attempts}</td><td>${t.isPractice ? html`<${Icon} name="check" class="i-ok" />` : ''}</td></tr>`)}</tbody></table></div></div>`;
  }}<//></div>`;
}

const EMPTY_TASK = {
  title: '', statement: '', topic: '', difficulty: 'easy', languages: ['python', 'javascript'], starter: {}, referenceSolution: '',
  tests: [{ input: '', output: '', hidden: false }], hints: [], xp: 10, timeLimitMs: 2000, isPractice: true,
};

export function TaskEditor({ id }) {
  const isNew = id === 'new';
  const state = useAsync(() => (isNew ? Promise.resolve({ task: EMPTY_TASK }) : api(`/admin/tasks/${id}`)), [id]);
  return html`<div class="page" style="max-width:1200px"><${Loader} state=${state}>${(d) => html`<${TaskForm} initial=${d.task} isNew=${isNew} />`}<//></div>`;
}

function TaskForm({ initial, isNew }) {
  const [t, setT] = useState(initial);
  const [tab, setTab] = useState('main');
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(null);
  const set = (patch) => setT((x) => ({ ...x, ...patch }));
  const setTest = (i, patch) => set({ tests: t.tests.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  async function save() {
    setBusy(true);
    try {
      if (isNew) { const r = await api('/admin/tasks', { body: t }); toast('Задача создана', { icon: 'check' }); go(`/t/task/${r.id}`); } else { await api.put(`/admin/tasks/${t.id}`, t); toast('Сохранено', { icon: 'check' }); }
    } catch (e) { toastError(e); } finally { setBusy(false); }
  }
  async function remove() {
    if (!(await confirmDialog('Удалить задачу?', 'Вместе с ней удалятся все решения учеников по этой задаче.', { ok: 'Удалить', danger: true }))) return;
    try { await api.del(`/admin/tasks/${t.id}`); go('/t/tasks'); } catch (e) { toastError(e); }
  }
  async function generate() {
    setBusy(true);
    try {
      const r = await api('/admin/tasks/generate-outputs', { body: { code: t.referenceSolution, language: t.languages[0], tests: t.tests, timeLimitMs: t.timeLimitMs } });
      const bad = r.outputs.filter((o) => o.status !== 'ok');
      set({ tests: t.tests.map((x, i) => ({ ...x, output: r.outputs[i].status === 'ok' ? r.outputs[i].output : x.output })) });
      if (bad.length) toast(`Эталон упал на ${bad.length} тестах`, { kind: 'bad', icon: 'alert', text: bad[0].stderr?.split('\n').pop() });
      else toast('Ответы заполнены эталонным решением', { icon: 'wand' });
    } catch (e) { toastError(e); } finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true);
    try { setCheck(await api('/admin/tasks/check', { body: t })); } catch (e) { toastError(e); } finally { setBusy(false); }
  }

  return html`
    <a href="#/t/tasks" class="small"><${Icon} name="arrow-left" size=${14} /> Банк задач</a>
    <div class="page-head" style="margin-top:8px"><h1>${isNew ? 'Новая задача' : t.title}</h1>
      <div class="row">${!isNew && html`<a class="btn" href=${`#/task/${t.id}`}><${Icon} name="eye" />Как видит ученик</a><button class="btn btn-danger" onClick=${remove}>Удалить</button>`}
        <button class="btn btn-primary" disabled=${busy} onClick=${save}><${Icon} name="save" />Сохранить</button></div></div>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['main', 'Условие'], ['tests', `Тесты (${t.tests.length})`], ['code', 'Эталон и шаблоны'], ['hints', `Подсказки (${t.hints.length})`]]} />
    ${tab === 'main' && html`<div class="grid g2">
      <div class="card stack" style="gap:12px">
        <label class="field"><span>Название</span><input class="input" value=${t.title} onInput=${(e) => set({ title: e.target.value })} /></label>
        <div class="grid g3">
          <label class="field"><span>Тема</span><input class="input" list="topics" value=${t.topic} onInput=${(e) => set({ topic: e.target.value })} />
            <datalist id="topics"><option>Ввод и вывод</option><option>Условия</option><option>Циклы</option><option>Строки</option><option>Списки</option><option>Алгоритмы</option></datalist></label>
          <label class="field"><span>Сложность</span><select class="select" value=${t.difficulty} onChange=${(e) => set({ difficulty: e.target.value, xp: { easy: 10, medium: 20, hard: 40 }[e.target.value] })}>
            <option value="easy">Лёгкая</option><option value="medium">Средняя</option><option value="hard">Сложная</option></select></label>
          <label class="field"><span>Награда, XP</span><input class="input" type="number" min="0" max="500" value=${t.xp} onInput=${(e) => set({ xp: Number(e.target.value) })} /></label>
        </div>
        <label class="field"><span>Условие (поддерживается **жирный**, \`код\`, списки)</span>
          <textarea class="textarea" rows="10" value=${t.statement} onInput=${(e) => set({ statement: e.target.value })} /></label>
        <div class="row wrap">
          ${[['python', 'Python'], ['javascript', 'JavaScript']].map(([l, n]) => html`<label class="check"><input type="checkbox" checked=${t.languages.includes(l)}
            onChange=${(e) => set({ languages: e.target.checked ? [...t.languages, l] : t.languages.filter((x) => x !== l) })} /> ${n}</label>`)}
          <label class="field" style="width:150px;margin-left:auto"><span>Лимит времени, мс</span><input class="input" type="number" min="200" max="10000" step="100" value=${t.timeLimitMs} onInput=${(e) => set({ timeLimitMs: Number(e.target.value) })} /></label>
        </div>
        <label class="check"><input type="checkbox" checked=${t.isPractice} onChange=${(e) => set({ isPractice: e.target.checked })} /> Показывать в практике (иначе — только в заданиях и контрольных)</label>
      </div>
      <div class="card"><div class="small bold soft" style="margin-bottom:8px">Предпросмотр</div><h2 style="margin-bottom:10px">${t.title || 'Без названия'}</h2><${Md} text=${t.statement} class="statement md" /></div>
    </div>`}
    ${tab === 'tests' && html`<div class="card">
      <div class="row wrap" style="margin-bottom:12px">
        <span class="soft small">Открытые тесты видны ученику как примеры, скрытые — только проверяют решение.</span>
        <button class="btn btn-sm right" onClick=${generate} disabled=${busy || !t.referenceSolution.trim()} title=${t.referenceSolution.trim() ? '' : 'Сначала напишите эталон на вкладке «Эталон»'}><${Icon} name="wand" size=${15} />Заполнить ответы эталоном</button>
        <button class="btn btn-sm" onClick=${verify} disabled=${busy || !t.referenceSolution.trim()}><${Icon} name="check-circle" size=${15} />Проверить тесты эталоном</button>
      </div>
      ${check && html`<div class="alert ${check.verdict === 'accepted' ? 'ok' : 'bad'}" style="margin-bottom:12px">Эталон: ${check.verdict === 'accepted' ? 'проходит все тесты' : `не проходит — ${check.passed}/${check.total}`}</div>`}
      <div class="stack">${t.tests.map((x, i) => html`<div class="grid" style="grid-template-columns:40px 1fr 1fr 120px 36px;align-items:start;gap:10px">
        <b class="muted" style="padding-top:8px">#${i + 1}</b>
        <textarea class="textarea mono" rows="3" placeholder="Ввод" value=${x.input} onInput=${(e) => setTest(i, { input: e.target.value })} style=${check?.results?.[i] && check.results[i].verdict !== 'ok' ? 'border-color:var(--bad)' : ''} />
        <textarea class="textarea mono" rows="3" placeholder="Ожидаемый вывод" value=${x.output} onInput=${(e) => setTest(i, { output: e.target.value })} />
        <label class="check" style="padding-top:8px"><input type="checkbox" checked=${x.hidden} onChange=${(e) => setTest(i, { hidden: e.target.checked })} /> скрытый</label>
        <button class="btn btn-sm btn-ghost" title="Удалить тест" onClick=${() => set({ tests: t.tests.filter((_, j) => j !== i) })}><${Icon} name="x" size=${15} /></button></div>`)}</div>
      <button class="btn btn-sm" style="margin-top:12px" onClick=${() => set({ tests: [...t.tests, { input: '', output: '', hidden: true }] })}><${Icon} name="plus" size=${15} />Тест</button>
    </div>`}
    ${tab === 'code' && html`<div class="grid g2">
      <div class="card editor-card"><div class="editor-bar"><b>Эталонное решение (${t.languages[0] === 'javascript' ? 'JavaScript' : 'Python'})</b><span class="small muted right">ученики его не видят</span></div>
        <${CodeEditor} value=${t.referenceSolution} language=${t.languages[0] || 'python'} onChange=${(v) => set({ referenceSolution: v })} size="short" /></div>
      <div class="stack">${t.languages.map((l) => html`<div class="card editor-card"><div class="editor-bar"><b>Шаблон: ${l === 'python' ? 'Python' : 'JavaScript'}</b><span class="small muted right">пусто — стандартный</span></div>
        <${CodeEditor} value=${t.starter[l] || ''} language=${l} onChange=${(v) => set({ starter: { ...t.starter, [l]: v } })} size="short" /></div>`)}</div>
    </div>`}
    ${tab === 'hints' && html`<div class="card stack">
      <p class="soft small">Ученик открывает подсказки по очереди; каждая уменьшает награду на 25%.</p>
      ${t.hints.map((h, i) => html`<div class="row"><b class="muted">${i + 1}</b><input class="input" value=${h} onInput=${(e) => set({ hints: t.hints.map((x, j) => (j === i ? e.target.value : x)) })} />
        <button class="btn btn-sm btn-ghost" title="Удалить подсказку" onClick=${() => set({ hints: t.hints.filter((_, j) => j !== i) })}><${Icon} name="x" size=${15} /></button></div>`)}
      ${t.hints.length < 5 && html`<button class="btn btn-sm" style="align-self:flex-start" onClick=${() => set({ hints: [...t.hints, ''] })}><${Icon} name="plus" size=${15} />Подсказка</button>`}
    </div>`}`;
}

// ── Задания ────────────────────────────────────────────────────────────────
const LAST_SUBJECT = 'mektep-last-subject';
const LAST_CLASS = 'mektep-gradebook-class';
const QTYPES = [['single', 'Один ответ'], ['multiple', 'Несколько ответов'], ['text', 'Ответ словом или числом']];

export function contentLabel(a) {
  return [a.questions > 0 && `${a.questions} ${plural(a.questions, 'вопрос', 'вопроса', 'вопросов')}`,
    a.tasks > 0 && `${a.tasks} ${plural(a.tasks, 'задача', 'задачи', 'задач')}`].filter(Boolean).join(' · ');
}

function useMeta() {
  return useAsync(async () => {
    const [c, s] = await Promise.all([api('/admin/classes'), api('/admin/subjects')]);
    return { classes: c.classes, subjects: s.subjects, gradeScale: s.gradeScale };
  });
}

export function TeacherAssignments() {
  const meta = useMeta();
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [mine, setMine] = useState(false);
  const qs = new URLSearchParams({ ...(classId && { classId }), ...(subjectId && { subjectId }), ...(mine && { mine: '1' }) }).toString();
  const state = useAsync(() => api(`/admin/assignments${qs ? `?${qs}` : ''}`), [qs]);
  return html`<div class="page">
    <div class="page-head"><div><h1>Задания</h1><p>Домашки, классные работы и контрольные по всем предметам: тесты с автопроверкой и задачи на код.</p></div>
      <a class="btn btn-primary" href="#/t/assignment/new"><${Icon} name="plus" />Выдать задание</a></div>
    <div class="row wrap" style="margin-bottom:14px">
      <select class="select" style="width:auto" value=${classId} onChange=${(e) => setClassId(e.target.value)}>
        <option value="">Все классы</option>${(meta.data?.classes || []).map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>
      <select class="select" style="width:auto" value=${subjectId} onChange=${(e) => setSubjectId(e.target.value)}>
        <option value="">Все предметы</option>${(meta.data?.subjects || []).map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>
      <div class="chips"><button class="chip sm ${mine ? '' : 'on'}" onClick=${() => setMine(false)}>Все учителя</button><button class="chip sm ${mine ? 'on' : ''}" onClick=${() => setMine(true)}>Мои</button></div>
    </div>
    <${Loader} state=${state}>${(d) => (!d.assignments.length ? html`<div class="card"><${Empty} icon="book" title="Заданий нет">Выдайте тест или домашку — ученики получат уведомление.<//></div>` : html`
      <div class="card" style="padding:6px 0"><div class="table-wrap"><table class="table"><thead><tr><th>Задание</th><th>Предмет</th><th>Класс</th><th>Содержание</th><th>Срок</th><th style="width:170px">Сдали</th></tr></thead>
      <tbody>${d.assignments.map((a) => {
    const due = dueLabel(a.dueAt);
    return html`<tr class="click" onClick=${() => go(`/t/assignment/${a.id}`)}>
          <td><div class="row"><${Kind} value=${a.kind} /><div style="min-width:0"><b>${a.title}</b>${a.author && html`<div class="tiny muted">${a.author}</div>`}</div></div></td>
          <td>${a.subject ? html`<span class="subj">${a.subject}</span>` : html`<span class="muted">—</span>`}</td><td>${a.className}</td><td class="small soft nowrap">${contentLabel(a)}</td>
          <td class="small nowrap ${due.soon && Date.parse(a.dueAt) > Date.now() ? 'due soon' : 'soft'}">${fmtDateTime(a.dueAt)}</td>
          <td><div class="row"><div class="progress" style="flex:1"><i style=${{ width: `${a.completion}%` }}></i></div><span class="small bold">${a.completion}%</span></div></td></tr>`;
  })}</tbody></table></div></div>`)}<//></div>`;
}

export function AssignmentEditor({ id }) {
  const isNew = id === 'new';
  const state = useAsync(async () => {
    const [classes, tasks, subjects, existing] = await Promise.all([api('/admin/classes'), api('/admin/tasks'), api('/admin/subjects'),
      isNew ? null : api(`/admin/assignments/${id}/progress`)]);
    return { classes: classes.classes, tasks: tasks.tasks, subjects: subjects.subjects, existing: existing?.assignment };
  }, [id]);
  return html`<div class="page" style="max-width:1100px"><${Loader} state=${state}>${(d) => html`<${AssignmentForm} data=${d} isNew=${isNew} />`}<//></div>`;
}

let keySeq = 0;
const newKey = () => `n${++keySeq}`;
function blankQuestion(type = 'single') {
  return { key: newKey(), type, text: '', points: 1, options: type === 'text' ? [] : ['', ''], answer: type === 'text' ? [''] : type === 'single' ? [0] : [] };
}

function AssignmentForm({ data, isNew }) {
  const e = data.existing;
  const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
  const lastSubject = Number(localStorage.getItem(LAST_SUBJECT));
  const [f, setF] = useState({
    title: e?.title || '', classId: e?.classId || data.classes[0]?.id || '', classIds: data.classes[0] ? [data.classes[0].id] : [],
    subjectId: e?.subjectId || (data.subjects.some((x) => x.id === lastSubject) ? lastSubject : data.subjects[0]?.id) || '',
    kind: e?.kind || 'homework', description: e?.description || '', maxAttempts: e?.maxAttempts || 1,
    opensAt: toLocalInput(e?.opensAt), dueAt: toLocalInput(e?.dueAt || inDays(7)), latePenalty: e?.latePenalty ?? 50, taskIds: e?.taskIds || [],
    questions: e ? e.questions.map((q) => ({ ...q, key: `q${q.id}` })) : [],
  });
  const [tab, setTab] = useState(e && e.taskIds.length && !e.questions.length ? 'code' : 'quiz');
  const [q, setQ] = useState('');
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const toggle = (tid) => set({ taskIds: f.taskIds.includes(tid) ? f.taskIds.filter((x) => x !== tid) : [...f.taskIds, tid] });
  const toggleClass = (cid) => set({ classIds: f.classIds.includes(cid) ? f.classIds.filter((x) => x !== cid) : [...f.classIds, cid] });
  const byId = Object.fromEntries(data.tasks.map((t) => [t.id, t]));
  const empty = !f.taskIds.length && !f.questions.length;

  async function save() {
    const body = {
      ...f, opensAt: new Date(f.opensAt).toISOString(), dueAt: new Date(f.dueAt).toISOString(),
      questions: f.questions.map(({ key, ...rest }) => rest),
    };
    localStorage.setItem(LAST_SUBJECT, String(f.subjectId));
    try {
      if (isNew) {
        const r = await api('/admin/assignments', { body });
        toast(r.ids.length > 1 ? `Задание выдано в ${r.ids.length} ${plural(r.ids.length, 'класс', 'класса', 'классов')}` : 'Задание выдано — ученики получили уведомление', { icon: 'send' });
        go(r.ids.length > 1 ? '/t/assignments' : `/t/assignment/${r.id}`);
      } else {
        await api.put(`/admin/assignments/${e.id}`, body);
        toast('Сохранено', { icon: 'check', text: e.questions.length ? 'Если меняли ответы, сданные тесты пересчитаны' : '' });
        go(`/t/assignment/${e.id}`);
      }
    } catch (err) { toastError(err); }
  }
  const quickDue = (hours) => set({ dueAt: toLocalInput(new Date(Date.now() + hours * 3600000).toISOString()) });

  return html`
    <a href="#/t/assignments" class="small"><${Icon} name="arrow-left" size=${14} /> Задания</a>
    <div class="page-head" style="margin-top:8px"><h1>${isNew ? 'Выдать задание' : 'Изменить задание'}</h1>
      <button class="btn btn-primary" onClick=${save} disabled=${!f.title || empty || (isNew && !f.classIds.length)}><${Icon} name=${isNew ? 'send' : 'save'} />${isNew ? 'Выдать' : 'Сохранить'}</button></div>
    <div class="card stack" style="gap:12px;margin-bottom:16px">
      <label class="field"><span>Название</span><input class="input" value=${f.title} onInput=${(ev) => set({ title: ev.target.value })} placeholder="Например: Тест по теме «Дроби»" /></label>
      <div class="grid g3">
        <label class="field"><span>Предмет</span><select class="select" value=${f.subjectId} onChange=${(ev) => set({ subjectId: Number(ev.target.value) })}>${data.subjects.map((x) => html`<option value=${x.id}>${x.name}</option>`)}</select></label>
        <label class="field"><span>Тип</span><select class="select" value=${f.kind} onChange=${(ev) => set({ kind: ev.target.value })}>
          <option value="homework">Домашка</option><option value="classwork">Классная работа</option><option value="exam">Контрольная</option></select></label>
        <label class="field"><span>Попыток на тест</span><select class="select" value=${f.maxAttempts} onChange=${(ev) => set({ maxAttempts: Number(ev.target.value) })}>
          ${[1, 2, 3, 5].map((n) => html`<option value=${n}>${n === 1 ? '1 — без пересдачи' : `${n}, засчитывается лучшая`}</option>`)}</select></label>
      </div>
      ${isNew ? html`<div class="field"><span>Классы ${f.classIds.length > 1 ? html`<span class="muted">· каждому классу — своя копия, срок можно поменять отдельно</span>` : ''}</span>
          <div class="chips">${data.classes.map((c) => html`<button type="button" class="chip sm ${f.classIds.includes(c.id) ? 'on' : ''}" onClick=${() => toggleClass(c.id)}>${c.name}</button>`)}</div></div>`
    : html`<label class="field"><span>Класс</span><select class="select" value=${f.classId} onChange=${(ev) => set({ classId: Number(ev.target.value) })}>${data.classes.map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select></label>`}
      ${f.kind === 'exam' && html`<div class="alert">Во время контрольной ученики видят только её; лента и чужие решения скрыты, после срока сдать нельзя. Режим интернета «Контрольная» включается в мониторе.</div>`}
      <div class="grid g3">
        <label class="field"><span>Открывается</span><input class="input" type="datetime-local" value=${f.opensAt} onInput=${(ev) => set({ opensAt: ev.target.value })} /></label>
        <label class="field"><span>Срок сдачи</span><input class="input" type="datetime-local" value=${f.dueAt} onInput=${(ev) => set({ dueAt: ev.target.value })} /></label>
        <label class="field"><span>Штраф за опоздание, %</span><input class="input" type="number" min="0" max="100" value=${f.latePenalty} onInput=${(ev) => set({ latePenalty: Number(ev.target.value) })} /></label>
      </div>
      <div class="row wrap small"><span class="soft">Срок:</span>${[[0.75, 'урок 45 мин'], [24, 'завтра'], [72, '3 дня'], [168, 'неделя']].map(([h, l]) => html`<button class="btn btn-sm btn-ghost" onClick=${() => quickDue(h)}>${l}</button>`)}</div>
      <label class="field"><span>Описание для учеников</span><textarea class="textarea" rows="2" value=${f.description} onInput=${(ev) => set({ description: ev.target.value })} placeholder="Например: параграфы 12–14" /></label>
    </div>
    <${Tabs} tabs=${[['quiz', `Тест · ${f.questions.length}`], ['code', `Задачи на код · ${f.taskIds.length}`]]} value=${tab} onChange=${setTab} />
    <div style="margin-top:14px">
    ${tab === 'quiz' ? html`<${QuizBuilder} questions=${f.questions} onChange=${(questions) => set({ questions })} />` : html`
      <div class="card">
        <div class="card-head"><h3>Задачи на код (${f.taskIds.length})</h3><input class="input" style="width:200px;height:32px" placeholder="Поиск" value=${q} onInput=${(ev) => setQ(ev.target.value)} /></div>
        <p class="small soft" style="margin-top:0">Каждая задача — 1 балл в итоге задания, засчитывается доля пройденных тестов.</p>
        ${f.taskIds.length > 0 && html`<div class="stack" style="gap:6px;margin-bottom:12px">${f.taskIds.map((tid, i) => html`<div class="row small" style="padding:6px 10px;background:var(--brand-soft);border-radius:8px">
          <b>${i + 1}.</b><span class="ellipsis">${byId[tid]?.title}</span><button class="btn btn-sm btn-ghost right" title="Убрать из задания" onClick=${() => toggle(tid)}><${Icon} name="x" size=${15} /></button></div>`)}</div>`}
        <div style="max-height:420px;overflow:auto">${data.tasks.filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase())).map((t) => html`
          <label class="row" style="padding:7px 4px;border-bottom:1px solid var(--border);cursor:pointer"><input type="checkbox" checked=${f.taskIds.includes(t.id)} onChange=${() => toggle(t.id)} />
            <span class="ellipsis" style="flex:1">${t.title}</span><span class="tiny muted">${t.topic}</span><${Difficulty} value=${t.difficulty} /></label>`)}</div>
      </div>`}
    </div>`;
}

function QuizBuilder({ questions, onChange }) {
  const upd = (i, patch) => onChange(questions.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i, d) => { const arr = [...questions]; const [x] = arr.splice(i, 1); arr.splice(i + d, 0, x); onChange(arr); };
  const remove = (i) => onChange(questions.filter((_, j) => j !== i));
  const copy = (i) => { const arr = [...questions]; arr.splice(i + 1, 0, { ...questions[i], id: undefined, key: newKey() }); onChange(arr); };
  const total = questions.reduce((s, x) => s + (Number(x.points) || 0), 0);
  return html`<div class="stack" style="gap:12px">
    ${!questions.length && html`<div class="card"><${Empty} icon="list-checks" title="В тесте пока нет вопросов">Добавьте вопросы: с выбором ответа или с ответом словом/числом. Проверка и оценка — автоматически.<//></div>`}
    ${questions.map((x, i) => html`<${QuestionEditor} key=${x.key} q=${x} n=${i + 1} count=${questions.length}
      onChange=${(p) => upd(i, p)} onMove=${(d) => move(i, d)} onRemove=${() => remove(i)} onCopy=${() => copy(i)} />`)}
    <div class="card row wrap" style="gap:8px;padding:14px 16px"><b class="small">Добавить вопрос:</b>
      ${QTYPES.map(([t, l]) => html`<button class="btn btn-sm" onClick=${() => onChange([...questions, blankQuestion(t)])}><${Icon} name="plus" size=${14} />${l}</button>`)}
      ${questions.length > 0 && html`<span class="right small soft">${questions.length} ${plural(questions.length, 'вопрос', 'вопроса', 'вопросов')} · ${total} ${plural(total, 'балл', 'балла', 'баллов')}</span>`}</div>
    <p class="small muted" style="margin:0">Оценка ставится сама по проценту баллов: 85% и выше — «5», от 65% — «4», от 40% — «3». Учитель может исправить её в журнале. Правильные ответы ученики увидят только после срока сдачи.</p>
  </div>`;
}

function QuestionEditor({ q, n, count, onChange, onMove, onRemove, onCopy }) {
  const setType = (type) => {
    if (type === q.type) return;
    if (type === 'text') return onChange({ type, options: [], answer: [''] });
    const options = q.type === 'text' ? ['', ''] : q.options;
    const answer = type === 'single' ? [q.type === 'text' ? 0 : (q.answer[0] ?? 0)] : q.type === 'text' ? [] : q.answer;
    onChange({ type, options, answer });
  };
  const toggleCorrect = (i) => (q.type === 'single' ? onChange({ answer: [i] })
    : onChange({ answer: q.answer.includes(i) ? q.answer.filter((x) => x !== i) : [...q.answer, i].sort((a, b) => a - b) }));
  const setOpt = (i, v) => onChange({ options: q.options.map((o, j) => (j === i ? v : o)) });
  const removeOpt = (i) => onChange({ options: q.options.filter((_, j) => j !== i), answer: q.answer.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) });
  return html`<div class="card q-edit">
    <div class="q-head">
      <b>Вопрос ${n}</b>
      <select class="select" value=${q.type} onChange=${(e) => setType(e.target.value)}>${QTYPES.map(([t, l]) => html`<option value=${t}>${l}</option>`)}</select>
      <label class="row small soft" style="gap:6px"><input class="input q-pts" type="number" min="1" max="100" value=${q.points} onInput=${(e) => onChange({ points: Number(e.target.value) || 1 })} />${plural(q.points, 'балл', 'балла', 'баллов')}</label>
      <div class="right row" style="gap:2px">
        <button class="btn btn-sm btn-ghost btn-icon" title="Выше" disabled=${n === 1} onClick=${() => onMove(-1)}><${Icon} name="chevron-up" size=${16} /></button>
        <button class="btn btn-sm btn-ghost btn-icon" title="Ниже" disabled=${n === count} onClick=${() => onMove(1)}><${Icon} name="chevron-down" size=${16} /></button>
        <button class="btn btn-sm btn-ghost btn-icon" title="Копировать вопрос" onClick=${onCopy}><${Icon} name="copy" size=${15} /></button>
        <button class="btn btn-sm btn-ghost btn-icon" title="Удалить вопрос" onClick=${onRemove}><${Icon} name="trash" size=${15} /></button>
      </div>
    </div>
    <textarea class="textarea" rows="2" placeholder="Текст вопроса" value=${q.text} onInput=${(e) => onChange({ text: e.target.value })} />
    ${q.type === 'text' ? html`<div class="field" style="margin-top:10px"><span>Правильные ответы — каждый с новой строки</span>
        <textarea class="textarea" rows="2" placeholder="Например: 600" value=${q.answer.join('\n')} onInput=${(e) => onChange({ answer: e.target.value.split('\n') })} />
        <span class="tiny muted">Регистр, лишние пробелы, «ё/е» и точка в конце не важны; 0,5 и 0.5 считаются одинаково.</span></div>`
    : html`<div class="stack" style="gap:8px;margin-top:10px">
        <div class="tiny muted">${q.type === 'single' ? 'Отметьте правильный вариант' : 'Отметьте все правильные варианты — балл дадут, только если выбраны все верные и ни одного лишнего'}</div>
        ${q.options.map((o, i) => html`<div class="q-opt ${q.answer.includes(i) ? 'correct' : ''}">
          <input type=${q.type === 'single' ? 'radio' : 'checkbox'} name=${`q-${q.key}`} checked=${q.answer.includes(i)} onChange=${() => toggleCorrect(i)} title="Правильный ответ" />
          <input class="input" value=${o} placeholder=${`Вариант ${i + 1}`} onInput=${(e) => setOpt(i, e.target.value)} />
          <button class="btn btn-sm btn-ghost btn-icon" title="Удалить вариант" disabled=${q.options.length <= 2} onClick=${() => removeOpt(i)}><${Icon} name="x" size=${15} /></button></div>`)}
        ${q.options.length < 10 && html`<button class="btn btn-sm btn-ghost" style="align-self:flex-start" onClick=${() => onChange({ options: [...q.options, ''] })}><${Icon} name="plus" size=${14} />Вариант</button>`}
      </div>`}
  </div>`;
}

// ── Журнал задания ─────────────────────────────────────────────────────────
const STATUS_TEXT = { todo: 'не сдано', missed: 'не сдал', submitted: 'сдано', graded: 'оценено' };

export function Journal({ id }) {
  const state = useAsync(() => api(`/admin/assignments/${id}/progress`), [id]);
  async function remove(a) {
    if (!(await confirmDialog('Удалить задание?', 'Задание, ответы на тест и оценки по нему пропадут. Решения задач на код сохранятся.', { ok: 'Удалить', danger: true }))) return;
    try { await api.del(`/admin/assignments/${a.id}`); go('/t/assignments'); } catch (e) { toastError(e); }
  }
  return html`<div class="page" style="max-width:1500px"><${Loader} state=${state}>${(d) => {
    const a = d.assignment;
    const due = dueLabel(a.dueAt);
    const hasQuiz = a.questions.length > 0;
    const graded = d.rows.filter((r) => r.grade != null);
    const avg = graded.length ? Math.round((graded.reduce((s, r) => s + r.grade, 0) / graded.length) * 10) / 10 : null;
    const done = d.rows.filter((r) => r.percent != null).length;
    const exportCsv = () => downloadCsv(`${a.className}-${a.title}.csv`, [
      ['Ученик', ...(hasQuiz ? ['Тест, %'] : []), ...d.tasks.map((t) => t.title), 'Итог, %', 'Оценка'],
      ...d.rows.map((r) => [r.student.fullName, ...(hasQuiz ? [r.quiz ? r.quiz.percent : ''] : []), ...r.cells.map((c) => (c.score == null ? '' : c.score)), r.percent ?? '', r.grade ?? '']),
    ]);
    return html`
      <a href="#/t/assignments" class="small"><${Icon} name="arrow-left" size=${14} /> Задания</a>
      <div class="page-head" style="margin-top:8px"><div><div class="row wrap"><${Kind} value=${a.kind} />${a.subject && html`<span class="subj">${a.subject}</span>`}<h1>${a.title}</h1></div>
        <p>${a.className} · ${due.text}${a.latePenalty ? ` · штраф за опоздание ${a.latePenalty}%` : ''}${hasQuiz ? ` · ${a.questions.length} ${plural(a.questions.length, 'вопрос', 'вопроса', 'вопросов')}, попыток: ${a.maxAttempts}` : ''}</p></div>
        <div class="row wrap"><button class="btn" onClick=${exportCsv}><${Icon} name="download" />CSV</button>
          ${a.canEdit && html`<a class="btn" href=${`#/t/assignment/${a.id}?edit=1`}><${Icon} name="pencil" />Изменить</a><button class="btn btn-danger" onClick=${() => remove(a)}>Удалить</button>`}</div></div>
      <div class="grid g3" style="margin-bottom:16px">
        <div class="card"><div class="small bold soft">Сдали</div><div class="big-num" style="margin-top:6px">${done} <span class="small soft">из ${d.rows.length}</span></div></div>
        <div class="card"><div class="small bold soft">Средняя оценка</div><div class="big-num" style="margin-top:6px">${avgFmt(avg)}</div></div>
        <div class="card"><div class="small bold soft">Оценки</div><div class="row" style="margin-top:8px;gap:6px">${[...new Set(graded.map((r) => r.grade))].sort((x, y) => y - x).map((g) => html`<span class="row" style="gap:4px"><${Grade} value=${g} scale=${d.gradeScale} /><span class="small soft">× ${graded.filter((r) => r.grade === g).length}</span></span>`)}${!graded.length && html`<span class="muted small">пока нет</span>`}</div></div>
      </div>
      <div class="card" style="padding:8px 0"><div class="table-wrap"><table class="table journal">
        <thead><tr><th>Ученик</th>${hasQuiz && html`<th>Тест</th>`}${d.tasks.map((t, i) => html`<th title=${t.title} style="max-width:120px"><div class="ellipsis" style="max-width:110px">${i + 1}. ${t.title}</div></th>`)}<th>Итог</th><th>Оценка</th></tr></thead>
        <tbody>${d.rows.map((r) => html`<tr>
          <td><div class="row"><${Avatar} name=${r.student.fullName} color=${r.student.color} size=${26} /><a href=${`#/profile/${r.student.id}`} class="nowrap" style="color:inherit">${r.student.fullName}</a></div></td>
          ${hasQuiz && html`<td>${r.quiz ? html`<span class="cell ${r.quiz.percent >= 65 ? 'solved' : 'partial'} ${r.quiz.late ? 'late' : ''}" title=${`${r.quiz.points} из ${r.quiz.max} баллов · попыток: ${r.quiz.attempts}${r.quiz.late ? ' · после срока' : ''} — открыть ответы`}
              onClick=${() => openAttempts(a, r.student, () => state.reload(true))}>${r.quiz.percent}%</span>` : html`<span class="cell none">—</span>`}</td>`}
          ${r.cells.map((c) => html`<td>${c.attempts === 0 ? html`<span class="cell none">—</span>` : html`<span class="cell ${c.solved ? 'solved' : 'partial'} ${c.late ? 'late' : ''}"
            title=${`${c.attempts} попыт.${c.late ? ', опоздание' : ''}${c.flagged ? ', похоже на чужое решение' : ''}`} onClick=${() => openSubmission(c.submissionId, () => state.reload(true))}>
            ${c.score}%${c.flagged && html`<span class="flag" style="display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:var(--surface);box-shadow:0 0 0 1px var(--border)"><${Icon} name="alert" size=${11} class="i-bad" /></span>`}</span>`}</td>`)}
          <td class="bold">${r.percent == null ? html`<span class="muted small">${STATUS_TEXT[r.status]}</span>` : `${r.percent}%`}</td>
          <td><button class="btn btn-ghost btn-sm" style="padding:0 4px;height:auto" disabled=${!a.canEdit} title=${a.canEdit ? 'Поставить или исправить оценку' : 'Оценки ставит автор задания'}
            onClick=${() => openGrade(a, r, d.gradeScale, () => state.reload(true))}>${r.grade != null ? html`<${Grade} value=${r.grade} scale=${d.gradeScale} manual=${r.manual} />` : html`<span class="grade-empty ${r.status === 'missed' ? 'missed' : ''}">${r.status === 'missed' ? 'н/с' : '·'}</span>`}</button>
            ${r.comment && html`<span title=${r.comment} style="vertical-align:middle"><${Icon} name="message" size=${13} class="i-muted" /></span>`}</td></tr>`)}</tbody>
      </table></div></div>
      <div class="row wrap small muted" style="margin-top:10px;gap:16px"><span><span class="cell solved" style="min-width:24px;height:18px"></span> хорошо</span>
        <span><span class="cell partial" style="min-width:24px;height:18px"></span> частично</span><span><span class="cell solved late" style="min-width:24px;height:18px"></span> после срока</span>
        <span><span class="grade gr5" style="min-width:20px;height:18px;font-size:11px">5<i class="grade-dot"></i></span> оценка исправлена учителем</span><span>н/с — не сдал в срок</span><span>Нажмите на ячейку, чтобы открыть ответы или поставить оценку</span></div>`;
  }}<//></div>`;
}

function openGrade(a, r, scale, onSaved) {
  const min = scale === 10 ? 1 : 2;
  const grades = Array.from({ length: scale - min + 1 }, (_, i) => scale - i);
  openDialog((close) => {
    function Body() {
      const [comment, setComment] = useState(r.comment || '');
      async function save(grade) {
        try { await api.put(`/admin/assignments/${a.id}/grades/${r.student.id}`, { grade, comment }); close(); onSaved(); } catch (e) { toastError(e); }
      }
      return html`<${Modal} title=${r.student.fullName} onClose=${() => close()}>
        <p class="soft" style="margin-top:0">${a.title}${r.percent != null ? ` · результат ${r.percent}%, по нему — «${r.autoGrade}»` : ' · ещё не сдано'}</p>
        <label class="field" style="margin-bottom:14px"><span>Комментарий ученику (необязательно)</span><input class="input" value=${comment} onInput=${(e) => setComment(e.target.value)} placeholder="Например: хорошо отвечал устно на уроке" /></label>
        <div class="field"><span>Оценка — нажмите, чтобы поставить</span>
          <div class="chips">${grades.map((g) => html`<button class="chip ${r.manual && r.grade === g ? 'on' : ''}" style="min-width:44px;justify-content:center;font-size:16px;font-weight:700" onClick=${() => save(g)}>${g}</button>`)}</div></div>
        ${r.manual && html`<button class="btn btn-sm btn-ghost" style="margin-top:12px" onClick=${() => save(null)}><${Icon} name="rotate-ccw" size=${14} />${r.autoGrade != null ? `Вернуть оценку по тесту («${r.autoGrade}»)` : 'Убрать оценку'}</button>`}
      <//>`;
    }
    return html`<${Body} />`;
  });
}

async function openAttempts(a, student, onChanged) {
  let d;
  try { d = await api(`/admin/assignments/${a.id}/attempts/${student.id}`); } catch (e) { toastError(e); return; }
  openDialog((close) => {
    function Body() {
      const [idx, setIdx] = useState(d.attempts.length - 1);
      const [sure, setSure] = useState(false);
      const at = d.attempts[idx];
      const ok = Object.fromEntries(at.results.map((x) => [x.id, x.correct]));
      async function reset() {
        try { await api.del(`/admin/assignments/${a.id}/attempts/${student.id}`); close(); onChanged(); toast('Ученик может пересдать тест', { icon: 'rotate-ccw' }); } catch (e) { toastError(e); }
      }
      const resetBtn = !a.canEdit ? null : sure
        ? html`<span class="small soft">Ответы удалятся, тест можно будет пройти заново.</span><button class="btn btn-danger" onClick=${reset}>Да, разрешить</button>`
        : html`<button class="btn" onClick=${() => setSure(true)}><${Icon} name="rotate-ccw" size=${15} />Разрешить пересдачу</button>`;
      return html`<${Modal} wide title=${`${student.fullName}: ответы`} onClose=${() => close()}
        footer=${html`${resetBtn}<button class="btn btn-primary" onClick=${() => close()}>Готово</button>`}>
        <div class="row wrap" style="margin-bottom:12px;gap:8px">
          ${d.attempts.length > 1 && d.attempts.map((x, i) => html`<button class="chip sm ${i === idx ? 'on' : ''}" onClick=${() => setIdx(i)}>Попытка ${i + 1}: ${x.percent}%</button>`)}
          <span class="small soft">${at.points} из ${at.max} баллов · ${at.percent}% · ${fmtDateTime(at.submittedAt)}${at.late ? ' · после срока' : ''}</span></div>
        <div class="stack" style="gap:10px">${d.questions.map((q, i) => html`<${AnswerReview} q=${q} n=${i + 1} given=${at.answers[q.id]} correct=${ok[q.id]} />`)}</div>
      <//>`;
    }
    return html`<${Body} />`;
  });
}

/** Вопрос с ответом ученика и правильным ответом (учителю и ученику после срока). */
export function AnswerReview({ q, n, given, correct }) {
  const picked = (i) => (q.type === 'single' ? given === i : Array.isArray(given) && given.includes(i));
  return html`<div class="card quiz-q ${correct ? 'ok' : 'bad'}">
    <div class="q-n">Вопрос ${n} · ${q.points} ${plural(q.points, 'балл', 'балла', 'баллов')}<span class="right badge ${correct ? 'b-ok' : 'b-bad'}"><${Icon} name=${correct ? 'check' : 'x'} size=${13} />${correct ? 'верно' : 'неверно'}</span></div>
    <div class="q-text">${q.text}</div>
    ${q.type === 'text' ? html`<div class="small"><div>Ответ: <b>${given ?? '—'}</b></div><div class="soft">Правильно: ${q.answer.join(' / ')}</div></div>`
    : q.options.map((o, i) => html`<div class="answer-opt locked ${q.answer.includes(i) ? 'right' : picked(i) ? 'wrong' : ''}">
        <input type=${q.type === 'single' ? 'radio' : 'checkbox'} checked=${picked(i)} disabled /><span style="flex:1">${o}</span>
        ${q.answer.includes(i) && html`<${Icon} name="check" size=${15} class="i-ok" />`}</div>`)}
  </div>`;
}

// ── Журнал оценок класса ───────────────────────────────────────────────────
export function Gradebook() {
  const meta = useMeta();
  const me = useStore((x) => x.user);
  return html`<div class="page" style="max-width:1500px"><${Loader} state=${meta}>${(m) => html`<${GradebookView} meta=${m} admin=${me.role === 'admin'} onMeta=${() => meta.reload(true)} />`}<//></div>`;
}

function GradebookView({ meta, admin, onMeta }) {
  const saved = Number(localStorage.getItem(LAST_CLASS));
  const [classId, setClassId] = useState(meta.classes.some((c) => c.id === saved) ? saved : meta.classes[0]?.id || '');
  const [subjectId, setSubjectId] = useState(localStorage.getItem(LAST_SUBJECT) || '');
  const state = useAsync(() => (classId ? api(`/admin/gradebook?classId=${classId}${subjectId ? `&subjectId=${subjectId}` : ''}`) : Promise.resolve(null)), [classId, subjectId]);
  const pickClass = (v) => { setClassId(Number(v)); localStorage.setItem(LAST_CLASS, v); };
  return html`
    <div class="page-head"><div><h1>Журнал оценок</h1><p>Оценки за задания по классу и предмету. Средний балл считается по выставленным оценкам; шкала — ${meta.gradeScale === 10 ? '10-балльная' : '5-балльная'}.</p></div>
      <div class="row wrap">
        <select class="select" style="width:auto" value=${classId} onChange=${(e) => pickClass(e.target.value)}>${meta.classes.map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>
        <select class="select" style="width:auto" value=${subjectId} onChange=${(e) => setSubjectId(e.target.value)}><option value="">Все предметы</option>${meta.subjects.map((x) => html`<option value=${x.id}>${x.name}</option>`)}</select>
        ${admin && html`<button class="btn" onClick=${() => openSubjects(meta, onMeta)}><${Icon} name="pencil" size=${15} />Предметы и шкала</button>`}
      </div></div>
    <${Loader} state=${state}>${(d) => {
    if (!d) return html`<div class="card"><${Empty} icon="users" title="Нет классов">Создайте класс в разделе «Классы».<//></div>`;
    if (!d.assignments.length) return html`<div class="card"><${Empty} icon="list-checks" title="Пока нет заданий">${d.subject ? `По предмету «${d.subject.name}» в ${d.class.name} ещё ничего не выдано.` : `В ${d.class.name} ещё нет заданий.`}<//></div>`;
    const showSubject = !d.subject;
    const subjOf = Object.fromEntries(meta.subjects.map((x) => [x.id, x.name]));
    const exportCsv = () => downloadCsv(`${d.class.name}-${d.subject?.name || 'все предметы'}.csv`, [
      ['Ученик', ...d.assignments.map((a) => `${fmtDate(a.dueAt)} ${a.title}`), 'Средний'],
      ...d.rows.map((r) => [r.student.fullName, ...r.cells.map((c) => (c.grade ?? (c.status === 'missed' ? 'н/с' : ''))), r.average ?? '']),
    ]);
    return html`<div class="card" style="padding:8px 0"><div class="row" style="padding:4px 16px 8px"><b>${d.class.name}${d.subject ? ` · ${d.subject.name}` : ''}</b>
        <button class="btn btn-sm right" onClick=${exportCsv}><${Icon} name="download" size=${14} />CSV</button></div>
      <div class="table-wrap"><table class="table gradebook">
        <thead><tr><th>Ученик</th>${d.assignments.map((a) => html`<th title=${`${a.title}${showSubject ? ` · ${subjOf[a.subjectId] || ''}` : ''}`}>
          <span class="gb-date">${new Date(a.dueAt).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}</span><span class="gb-title">${showSubject ? (subjOf[a.subjectId] || a.title) : a.title}</span></th>`)}<th>Средний</th></tr></thead>
        <tbody>${d.rows.map((r) => html`<tr>
          <td><div class="row"><${Avatar} name=${r.student.fullName} color=${r.student.color} size=${24} /><span class="nowrap">${r.student.fullName}</span></div></td>
          ${r.cells.map((c, i) => html`<td class="click-cell" onClick=${() => go(`/t/assignment/${d.assignments[i].id}`)} title=${c.percent != null ? `${c.percent}%` : STATUS_TEXT[c.status]}>
            ${c.grade != null ? html`<${Grade} value=${c.grade} scale=${d.gradeScale} manual=${c.manual} />` : html`<span class="grade-empty ${c.status === 'missed' ? 'missed' : ''}">${c.status === 'missed' ? 'н/с' : '·'}</span>`}</td>`)}
          <td class="bold">${avgFmt(r.average)}</td></tr>`)}</tbody>
      </table></div></div>
      <p class="small muted" style="margin-top:10px">Точка в углу — оценку исправил учитель. «н/с» — не сдал в срок, «·» — срок ещё не прошёл. Нажмите на оценку, чтобы открыть журнал задания.</p>`;
  }}<//>`;
}

function openSubjects(meta, onChanged) {
  openDialog((close) => {
    function Body() {
      const [list, setList] = useState(meta.subjects);
      const [name, setName] = useState('');
      const [scale, setScale] = useState(meta.gradeScale);
      const reload = async () => { const r = await api('/admin/subjects'); setList(r.subjects); onChanged(); };
      async function add() {
        try { await api('/admin/subjects', { body: { name } }); setName(''); await reload(); } catch (e) { toastError(e); }
      }
      async function del(x) {
        try { await api.del(`/admin/subjects/${x.id}`); await reload(); } catch (e) { toastError(e); }
      }
      async function pickScale(v) {
        try { await api.put('/admin/grade-scale', { scale: v }); setScale(v); onChanged(); } catch (e) { toastError(e); }
      }
      return html`<${Modal} title="Предметы и шкала оценок" onClose=${() => close()} footer=${html`<button class="btn btn-primary" onClick=${() => close()}>Готово</button>`}>
        <div class="field" style="margin-bottom:16px"><span>Шкала оценок</span><div class="chips">
          <button class="chip sm ${scale === 5 ? 'on' : ''}" onClick=${() => pickScale(5)}>5-балльная (2–5)</button>
          <button class="chip sm ${scale === 10 ? 'on' : ''}" onClick=${() => pickScale(10)}>10-балльная (1–10)</button></div>
          <span class="tiny muted">5-балльная: 85% — «5», 65% — «4», 40% — «3». 10-балльная: каждые 10% — балл.</span></div>
        <div class="field"><span>Предметы</span></div>
        <div style="max-height:320px;overflow:auto;margin-bottom:10px">${list.map((x) => html`<div class="row" style="padding:6px 2px;border-bottom:1px solid var(--border)">
          <span style="flex:1">${x.name}</span><span class="tiny muted">${x.assignments ? `${x.assignments} ${plural(x.assignments, 'задание', 'задания', 'заданий')}` : ''}</span>
          <button class="btn btn-sm btn-ghost btn-icon" title=${x.assignments ? 'По предмету есть задания' : 'Удалить предмет'} disabled=${x.assignments > 0} onClick=${() => del(x)}><${Icon} name="trash" size=${14} /></button></div>`)}</div>
        <div class="row"><input class="input" placeholder="Новый предмет" value=${name} onInput=${(e) => setName(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && name.trim() && add()} />
          <button class="btn" disabled=${!name.trim()} onClick=${add}><${Icon} name="plus" size=${15} />Добавить</button></div>
      <//>`;
    }
    return html`<${Body} />`;
  });
}
