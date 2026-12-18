import { api, useStore } from '../api.js';
import {
  Empty, Icon, Loader, MODE, Modal, confirmDialog, copyText, fmtDateTime, html, openDialog, policyIcon, promptDialog, shortName, timeAgo, toast,
  toastError, useAsync, useState,
} from '../ui.js';
import { allowDomain } from './monitor.js';

// ── Интернет: режимы, кабинеты, журнал блокировок ──────────────────────────
export function Internet() {
  const overview = useAsync(() => api('/net/overview'));
  const [roomId, setRoomId] = useState('');
  const [hours, setHours] = useState(24);
  const blocked = useAsync(() => api(`/net/blocked?hours=${hours}${roomId ? `&roomId=${roomId}` : ''}`), [roomId, hours]);

  async function savePolicy(p) {
    const res = await editPolicy(p);
    if (!res) return;
    try {
      if (p?.id) await api.put(`/net/policies/${p.id}`, res); else await api('/net/policies', { body: res });
      toast('Режим сохранён — компьютеры получили изменения', { icon: 'check' });
      overview.reload(true);
    } catch (e) { toastError(e); }
  }
  async function removePolicy(p) {
    if (!(await confirmDialog('Удалить режим?', `«${p.name}» будет удалён. Кабинеты с этим режимом вернутся к «без ограничений».`, { ok: 'Удалить', danger: true }))) return;
    try { await api.del(`/net/policies/${p.id}`); overview.reload(true); } catch (e) { toastError(e); }
  }
  async function setDefault(room, policyId) {
    try { await api.put(`/net/rooms/${room.id}`, { defaultPolicyId: policyId ? Number(policyId) : null }); overview.reload(true); toast('Режим по умолчанию изменён', { icon: 'globe' }); } catch (e) { toastError(e); }
  }

  return html`<div class="page"><${Loader} state=${overview}>${(o) => html`
    <div class="page-head"><div><h1>Интернет</h1><p>Режимы доступа к сайтам. Включаются в «Мониторе класса» на урок или ставятся кабинету по умолчанию.</p></div>
      <button class="btn btn-primary" onClick=${() => savePolicy(null)}><${Icon} name="plus" />Новый режим</button></div>
    <div class="grid g4" style="margin-bottom:18px">${o.policies.map((p) => html`<div class="card">
      <div class="row"><span class="icon-tile"><${Icon} name=${policyIcon(p)} size=${20} /></span><div><h3>${p.name}</h3><span class="badge ${MODE[p.mode][1]}">${MODE[p.mode][0]}</span></div></div>
      <p class="small soft" style="margin:10px 0">${p.description || '—'}</p>
      <div class="small muted">${p.mode === 'whitelist' ? `Разрешено сайтов: ${p.allow.length}` : p.mode === 'open' ? `Запрещено сайтов: ${p.block.length}` : 'Открыта только платформа'}</div>
      <div class="row" style="margin-top:12px"><button class="btn btn-sm" onClick=${() => savePolicy(p)}><${Icon} name="pencil" size=${15} />Изменить</button><button class="btn btn-sm btn-ghost" title="Удалить" onClick=${() => removePolicy(p)}><${Icon} name="trash" size=${15} /></button></div>
    </div>`)}</div>

    <div class="grid cols-main">
      <div class="card">
        <div class="card-head"><h2>Журнал блокировок</h2>
          <div class="row"><select class="select" style="width:auto;height:32px" value=${roomId} onChange=${(e) => setRoomId(e.target.value)}>
            <option value="">Все кабинеты</option>${o.rooms.map((r) => html`<option value=${r.id}>${r.name}</option>`)}</select>
          <select class="select" style="width:auto;height:32px" value=${hours} onChange=${(e) => setHours(Number(e.target.value))}>
            <option value="1">Час</option><option value="24">Сутки</option><option value="168">Неделя</option></select></div></div>
        <${Loader} state=${blocked}>${(b) => (!b.byDomain.length ? html`<${Empty} icon="shield-check" title="Никто не пытался открыть закрытые сайты" />` : html`
          <table class="table"><thead><tr><th>Сайт</th><th>Попыток</th><th>Компьютеров</th><th>Последняя</th><th></th></tr></thead>
          <tbody>${b.byDomain.map((r) => html`<tr><td class="bold">${r.domain}</td><td>${r.n}</td><td>${r.devices}</td><td class="small muted">${timeAgo(r.last)}</td>
            <td style="text-align:right">${o.rooms.length > 0 && html`<button class="btn btn-sm" onClick=${() => pickAndAllow(o, r.domain, roomId)}>Разрешить…</button>`}</td></tr>`)}</tbody></table>
          ${b.byUser.length > 0 && html`<h3 style="margin:18px 0 8px">Кто чаще пытался</h3>
            <div class="stack" style="gap:6px">${b.byUser.map((u) => html`<div class="row small"><b>${shortName(u.full_name)}</b><span class="muted ellipsis">${u.domains.join(', ')}</span><span class="right badge b-bad">${u.n}</span></div>`)}</div>`}`)}<//>
      </div>
      <div class="card">
        <div class="card-head"><h2>Кабинеты</h2></div>
        <div class="stack">${o.rooms.map((r) => html`<div style="border:1px solid var(--border);border-radius:12px;padding:12px">
          <div class="row"><b>${r.name}</b><span class="right small muted">${r.online}/${r.devices} онлайн</span></div>
          <div class="small soft" style="margin:6px 0">Сейчас: <${Icon} name=${policyIcon(r.policy)} size=${14} class="i-brand" /> ${r.policy.name}${r.policy.until ? ` (временно, до ${fmtDateTime(r.policy.until)})` : ''}</div>
          <label class="field"><span>По умолчанию</span><select class="select" value=${r.defaultPolicyId || ''} onChange=${(e) => setDefault(r, e.target.value)}>
            <option value="">Без ограничений</option>${o.policies.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select></label>
          <a class="small" href=${`#/t/monitor/${r.id}`}>Открыть монитор <${Icon} name="arrow-right" size=${13} /></a>
        </div>`)}
        ${!o.rooms.length && html`<div class="small muted">Кабинеты появятся, когда подключатся компьютеры, или создайте их в разделе «Компьютеры».</div>`}</div>
      </div>
    </div>`}<//></div>`;
}

async function pickAndAllow(o, domain, roomId) {
  const room = o.rooms.find((r) => String(r.id) === String(roomId)) || o.rooms[0];
  const policy = o.policies.find((p) => p.id === room.policy.id);
  if (policy) return allowDomain(policy, domain);
  // Если кабинет без режима — предлагаем выбрать, в какой режим добавить.
  const whitelist = o.policies.filter((p) => p.mode === 'whitelist');
  if (!whitelist.length) return toast('Нет режимов с белым списком', { icon: 'info' });
  return allowDomain(whitelist[0], domain);
}

function editPolicy(p) {
  return openDialog((close) => {
    function Body() {
      const [name, setName] = useState(p?.name || '');
      // Иконку больше не выбирают вручную (рисуется по режиму), но API ждёт поле icon — отправляем прежнее значение.
      const icon = p?.icon || '\u{1F310}';
      const [mode, setMode] = useState(p?.mode || 'whitelist');
      const [description, setDescription] = useState(p?.description || '');
      const [allow, setAllow] = useState((p?.allow || []).join('\n'));
      const [block, setBlock] = useState((p?.block || []).join('\n'));
      const lines = (s) => s.split(/[\n,;\s]+/).map((x) => x.trim()).filter(Boolean);
      return html`<${Modal} title=${p ? 'Изменить режим' : 'Новый режим интернета'} onClose=${() => close(null)}
        footer=${html`<button class="btn" onClick=${() => close(null)}>Отмена</button><button class="btn btn-primary" disabled=${!name.trim()} onClick=${() => close({ name, icon, mode, description, allow: lines(allow), block: lines(block) })}>Сохранить</button>`}>
        <div class="stack" style="gap:12px">
          <label class="field"><span>Название</span><input class="input" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="Например: Урок HTML" /></label>
          <label class="field"><span>Описание</span><input class="input" value=${description} onInput=${(e) => setDescription(e.target.value)} /></label>
          <div class="field"><span>Тип</span><div class="stack" style="gap:6px">
            ${[['whitelist', 'Белый список — открыты только перечисленные сайты'], ['open', 'Чёрный список — открыто всё, кроме перечисленных'], ['offline', 'Только платформа — интернета нет']].map(([v, l]) => html`
              <label class="check"><input type="radio" name="mode" checked=${mode === v} onChange=${() => setMode(v)} /> ${l}</label>`)}</div></div>
          ${mode === 'whitelist' && html`<label class="field"><span>Разрешённые сайты</span><textarea class="textarea mono" rows="7" value=${allow} onInput=${(e) => setAllow(e.target.value)} placeholder=${'python.org\ndeveloper.mozilla.org'} />
            <small>По одному на строку. Домен открывает и все поддомены: python.org <${Icon} name="arrow-right" size=${12} /> docs.python.org. Сервер платформы открыт всегда.</small></label>`}
          ${mode === 'open' && html`<label class="field"><span>Запрещённые сайты</span><textarea class="textarea mono" rows="7" value=${block} onInput=${(e) => setBlock(e.target.value)} placeholder=${'tiktok.com\nroblox.com'} /><small>По одному на строку.</small></label>`}
        </div>
      <//>`;
    }
    return html`<${Body} />`;
  });
}

// ── Компьютеры: ключ, установка, кабинеты, устройства, аудит ───────────────
export function Computers() {
  const user = useStore((s) => s.user);
  const admin = user.role === 'admin';
  const overview = useAsync(() => api('/net/overview'));
  const key = useAsync(() => (admin ? api('/net/enroll-key') : Promise.resolve(null)));
  const [roomFilter, setRoomFilter] = useState('all');
  const devices = useAsync(async () => {
    const o = await api('/net/overview');
    const lists = await Promise.all([...o.rooms.map((r) => api(`/net/rooms/${r.id}`)), api('/net/rooms/none')]);
    return lists.flatMap((l) => l.devices);
  });
  const audit = useAsync(() => (admin ? api('/admin/audit') : Promise.resolve(null)));
  const [tab, setTab] = useState('devices');

  async function rotate() {
    if (!(await confirmDialog('Сменить ключ школы?', 'Уже подключённые компьютеры продолжат работать. Новые нужно будет подключать с новым ключом.', { ok: 'Сменить' }))) return;
    try { await api('/net/enroll-key/rotate', { body: {} }); key.reload(true); } catch (e) { toastError(e); }
  }
  async function addRoom() {
    const name = await promptDialog('Новый кабинет', { label: 'Название', placeholder: 'Кабинет 204', ok: 'Создать' });
    if (!name) return;
    try { await api('/net/rooms', { body: { name } }); overview.reload(true); } catch (e) { toastError(e); }
  }
  async function renameRoom(r) {
    const name = await promptDialog('Переименовать кабинет', { label: 'Название', value: r.name, ok: 'Сохранить' });
    if (!name) return;
    try { await api.put(`/net/rooms/${r.id}`, { name }); overview.reload(true); } catch (e) { toastError(e); }
  }
  async function deleteRoom(r) {
    if (!(await confirmDialog('Удалить кабинет?', `Компьютеры из «${r.name}» останутся, но без кабинета.`, { ok: 'Удалить', danger: true }))) return;
    try { await api.del(`/net/rooms/${r.id}`); overview.reload(true); devices.reload(true); } catch (e) { toastError(e); }
  }
  async function updateDevice(d, patch) {
    try { await api.put(`/net/devices/${d.id}`, patch); devices.reload(true); overview.reload(true); } catch (e) { toastError(e); }
  }
  async function renameDevice(d) {
    const label = await promptDialog('Название компьютера', { label: 'Например, номер места', value: d.label, ok: 'Сохранить' });
    if (label) updateDevice(d, { label });
  }
  async function deleteDevice(d) {
    if (!(await confirmDialog('Удалить компьютер?', `${d.label} будет отключён. Агент на нём зарегистрируется заново, если ключ школы прежний.`, { ok: 'Удалить', danger: true }))) return;
    try { await api.del(`/net/devices/${d.id}`); devices.reload(true); } catch (e) { toastError(e); }
  }

  const server = location.origin;
  return html`<div class="page">
    <div class="page-head"><div><h1>Компьютеры</h1><p>Подключение компьютеров учеников, кабинеты и журнал действий</p></div></div>
    ${admin && html`<div class="card" style="margin-bottom:16px">
      <div class="card-head"><h2>Подключение нового компьютера</h2></div>
      <${Loader} state=${key}>${(k) => html`<div class="grid g2">
        <div class="stack">
          <div class="field"><span>Адрес сервера</span><div class="row"><code class="input" style="display:flex;align-items:center">${server}</code><button class="btn btn-sm" title="Скопировать" onClick=${() => copyText(server)}><${Icon} name="copy" size=${15} /></button></div></div>
          <div class="field"><span>Ключ школы</span><div class="row"><code class="input" style="display:flex;align-items:center">${k.key}</code><button class="btn btn-sm" title="Скопировать" onClick=${() => copyText(k.key)}><${Icon} name="copy" size=${15} /></button><button class="btn btn-sm" title="Сменить ключ" onClick=${rotate}><${Icon} name="refresh" size=${15} /></button></div>
            <small>Ключ нужен только при первой регистрации компьютера. Не раздавайте его ученикам.</small></div>
        </div>
        <div><div class="small bold soft" style="margin-bottom:6px">Запуск агента на компьютере ученика (Windows, PowerShell):</div>
          <pre class="code-view" style="white-space:pre-wrap">cd mektep-agent\nnode src/headless.js --server ${server} --key ${k.key} --room "Кабинет 204" --enforce</pre>
          <div class="small soft" style="margin-top:6px">Или установите программу «Mektep Code» (Electron) — при первом запуске она спросит адрес, ключ и кабинет. Подробнее — в <code>agent/README.md</code>.</div></div>
      </div>`}<//>
    </div>`}
    <div class="tabs">
      ${[['devices', 'Компьютеры'], ['rooms', 'Кабинеты'], ...(admin ? [['audit', 'Журнал действий']] : [])].map(([id, l]) => html`<button class=${tab === id ? 'on' : ''} onClick=${() => setTab(id)}>${l}</button>`)}
    </div>
    ${tab === 'devices' && html`<${Loader} state=${devices}>${(list) => {
    const rooms = overview.data?.rooms || [];
    const policies = overview.data?.policies || [];
    const shown = list.filter((d) => roomFilter === 'all' || String(d.roomId ?? 'none') === roomFilter);
    return html`<div class="card" style="padding:6px 0">
        <div class="row" style="padding:8px 12px"><select class="select" style="width:auto;height:32px" value=${roomFilter} onChange=${(e) => setRoomFilter(e.target.value)}>
          <option value="all">Все кабинеты</option>${rooms.map((r) => html`<option value=${String(r.id)}>${r.name}</option>`)}<option value="none">Без кабинета</option></select>
          <span class="small muted">Всего: ${shown.length}</span></div>
        ${shown.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th></th><th>Компьютер</th><th>Кабинет</th><th>Ученик</th><th>Индивидуальный режим</th><th>Система</th><th>Был в сети</th><th></th></tr></thead>
        <tbody>${shown.map((d) => html`<tr>
          <td><span class="dot ${d.online ? 'on' : 'off'}"></span></td>
          <td><b style="cursor:pointer" onClick=${() => renameDevice(d)} title="Переименовать">${d.label} <${Icon} name="pencil" size=${13} class="i-muted" /></b><div class="tiny muted">${d.hostname} · ${d.ip || ''}</div></td>
          <td><select class="select" style="height:32px" value=${d.roomId || ''} onChange=${(e) => updateDevice(d, { roomId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">—</option>${rooms.map((r) => html`<option value=${r.id}>${r.name}</option>`)}</select></td>
          <td>${d.user ? shortName(d.user.fullName) : html`<span class="muted">—</span>`}</td>
          <td><select class="select" style="height:32px" value=${d.policyOverrideId || ''} onChange=${(e) => updateDevice(d, { policyId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Как в кабинете</option>${policies.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select></td>
          <td class="small">${d.os || d.platform}<div class="tiny muted">агент ${d.agentVersion || '?'}</div></td>
          <td class="small muted">${d.online ? 'сейчас' : timeAgo(d.lastSeenAt)}</td>
          <td>${admin && html`<button class="btn btn-sm btn-ghost" onClick=${() => deleteDevice(d)} title="Удалить"><${Icon} name="trash" size=${15} /></button>`}</td></tr>`)}</tbody></table></div>`
    : html`<${Empty} icon="monitor" title="Компьютеров нет">Запустите агент с ключом школы — компьютер появится здесь автоматически.<//>`}
      </div>`;
  }}<//>`}
    ${tab === 'rooms' && html`<${Loader} state=${overview}>${(o) => html`<div class="card">
      <div class="card-head"><h2>Кабинеты</h2><button class="btn btn-sm btn-primary" onClick=${addRoom}><${Icon} name="plus" size=${15} />Кабинет</button></div>
      <table class="table"><thead><tr><th>Название</th><th>Компьютеров</th><th>Режим сейчас</th><th></th></tr></thead>
      <tbody>${o.rooms.map((r) => html`<tr><td class="bold">${r.name}</td><td>${r.online}/${r.devices} онлайн</td><td><${Icon} name=${policyIcon(r.policy)} size=${14} class="i-brand" /> ${r.policy.name}</td>
        <td style="text-align:right"><button class="btn btn-sm" title="Переименовать" onClick=${() => renameRoom(r)}><${Icon} name="pencil" size=${15} /></button>${admin && html` <button class="btn btn-sm btn-ghost" title="Удалить" onClick=${() => deleteRoom(r)}><${Icon} name="trash" size=${15} /></button>`}</td></tr>`)}</tbody></table>
    </div>`}<//>`}
    ${tab === 'audit' && html`<${Loader} state=${audit}>${(a) => html`<div class="card" style="padding:6px 0"><table class="table">
      <thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Подробности</th></tr></thead>
      <tbody>${a.entries.map((e) => html`<tr><td class="small nowrap">${fmtDateTime(e.at)}</td><td>${e.actor}</td><td><code class="small">${e.action}</code></td>
        <td class="small soft" style="max-width:420px;word-break:break-word">${e.target} ${e.details}</td></tr>`)}</tbody></table></div>`}<//>`}
  </div>`;
}
