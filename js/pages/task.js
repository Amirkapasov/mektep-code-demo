import { api, liveSend, store, useStore } from '../api.js';
import {
  Avatar, CodeEditor, CodeView, Difficulty, Empty, Icon, Loader, Md, Modal, Spinner, Tabs, Verdict, achIcon, confirmDialog, days, dueLabel,
  fmtDateTime, html, openDialog, timeAgo, toast, toastError, useAsync, useEffect, useRef, useState,
} from '../ui.js';
import { practiceModules } from './student.js';

export function TaskPage({ id, assignmentId }) {
  const state = useAsync(() => api(`/learn/tasks/${id}${assignmentId ? `?assignment=${assignmentId}` : ''}`), [id, assignmentId]);
  return html`<div class="page"><div class="lesson"><${Loader} state=${state}>${(d) => html`<${Solver} data=${d} reload=${() => state.reload(true)} assignmentId=${assignmentId} />`}<//></div></div>`;
}

// Шаги урока: задачи задания или задачи той же темы практики.
function useSteps(task, assignmentId, version) {
  const [steps, setSteps] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = assignmentId
      ? api(`/learn/assignments/${assignmentId}`).then(({ assignment: a }) => ({
        title: a.title, href: `#/assignment/${a.id}`, parent: ['Задания', '#/assignments'],
        tasks: a.tasks.map((t, i) => ({ ...t, no: String(i + 1), href: `#/task/${t.id}?a=${a.id}` })),
      }))
      : api('/learn/tasks').then((d) => {
        if (d.exam) return { title: d.exam.title, href: '#/tasks', parent: null, tasks: d.tasks.map((t, i) => ({ ...t, no: String(i + 1), href: `#/task/${t.id}` })) };
        const m = practiceModules(d.tasks).find((x) => x.tasks.some((t) => t.id === task.id));
        return m && { title: `${m.no}. ${m.topic}`, href: '#/tasks', parent: ['Практика', '#/tasks'], tasks: m.tasks.map((t) => ({ ...t, href: `#/task/${t.id}` })) };
      });
    load.then((v) => alive && setSteps(v || null), () => alive && setSteps(null));
    return () => { alive = false; };
  }, [task.id, assignmentId, version]);
  return steps;
}

function StepBar({ steps, current }) {
  const i = steps.tasks.findIndex((t) => t.id === current);
  const prev = steps.tasks[i - 1];
  const next = steps.tasks[i + 1];
  return html`<div class="steps" aria-label="Шаги урока">
    <a class="step-arrow ${prev ? '' : 'off'}" href=${prev?.href} title="Предыдущий шаг"><${Icon} name="chevron-left" size=${18} /></a>
    ${steps.tasks.map((t) => html`<a class="step ${t.solved ? 'solved' : t.attempts ? 'tried' : ''} ${t.id === current ? 'cur' : ''}" href=${t.href}
        title=${`${t.no ? `${t.no}. ` : ''}${t.title}${t.solved ? ' — решено' : ''}`}>${t.solved ? html`<${Icon} name="check" size=${14} stroke=${3} />` : t.no.split('.').pop()}</a>`)}
    <a class="step-arrow ${next ? '' : 'off'}" href=${next?.href} title="Следующий шаг"><${Icon} name="chevron-right" size=${18} /></a>
  </div>`;
}

const PRAISE = ['Верно! Так держать.', 'Верно! Отличное решение.', 'Правильно! Хорошая работа.', 'Верно! Задача решена.'];

function Solver({ data, reload, assignmentId }) {
  const user = useStore((s) => s.user);
  const { task } = data;
  const initialLang = data.draft?.language && task.languages.includes(data.draft.language) ? data.draft.language : task.languages[0];
  const [language, setLanguage] = useState(initialLang);
  const [code, setCode] = useState(data.draft?.code ?? task.starter[initialLang] ?? '');
  const [tab, setTab] = useState('history');
  const [panel, setPanel] = useState(null); // 'run' | 'submit'
  const [input, setInput] = useState(task.examples[0]?.input ?? '');
  const [busy, setBusy] = useState(null);
  const [runResult, setRunResult] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [hints, setHints] = useState(data.hints);
  const [openTest, setOpenTest] = useState(null);
  const [version, setVersion] = useState(0);
  const draftTimer = useRef(null);
  const steps = useSteps(task, assignmentId || data.assignment?.id, version);
  const idx = steps ? steps.tasks.findIndex((t) => t.id === task.id) : -1;
  const nextStep = idx >= 0 ? steps.tasks[idx + 1] : null;
  const stepNo = idx >= 0 ? steps.tasks[idx].no : null;

  // Автосохранение черновика: учитель видит «живой код», ученик не теряет работу.
  function onCode(v) {
    setCode(v);
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => liveSend({ type: 'draft', taskId: task.id, language, code: v }), 1200);
  }
  useEffect(() => () => clearTimeout(draftTimer.current), []);

  async function switchLanguage(next) {
    if (next === language) return;
    const pristine = !code.trim() || code === task.starter[language];
    if (!pristine && !(await confirmDialog('Сменить язык?', 'Текущий код будет заменён шаблоном для другого языка.', { ok: 'Сменить' }))) return;
    setLanguage(next);
    setCode(task.starter[next] ?? '');
  }

  async function resetCode() {
    if (await confirmDialog('Сбросить код?', 'Редактор вернётся к исходному шаблону.', { ok: 'Сбросить', danger: true })) onCode(task.starter[language] ?? '');
  }

  async function run() {
    setPanel('run');
    setBusy('run');
    revealResult();
    try { setRunResult(await api(`/learn/tasks/${task.id}/run`, { body: { language, code, input } })); revealResult(); } catch (e) { toastError(e); } finally { setBusy(null); }
  }

  // Результат появляется под редактором — прокручиваем к нему.
  function revealResult() {
    setTimeout(() => document.querySelector('.result-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  }

  async function submit() {
    if (busy) return;
    setPanel('submit');
    setBusy('submit');
    setOpenTest(null);
    revealResult();
    try {
      const r = await api(`/learn/tasks/${task.id}/submit`, { body: { language, code, assignmentId: assignmentId || data.assignment?.id } });
      setSubmission(r.submission);
      revealResult();
      const firstBad = r.submission.results.find((t) => t.verdict !== 'ok' && !t.hidden && t.verdict !== 'skipped');
      if (firstBad) setOpenTest(firstBad.n);
      if (r.gamification) {
        store.set((s) => ({ statsVersion: (s.statsVersion || 0) + 1 }));
        celebrate(r.gamification, nextStep);
      }
      setVersion((v) => v + 1);
      reload();
    } catch (e) { toastError(e); } finally { setBusy(null); }
  }

  async function takeHint() {
    const index = hints.length;
    const ok = await confirmDialog('Открыть подсказку?', `Подсказка уменьшит награду за задачу на 25% (минимум — четверть XP). Осталось подсказок: ${task.hintsCount - index}.`, { ok: 'Открыть' });
    if (!ok) return;
    try { const h = await api(`/learn/tasks/${task.id}/hints/${index}`, { body: {} }); setHints([...hints, h]); } catch (e) { toastError(e); }
  }

  const due = data.assignment && dueLabel(data.assignment.dueAt);
  const solvedNow = data.solved || submission?.verdict === 'accepted';
  return html`
    <div class="crumbs">
      ${steps?.parent ? html`<a href=${steps.parent[1]}>${steps.parent[0]}</a><span class="sep">/</span><a href=${steps.href}>${steps.title}</a>`
    : html`<a href=${data.assignment ? `#/assignment/${data.assignment.id}` : '#/tasks'}>${data.assignment ? data.assignment.title : 'Практика'}</a>`}
      ${data.assignment && html`<span class="due ${due.soon ? 'soon' : ''}" style="margin-left:auto;display:inline-flex;align-items:center;gap:4px"><${Icon} name="clock" size=${13} />${due.text}</span>`}
    </div>
    <h1 class="lesson-title">${stepNo && html`<span class="step-no">${stepNo}</span>`}${task.title}</h1>
    ${steps && steps.tasks.length > 1 ? html`<${StepBar} steps=${steps} current=${task.id} />` : html`<div style="height:16px"></div>`}

    <div class="card step-card">
      <div class="step-meta">
        ${solvedNow && html`<span class="badge b-ok"><${Icon} name="check" size=${13} stroke=${2.5} />Решено</span>`}
        <${Difficulty} value=${task.difficulty} /><span class="badge b-brand">+${task.xp} XP</span>
        ${task.topic && html`<span class="badge">${task.topic}</span>`}
        ${idx >= 0 && html`<span class="right small muted">Шаг ${idx + 1} из ${steps.tasks.length}</span>`}
      </div>
      <${Md} text=${task.statement} class="statement md" />

      ${task.examples.length > 0 && html`<div class="samples">${task.examples.map((ex, i) => html`
        <div><div class="lbl">Пример ввода ${task.examples.length > 1 ? i + 1 : ''}</div><pre>${ex.input || '(пусто)'}</pre></div>
        <div><div class="lbl">Пример вывода ${task.examples.length > 1 ? i + 1 : ''}</div><pre>${ex.output}</pre></div>`)}</div>`}

      ${task.hintsCount > 0 && html`<div class="stack" style="margin-top:18px">
        ${hints.map((h) => html`<div class="hint row" style="gap:8px;align-items:flex-start"><${Icon} name="lightbulb" size=${16} class="i-warn" style="flex:none;margin-top:3px" /><div style="flex:1;min-width:0"><${Md} text=${h.text} /></div></div>`)}
        ${hints.length < task.hintsCount && html`<button class="btn btn-sm" style="align-self:flex-start" onClick=${takeHint}><${Icon} name="lightbulb" size=${15} />Подсказка (${hints.length + 1}/${task.hintsCount})</button>`}
      </div>`}

      <div class="hr" style="margin:24px 0 18px"></div>
      <div class="task-note">
        <b style="color:var(--text)">Напишите программу.</b>
        <span>Ввод — stdin, вывод — stdout · тестов: ${task.testsCount} · лимит: ${task.timeLimitMs / 1000} с</span>
      </div>
      <div class="editor-wrap">
        <div class="editor-bar">
          <select class="select" value=${language} onChange=${(e) => switchLanguage(e.target.value)} title="Язык программирования">
            ${data.languages.filter((l) => task.languages.includes(l.id)).map((l) => html`<option value=${l.id}>${l.name}</option>`)}
          </select>
          <span class="right"></span>
          <button class="btn btn-sm btn-ghost" onClick=${resetCode} title="Вернуть шаблон"><${Icon} name="rotate-ccw" size=${15} />Сбросить</button>
        </div>
        <${CodeEditor} value=${code} language=${language} onChange=${onCode} onSubmit=${submit} />
      </div>

      <div class="submit-row">
        <button class="btn btn-primary" onClick=${submit} disabled=${!!busy}>${busy === 'submit' ? html`<${Icon} name="loader" class="spin" />Проверяем…` : 'Отправить'}</button>
        <button class="btn" onClick=${run} disabled=${!!busy}>${busy === 'run' ? html`<${Icon} name="loader" class="spin" />Выполняется…` : html`<${Icon} name="play" size=${15} />Запустить код`}</button>
        <span class="right small muted">Ctrl+Enter — отправить</span>
      </div>

      ${panel === 'run' && html`<div class="run-panel">
        <div class="rp-head"><span class="small bold soft">Входные данные</span>
          ${task.examples.map((ex, i) => html`<button class="btn btn-sm btn-ghost" onClick=${() => setInput(ex.input)}>Пример ${i + 1}</button>`)}
          <button class="btn btn-sm btn-ghost right" onClick=${() => setPanel(null)} title="Скрыть" aria-label="Скрыть"><${Icon} name="x" size=${16} /></button></div>
        <textarea class="textarea mono" rows="2" value=${input} onInput=${(e) => setInput(e.target.value)} placeholder="Данные для input()" />
        ${busy === 'run' ? html`<div class="console"><span class="meta">Выполняется…</span></div>` : runResult && html`<div class="console">${runResult.stdout || html`<span class="meta">(программа ничего не вывела)</span>`}${runResult.stderr && html`<div class="err">${runResult.stderr}</div>`}
<span class="meta">— ${runResult.status === 'time_limit' ? 'превышено время' : runResult.status === 'ok' ? 'завершено' : 'ошибка'} · ${runResult.ms} мс</span></div>`}
      </div>`}

      ${panel === 'submit' && (busy === 'submit'
    ? html`<div class="feedback wait"><div class="fb-head"><span class="soft row" style="gap:8px"><${Icon} name="loader" class="spin" />Проверяем решение на тестах…</span></div></div>`
    : submission && html`<${SubmissionResult} s=${submission} openTest=${openTest} setOpenTest=${setOpenTest} />`)}

      <div class="step-footer result-anchor">
        <span class="small muted">Черновик сохраняется автоматически${user.role === 'student' ? ' · учитель может видеть ваш код, чтобы помочь' : ''}</span>
        ${nextStep && html`<a class="btn ${solvedNow ? 'btn-primary' : ''} right" href=${nextStep.href}>Следующий шаг<${Icon} name="arrow-right" size=${16} /></a>`}
        ${!nextStep && solvedNow && steps && html`<a class="btn right" href=${steps.href}>К списку задач</a>`}
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <${Tabs} value=${tab} onChange=${setTab} tabs=${[['history', `Мои попытки (${data.submissions.length})`], ['solutions', data.solutionsAvailable ? 'Решения класса' : html`Решения класса<${Icon} name="lock" size=${13} style="margin-left:6px;vertical-align:-2px" />`]]} />
      ${tab === 'solutions' && html`<${Solutions} taskId=${task.id} available=${data.solutionsAvailable} />`}
      ${tab === 'history' && html`<${History} submissions=${data.submissions} onLoad=${(c, l) => { setLanguage(l); onCode(c); document.querySelector('.editor-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} />`}
    </div>`;
}

function SubmissionResult({ s, openTest, setOpenTest }) {
  const ok = s.verdict === 'accepted';
  const detail = s.results.find((t) => t.n === openTest);
  const praise = PRAISE[s.id % PRAISE.length] || PRAISE[0];
  return html`<div class="feedback ${ok ? 'ok' : 'bad'}">
    <div class="fb-head">
      <span class="fb-ico"><${Icon} name=${ok ? 'check' : 'x'} size=${16} stroke=${3} /></span>
      <div style="flex:1;min-width:0"><div class="fb-title">${ok ? praise : `${s.verdictLabel}`}</div>
        <div class="small soft">Пройдено тестов: ${s.passed} из ${s.total} · ${s.maxMs} мс${s.late ? ' · сдано после срока' : ''}</div></div>
      <span class="bold" style="font-size:18px">${s.score}%</span>
    </div>
    <div class="fb-body">
      <div class="tests">${s.results.map((t) => html`<span class=${t.verdict === 'ok' ? 't-ok' : t.verdict === 'skipped' ? 't-skip' : 't-bad'}
        style=${{ cursor: t.hidden ? 'default' : 'pointer', outline: openTest === t.n ? '2px solid var(--text)' : '', gridAutoFlow: 'column', gap: '3px' }}
        title=${t.hidden ? 'Скрытый тест' : 'Показать детали'} onClick=${() => !t.hidden && setOpenTest(openTest === t.n ? null : t.n)}>${t.hidden && html`<${Icon} name="lock" size=${11} />`}${t.n}</span>`)}</div>
      ${!ok && !detail && html`<div class="small soft" style="margin-top:10px">Нажмите на номер открытого теста, чтобы сравнить ваш вывод с ожидаемым. Исправьте код и отправьте снова.</div>`}
      ${detail && html`<div class="test-detail"><div class="grid g3">
        <div><div class="tiny bold muted">ВВОД</div><pre class="code-view" style="max-height:140px">${detail.input || '(пусто)'}</pre></div>
        <div><div class="tiny bold muted">ОЖИДАЛОСЬ</div><pre class="code-view" style="max-height:140px;background:var(--ok-bg)">${detail.expected}</pre></div>
        <div><div class="tiny bold muted">ВАШ ВЫВОД</div><pre class="code-view" style="max-height:140px;background:${detail.verdict === 'ok' ? 'var(--ok-bg)' : 'var(--bad-bg)'}">${detail.output || '(пусто)'}</pre></div>
      </div>${detail.stderr && html`<div class="console err">${detail.stderr}</div>`}</div>`}
      ${!detail && s.results.find((t) => t.stderr) && html`<div class="console err" style="margin-top:10px;border-radius:6px">${s.results.find((t) => t.stderr).stderr}</div>`}
    </div>
  </div>`;
}

function celebrate(g, next) {
  openDialog((close) => html`<${Modal} title="" onClose=${() => close()} footer=${html`<a class="btn" href="#/feed" onClick=${() => close()}><${Icon} name="message" size=${15} />В ленту</a>
    ${next ? html`<a class="btn btn-primary" href=${next.href} onClick=${() => close()}>Следующий шаг<${Icon} name="arrow-right" size=${16} /></a>` : html`<button class="btn btn-primary" onClick=${() => close()}>Продолжить</button>`}`}>
    <div class="celebrate">
      <div class="boom"><${Icon} name=${g.levelAfter > g.levelBefore ? 'trending-up' : 'check-circle'} size=${44} stroke=${1.8} /></div>
      <h2 style="margin:6px 0">${g.xpGained ? 'Задача решена!' : 'Решено снова — стрик засчитан'}</h2>
      ${g.xpGained > 0 && html`<div class="xp-gain">+${g.xpGained} XP</div>`}
      ${g.levelAfter > g.levelBefore && html`<div class="alert info" style="margin:10px 0">Новый уровень: <b>${g.levelAfter}</b>!</div>`}
      <div class="row" style="justify-content:center;margin-top:12px;gap:18px">
        <span class="stat-pill fire"><${Icon} name="flame" size=${15} />${days(g.streak.current)}</span>
        <span class="stat-pill xp"><${Icon} name="star" size=${15} />${g.level.xp} XP</span>
      </div>
      ${g.usedFreezes > 0 && html`<p class="small soft row" style="margin-top:10px;gap:6px;justify-content:center"><${Icon} name="snowflake" size=${14} style="flex:none;color:var(--info-ink)" />Заморозка спасла ваш стрик (${g.usedFreezes} д.)</p>`}
      ${g.earnedFreeze && html`<p class="small soft row" style="margin-top:10px;gap:6px;justify-content:center"><${Icon} name="snowflake" size=${14} style="flex:none;color:var(--info-ink)" />+1 заморозка за неделю без пропусков!</p>`}
      ${g.newAchievements.length > 0 && html`<div class="stack" style="margin-top:16px">${g.newAchievements.map((a) => html`<div class="feed-card ach"><span class="icon-tile"><${Icon} name=${achIcon(a.code)} size=${20} /></span><div style="text-align:left"><b>Новое достижение: ${a.title}</b><div class="small soft">${a.desc}</div></div></div>`)}</div>`}
    </div>
  <//>`);
}

function Solutions({ taskId, available }) {
  const state = useAsync(() => (available ? api(`/learn/tasks/${taskId}/solutions`) : Promise.resolve(null)), [taskId, available]);
  const [open, setOpen] = useState(null);
  if (!available) return html`<${Empty} icon="lock" title="Решения одноклассников закрыты">Решите задачу сами — и сможете сравнить свой код с чужим. Так учатся читать код и находить приёмы короче.<//>`;
  return html`<${Loader} state=${state}>${(d) => (!d.solutions.length ? html`<${Empty} icon="sprout" title="Пока никто не решил" />` : html`<div class="stack">
    ${d.solutions.map((s) => html`<div class="card flat" style="padding:12px">
      <div class="row" style="cursor:pointer" onClick=${() => setOpen(open === s.id ? null : s.id)}>
        <${Avatar} name=${s.user.fullName} color=${s.user.color} size=${28} /><b class="ellipsis">${s.user.fullName}${s.mine ? ' (вы)' : ''}</b>
        <span class="right small muted">${s.lines} стр. · ${s.maxMs} мс · ${s.language === 'python' ? 'Python' : 'JS'}</span><${Icon} name=${open === s.id ? 'chevron-down' : 'chevron-right'} size=${16} class="i-muted" style="flex:none" />
      </div>
      ${open === s.id && html`<div style="margin-top:10px"><${CodeView} code=${s.code} /></div>`}
    </div>`)}</div>`)}<//>`;
}

function History({ submissions, onLoad }) {
  if (!submissions.length) return html`<${Empty} icon="inbox" title="Попыток ещё не было">Напишите решение и нажмите «Отправить».<//>`;
  async function open(id) {
    try {
      const { submission: s } = await api(`/learn/submissions/${id}`);
      openDialog((close) => html`<${Modal} wide title=${`Попытка от ${fmtDateTime(s.createdAt)}`} onClose=${() => close()}
        footer=${html`<button class="btn" onClick=${() => close()}>Закрыть</button><button class="btn btn-primary" onClick=${() => { onLoad(s.code, s.language); close(); toast('Код загружен в редактор', { icon: 'download' }); }}>Загрузить в редактор</button>`}>
        <div class="row" style="margin-bottom:10px"><${Verdict} value=${s.verdict} /><span class="small soft">${s.passed}/${s.total} тестов · ${s.score}%</span></div>
        ${s.teacherComment && html`<div class="alert info row" style="margin-bottom:10px;gap:8px;align-items:flex-start"><${Icon} name="message" size=${16} style="flex:none;margin-top:2px" /><div>Учитель: ${s.teacherComment}${s.teacherScore != null ? ` · оценка ${s.teacherScore}%` : ''}</div></div>`}
        <${CodeView} code=${s.code} />
      <//>`);
    } catch (e) { toastError(e); }
  }
  return html`<div class="stack" style="gap:6px">${submissions.map((s) => html`<div class="row" style="padding:8px;border:1px solid var(--border);border-radius:10px;cursor:pointer" onClick=${() => open(s.id)}>
    <${Verdict} value=${s.verdict} /><span class="small soft">${s.passed}/${s.total}</span>
    ${s.xp > 0 && html`<span class="badge b-brand">+${s.xp} XP</span>`}
    ${s.teacherComment && html`<span class="badge b-violet" title=${s.teacherComment}><${Icon} name="message" size=${12} />отзыв</span>`}
    ${s.late && html`<span class="badge b-warn">опоздание</span>`}
    <span class="right small muted">${timeAgo(s.createdAt)}</span></div>`)}</div>`;
}
