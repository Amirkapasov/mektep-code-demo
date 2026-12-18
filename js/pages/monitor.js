import { api, liveSend, store, useLive, useStore } from '../api.js';
import {
  Avatar, CodeView, Empty, Icon, Loader, MODE, Modal, confirmDialog, fmtTime, go, html, openDialog, policyIcon, promptDialog, shortName, timeAgo,
  toast, toastError, useAsync, useEffect, useRef, useState,
} from '../ui.js';

const DURATIONS = [[45, '45 мин'], [90, '90 мин'], [0, 'До отмены']];

export function Monitor({ roomId }) {
  const overview = useAsync(() => api('/net/overview'));
  return html`<div class="page" style="max-width:1600px"><${Loader} state=${overview}>${(o) => {
    if (!o.rooms.length && !o.unassigned) {
      return html`<div class="page-head"><div><h1>Монитор класса</h1></div></div>
        <div class="card"><${Empty} icon="monitor" title="Компьютеры ещё не подключены">Установите программу-агент на компьютеры учеников — инструкция и ключ школы в разделе <a href="#/t/computers">«Компьютеры»</a>.<//></div>`;
    }
    const selected = roomId || String((o.rooms.find((r) => r.online > 0) || o.rooms[0])?.id || 'none');
    return html`<${Room} key=${selected} roomId=${selected} overview=${o} />`;
  }}<//></div>`;
}

function Room({ roomId, overview }) {
  const state = useAsync(() => api(`/net/rooms/${roomId}`), [roomId]);
  const [devices, setDevices] = useState([]);
  const [shots, setShots] = useState({});
  const [blocked, setBlocked] = useState([]);
  const [focus, setFocus] = useState(null);
  const [duration, setDuration] = useState(45);
  const [, tick] = useState(0);
  const hands = useStore((s) => s.hands);
  const numericRoom = roomId === 'none' ? null : Number(roomId);

  useEffect(() => { if (state.data) setDevices(state.data.devices); }, [state.data]);
  useEffect(() => {
    if (numericRoom == null) return;
    api(`/net/blocked?roomId=${numericRoom}&hours=1`)
      .then((b) => setBlocked((cur) => (cur.length ? cur : b.recent.slice(0, 30).map((r) => ({ ...r, deviceLabel: r.device })))))
      .catch(() => {});
  }, [roomId]);
  useEffect(() => {
    const watch = () => liveSend({ type: 'watch_room', roomId: numericRoom ?? 'all' });
    watch();
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => { liveSend({ type: 'watch_room', roomId: null }); clearInterval(t); };
  }, [roomId]);
  useLive('reconnected', () => liveSend({ type: 'watch_room', roomId: numericRoom ?? 'all' }), [roomId]);
  useLive('device', (m) => {
    if (numericRoom != null ? m.device.roomId !== numericRoom : m.device.roomId != null) {
      setDevices((list) => list.filter((d) => d.id !== m.device.id));
      return;
    }
    setDevices((list) => (list.some((d) => d.id === m.device.id) ? list.map((d) => (d.id === m.device.id ? m.device : d)) : [...list, m.device]));
  }, [roomId]);
  useLive('shot', (m) => setShots((s) => ({ ...s, [m.deviceId]: m })), []);
  useLive('blocked', (m) => {
    if (numericRoom != null && m.roomId !== numericRoom) return;
    setBlocked((b) => [m, ...b].slice(0, 30));
  }, [roomId]);
  useLive('room_policy_expired', () => state.reload(true), [roomId]);

  if (state.error) return html`<div class="alert bad">${state.error.message}</div>`;
  if (!state.data) return html`<div class="spinner"></div>`;
  const { room, policies } = state.data;
  const online = devices.filter((d) => d.online).length;
  const roomHands = hands.filter((h) => numericRoom == null || h.roomId === numericRoom || !h.roomId);
  const ids = devices.map((d) => d.id);

  async function apply(policyId) {
    try { await api(`/net/rooms/${room.id}/apply`, { body: { policyId, minutes: duration } }); state.reload(true); toast('Режим интернета включён', { icon: 'globe' }); } catch (e) { toastError(e); }
  }
  async function resetPolicy() {
    try { await api(`/net/rooms/${room.id}/reset`, { body: {} }); state.reload(true); } catch (e) { toastError(e); }
  }

  return html`
    <div class="page-head">
      <div><h1>Монитор класса</h1><p>${online} из ${devices.length} компьютеров онлайн · экраны обновляются, пока открыта эта страница</p></div>
      <div class="row wrap">
        ${overview.rooms.map((r) => html`<button class="chip ${String(r.id) === String(roomId) ? 'on' : ''}" onClick=${() => go(`/t/monitor/${r.id}`)}>${r.name} <span class="tiny" style="opacity:.7">${r.online}/${r.devices}</span></button>`)}
        ${overview.unassigned > 0 && html`<button class="chip ${roomId === 'none' ? 'on' : ''}" onClick=${() => go('/t/monitor/none')}>Без кабинета · ${overview.unassigned}</button>`}
      </div>
    </div>

    ${room && html`<div class="card" style="margin-bottom:14px;padding:14px 16px">
      <div class="row wrap" style="gap:12px">
        <div class="policy-chip"><${Icon} name=${policyIcon(room.policy)} size=${20} class="i-brand" /><div><div class="tiny muted">Интернет сейчас</div><b>${room.policy.name}</b>
          ${room.policy.until && html`<span class="small soft"> · до ${fmtTime(room.policy.until)} (${Math.max(0, Math.round((Date.parse(room.policy.until) - Date.now()) / 60000))} мин)</span>`}</div></div>
        ${room.policy.until && html`<button class="btn btn-sm" onClick=${resetPolicy}><${Icon} name="rotate-ccw" size=${15} />Вернуть обычный</button>`}
        <span class="right small soft">Включить на</span>
        <select class="select" style="width:auto;height:32px" value=${duration} onChange=${(e) => setDuration(Number(e.target.value))}>${DURATIONS.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select>
        ${policies.map((p) => html`<button class="btn btn-sm ${room.policy.id === p.id ? 'btn-dark' : ''}" title=${`${p.description || ''} (${MODE[p.mode][0]})`} onClick=${() => apply(p.id)}><${Icon} name=${policyIcon(p)} size=${15} />${p.name}</button>`)}
      </div>
    </div>`}

    <div class="mon-bar">
      <button class="btn btn-dark" onClick=${() => lockDevices(ids, room?.id)} disabled=${!ids.length}><${Icon} name="eye" />Внимание на доску</button>
      <button class="btn" onClick=${() => command({ action: 'unlock', deviceIds: ids })} disabled=${!ids.length}><${Icon} name="unlock" />Разблокировать всех</button>
      <button class="btn" onClick=${() => messageDevices(ids)} disabled=${!ids.length}><${Icon} name="mail" />Сообщение всем</button>
      <button class="btn" onClick=${() => openUrl(ids)} disabled=${!ids.length}><${Icon} name="link" />Открыть ссылку у всех</button>
    </div>

    ${roomHands.length > 0 && html`<div class="hands-panel"><div class="row wrap">
      <b class="row" style="gap:6px"><${Icon} name="hand" style=${{ color: '#f59f00' }} />Просят помощи:</b>
      ${roomHands.map((h) => html`<span class="badge" style="background:var(--surface);height:30px;padding:0 6px 0 10px">${shortName(h.fullName)} <span class="muted">· ${timeAgo(h.at)}</span>
        ${h.deviceId && html`<button class="btn btn-sm btn-ghost" onClick=${() => setFocus(h.deviceId)}>Открыть</button>`}
        <button class="btn btn-sm btn-ghost" title="Отметить, что помогли" onClick=${() => liveSend({ type: 'hand_clear', userId: h.userId })}><${Icon} name="check" size=${15} /></button></span>`)}
    </div></div>`}

    <div class="mon-layout">
      ${devices.length ? html`<div class="devices">${[...devices].sort(sortDevices).map((d) => html`<${DeviceCard} key=${d.id} d=${d} shot=${shots[d.id]} onOpen=${() => setFocus(d.id)} />`)}</div>`
    : html`<div class="card"><${Empty} icon="monitor" title="В этом кабинете нет компьютеров">Подключите агент с параметром <code>--room "${room?.name}"</code> или перенесите компьютер в разделе «Компьютеры».<//></div>`}
      <div class="card mon-side">
        <div class="card-head"><h3>Попытки открыть закрытое</h3></div>
        ${blocked.length ? html`<div class="stack" style="gap:8px;max-height:60vh;overflow:auto">${blocked.map((b) => html`<div class="small" style="border-bottom:1px solid var(--border);padding-bottom:6px">
          <div class="row"><b class="ellipsis">${b.domain}</b><span class="right tiny muted">${fmtTime(b.at)}</span></div>
          <div class="row"><span class="soft ellipsis">${b.userName ? shortName(b.userName) : b.deviceLabel}</span>
            ${room && html`<button class="btn btn-sm btn-ghost right" onClick=${() => allowDomain(room.policy, b.domain)}>Разрешить</button>`}</div></div>`)}</div>`
    : html`<div class="small muted">Пока никто не пытался. Полный журнал — в разделе <a href="#/t/internet">«Интернет»</a>.</div>`}
      </div>
    </div>

    ${focus && html`<${DeviceDrawer} device=${devices.find((d) => d.id === focus)} shot=${shots[focus]} policies=${policies} onClose=${() => setFocus(null)} />`}`;
}

function sortDevices(a, b) {
  return (b.hand - a.hand) || (b.online - a.online) || (a.label || '').localeCompare(b.label || '', 'ru', { numeric: true });
}

function DeviceCard({ d, shot, onOpen }) {
  const idle = d.status?.idleSec > 120;
  return html`<div class="device ${d.online ? '' : 'offline'} ${d.hand ? 'hand' : ''}" onClick=${onOpen}>
    <div class="screen">
      ${shot && d.online ? html`<img src=${`data:${shot.mime};base64,${shot.data}`} alt="Экран" />` : html`<span>${d.online ? 'ждём экран…' : `не в сети${d.lastSeenAt ? ` · ${timeAgo(d.lastSeenAt)}` : ''}`}</span>`}
      ${d.locked && html`<div class="lockmask"><${Icon} name="lock" size=${28} /></div>`}
      <div class="corner">${d.hand && html`<span class="hand-flag"><${Icon} name="hand" size=${18} style=${{ color: '#f59f00' }} /></span>`}${d.policy.source === 'device' && html`<span class="badge b-warn" title="Индивидуальный режим"><${Icon} name=${policyIcon(d.policy)} size=${13} /></span>`}</div>
    </div>
    <div class="info">
      <div class="who"><span class="dot ${!d.online ? 'off' : idle ? 'idle' : 'on'}" title=${!d.online ? 'Не в сети' : idle ? `Бездействует ${Math.round(d.status.idleSec / 60)} мин` : 'Онлайн'}></span>
        ${d.user ? html`<${Avatar} name=${d.user.fullName} color=${d.user.color} size=${22} /><b class="ellipsis">${shortName(d.user.fullName)}</b>` : html`<span class="muted ellipsis">никто не вошёл</span>`}
        <span class="right tiny muted nowrap">${d.label}</span></div>
      <div class="win ellipsis" title=${d.status?.windowTitle || ''}>${d.online && d.status ? html`<${Icon} name="window" size=${13} class="i-muted" style=${{ flex: 'none' }} /><span class="ellipsis">${d.status.windowTitle || d.status.activeApp || '—'}</span>` : html`<span class="muted">—</span>`}</div>
      ${d.visits.length > 0 && html`<div class="tiny muted ellipsis" style="margin-top:4px"><${Icon} name="globe" size=${12} style=${{ verticalAlign: '-2px', marginRight: '4px' }} />${d.visits.slice(0, 3).map((v) => v.domain).join(', ')}</div>`}
    </div>
  </div>`;
}

function DeviceDrawer({ device: d, shot, policies, onClose }) {
  const [full, setFull] = useState(null);
  const [draft, setDraft] = useState(null);
  const userId = d?.user?.id;
  useEffect(() => {
    if (!d) return undefined;
    liveSend({ type: 'focus_device', deviceId: d.id });
    return () => liveSend({ type: 'focus_device', deviceId: null });
  }, [d?.id]);
  useEffect(() => {
    if (!userId) return undefined;
    liveSend({ type: 'watch_user', userId });
    return () => liveSend({ type: 'watch_user', userId: null });
  }, [userId]);
  useLive('shot_full', (m) => m.deviceId === d?.id && setFull(m), [d?.id]);
  useLive('draft', (m) => m.userId === userId && setDraft(m), [userId]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  if (!d) return null;
  const img = full || shot;

  async function setOverride(policyId) {
    try { await api.put(`/net/devices/${d.id}`, { policyId: policyId ? Number(policyId) : null }); toast('Режим компьютера изменён', { icon: 'globe' }); } catch (e) { toastError(e); }
  }

  return html`<div class="modal-backdrop" style="background:rgba(11,19,36,.25)" onMouseDown=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="drawer">
      <div class="drawer-head">
        <span class="dot ${d.online ? 'on' : 'off'}"></span>
        ${d.user ? html`<${Avatar} name=${d.user.fullName} color=${d.user.color} size=${36} /><div><b>${d.user.fullName}</b><div class="tiny muted">${d.label} · ${d.os || d.platform}</div></div>`
    : html`<div><b>${d.label}</b><div class="tiny muted">${d.os || d.platform} · никто не вошёл</div></div>`}
        ${d.hand && html`<span class="hand-flag"><${Icon} name="hand" size=${18} style=${{ color: '#f59f00' }} /></span>`}
        <button class="btn btn-ghost btn-icon right" onClick=${onClose}><${Icon} name="x" size=${18} /></button>
      </div>
      <div class="drawer-body stack" style="gap:14px">
        ${img && d.online ? html`<img class="big-screen" src=${`data:${img.mime};base64,${img.data}`} alt="Экран ученика" />`
    : html`<div class="big-screen" style="display:grid;place-items:center;color:#4b5875">${d.online ? 'Ждём экран…' : 'Компьютер не в сети'}</div>`}
        <div class="row wrap">
          <button class="btn btn-sm" disabled=${!d.online} onClick=${() => liveSend({ type: 'request_shot', deviceId: d.id })}><${Icon} name="camera" size=${15} />Снимок в полном размере</button>
          ${d.locked ? html`<button class="btn btn-sm" onClick=${() => command({ action: 'unlock', deviceIds: [d.id] })}><${Icon} name="unlock" size=${15} />Разблокировать</button>`
    : html`<button class="btn btn-sm btn-dark" onClick=${() => lockDevices([d.id])}><${Icon} name="lock" size=${15} />Заблокировать</button>`}
          <button class="btn btn-sm" onClick=${() => messageDevices([d.id])}><${Icon} name="mail" size=${15} />Сообщение</button>
          <button class="btn btn-sm" onClick=${() => openUrl([d.id])}><${Icon} name="link" size=${15} />Открыть ссылку</button>
          ${d.user && html`<a class="btn btn-sm" href=${`#/profile/${d.user.id}`}><${Icon} name="user" size=${15} />Профиль</a>`}
          ${d.hand && html`<button class="btn btn-sm" onClick=${() => liveSend({ type: 'hand_clear', userId: d.user.id })}><${Icon} name="check" size=${15} />Помог</button>`}
        </div>
        <div class="grid g2">
          <div class="card flat" style="padding:12px"><div class="tiny muted">Активное окно</div><div class="bold" style="word-break:break-word">${d.status?.windowTitle || '—'}</div><div class="small soft">${d.status?.activeApp || ''}</div>
            ${d.status && html`<div class="tiny muted" style="margin-top:6px">Бездействие: ${Math.round(d.status.idleSec)} с · ЦП ${Math.round(d.status.cpu)}% · ОЗУ ${Math.round((d.status.mem || 0) * 100)}%</div>`}</div>
          <div class="card flat" style="padding:12px"><div class="tiny muted">Сайты за 10 минут</div>
            ${d.visits.length ? d.visits.map((v) => html`<div class="row small"><span class="ellipsis">${v.domain}</span><span class="right muted">${v.count}</span></div>`) : html`<div class="small muted">—</div>`}</div>
        </div>
        <div class="row"><span class="small bold soft">Интернет для этого компьютера:</span>
          <select class="select" style="width:auto;height:32px" value=${d.policyOverrideId || ''} onChange=${(e) => setOverride(e.target.value)}>
            <option value="">Как в кабинете (${d.policy.source === 'device' ? 'по умолчанию' : d.policy.name})</option>
            ${policies.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select></div>
        ${d.user && html`<div><div class="row" style="margin-bottom:8px"><h3>Живой код</h3>${draft && html`<span class="small soft">${draft.taskTitle} · ${timeAgo(draft.at)}</span><a class="right small" href=${`#/task/${draft.taskId}`}>Открыть задачу</a>`}</div>
          ${draft ? html`<${CodeView} code=${draft.code} />` : html`<div class="small muted">Ученик пока не открывал задачи. Код появится здесь, как только он начнёт печатать.</div>`}</div>`}
      </div>
    </div>
  </div>`;
}

// ── Команды ────────────────────────────────────────────────────────────────
async function command(body) {
  try {
    const r = await api('/net/command', { body });
    if (r.offline.length) toast(`Выполнено: ${r.sent.length}, не в сети: ${r.offline.length}`, { icon: 'info' });
    else toast('Готово', { icon: 'check', timeout: 1500 });
  } catch (e) { toastError(e); }
}

async function lockDevices(deviceIds) {
  const text = await promptDialog('Внимание на доску', { label: 'Сообщение на экранах (необязательно)', value: 'Посмотрите на доску', ok: 'Заблокировать экраны' });
  if (text === null) return;
  command({ action: 'lock', deviceIds, title: 'Внимание на доску', text });
}

async function messageDevices(deviceIds) {
  const text = await promptDialog('Сообщение', { label: 'Текст сообщения', multiline: true, placeholder: 'Например: проверьте отступы в цикле' });
  if (text) command({ action: 'message', deviceIds, text });
}

async function openUrl(deviceIds) {
  const url = await promptDialog('Открыть ссылку', { label: 'Адрес (http/https)', placeholder: `${location.origin}/#/tasks`, value: `${location.origin}/#/tasks` });
  if (url) command({ action: 'open_url', deviceIds, url });
}

export async function allowDomain(policy, domain) {
  if (!policy?.id) return toast('Сейчас интернет без ограничений', { icon: 'info' });
  if (policy.mode === 'offline') return toast('В режиме «только платформа» сайты не разрешаются', { text: 'Переключите кабинет на режим с белым списком', icon: 'info' });
  const list = policy.mode === 'whitelist' ? 'allow' : 'block';
  const text = list === 'allow' ? `Добавить ${domain} в белый список режима «${policy.name}»?` : `Убрать ${domain} из чёрного списка режима «${policy.name}»?`;
  if (!(await confirmDialog('Разрешить сайт', text, { ok: 'Разрешить' }))) return;
  try {
    await api(`/net/policies/${policy.id}/domains`, { body: { domain, list, remove: list === 'block' } });
    toast(`${domain} разрешён`, { icon: 'check' });
  } catch (e) { toastError(e); }
}

export { Modal, openDialog, store };
