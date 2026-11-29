// Panel del operador: recibe el estado por WebSocket y llama a la API REST.
const $ = (s) => document.querySelector(s);
let state = null;
let pin = localStorage.getItem('arenaPin') || '';
let playlist = [];
let settingsRendered = false;
let lastHeadsetIds = '';
const playerNames = {};
const PRESETS = [
  { name: 'Peques 15 min', items: [['burbujas', 7], ['pintura', 7]] },
  { name: 'Familia 20 min', items: [['pintura', 8], ['feria', 10]] },
  { name: 'Adultos 25 min', items: [['feria', 6], ['robots', 9], ['duelo', 9]] },
  { name: 'Táctico 25 min', items: [['bastion', 12], ['nova', 12]] },
  { name: 'Todo 30 min', items: [['pintura', 7], ['feria', 6], ['robots', 8], ['duelo', 6]] },
  { name: 'Hora familiar 60 min', items: [['burbujas', 8], ['pintura', 12], ['feria', 12], ['robots', 15], ['pintura', 8]] },
  { name: 'Hora táctica 60 min', items: [['feria', 8], ['bastion', 18], ['nova', 15], ['robots', 14]] },
  { name: 'Terror +18 30 min', adult: true, items: [['bastion', 12], ['infestacion', 16]] },
  { name: 'Hora +18 60 min', adult: true, items: [['nova', 14], ['infestacion', 20], ['bastion', 15], ['infestacion', 6]] },
];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (state ? state.settings.currency + ' ' : '$') + Number(n || 0).toFixed(2);
const mmss = (sec) => {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};
const gameName = (id) => state.games.find((g) => g.id === id)?.name || id;

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    pin = prompt('PIN del operador') || '';
    localStorage.setItem('arenaPin', pin);
    connect();
  }
  if (!res.ok) throw new Error(data.error || 'Error');
  return data;
}

// ---------- WebSocket ----------
let ws;
function connect() {
  if (ws) ws.close();
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws/panel?pin=${encodeURIComponent(pin)}`);
  ws.onopen = () => $('#conn').className = 'dot on';
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'state') {
      state = msg.state;
      render();
    }
  };
  ws.onclose = () => {
    $('#conn').className = 'dot off';
    setTimeout(() => {
      if (ws.readyState === WebSocket.CLOSED) {
        // Si nunca abrió, probablemente el PIN es incorrecto.
        api('GET', '/api/state').then(connect).catch(() => {});
      }
    }, 2000);
  };
}

// ---------- render ----------
function render() {
  const s = state.settings;
  $('#arenaName').textContent = s.arenaName;
  $('#arenaInfo').textContent = `${s.arenaWidthM} × ${s.arenaLengthM} m · máx. ${state.capacity} jugadores · ${money(s.pricePerMinute)}/min por jugador`;
  $('#kpiRevenue').textContent = money(state.today.revenue);
  $('#kpiPending').textContent = money(state.today.pending);
  $('#kpiSessions').textContent = state.today.sessions;

  renderHeadsets();
  renderLinks();
  renderLeaderboard();
  renderActive();
  renderSessions();
  renderGames();
  if (!settingsRendered) renderSettings();
  if (!playlist.length && state.games.length) {
    playlist.push({ gameId: state.games[0].id, minutes: 10 });
    renderPlaylist();
  }
  renderQuote();
}

function renderHeadsets() {
  const active = state.sessions.find((x) => x.id === state.activeSessionId);
  $('#headsets').innerHTML = state.headsets.length
    ? state.headsets
        .map((h) => {
          const busy = active && active.headsetIds.includes(h.id);
          return `<div class="headset ${h.connected ? '' : 'offline'} ${busy ? 'busy' : ''}">
            <b>${esc(h.name)}</b><small>${esc(h.id)}</small>
            <small>${h.connected ? (busy ? 'En juego' : 'Libre') : 'Desconectado'}${h.battery != null ? ` · 🔋${h.battery}%` : ''}</small>
            <button class="ghost tiny" data-identify="${esc(h.id)}">Identificar</button>
          </div>`;
        })
        .join('')
    : '<p class="muted">Ningún visor conectado todavía.</p>';

  const ids = state.headsets.map((h) => h.id + h.connected).join(',');
  if (ids !== lastHeadsetIds) {
    lastHeadsetIds = ids;
    const checked = new Set([...document.querySelectorAll('#headsetPick input:checked')].map((i) => i.value));
    $('#headsetPick').innerHTML =
      state.headsets
        .map(
          (h) => `<label class="chip ${h.connected ? '' : 'offline'}"><input type="checkbox" value="${esc(h.id)}" ${checked.has(h.id) ? 'checked' : ''}/> ${esc(h.name)}</label>`
        )
        .join('') || '<span class="muted small">Conecta visores para asignarlos.</span>';
  }
}

function renderLinks() {
  const n = state.net;
  if (!n) return;
  const key = JSON.stringify(n);
  if (renderLinks.last === key) return;
  renderLinks.last = key;
  const ip = n.ips[0] || location.hostname;
  $('#links').innerHTML = `En cada Quest abre <code>https://${esc(ip)}:${n.httpsPort}/play</code> ·
    <a href="/tv?auto=1" target="_blank">Abrir pantalla de TV</a> ·
    <a href="/play/?desktop=1" target="_blank">Probar en esta compu</a>`;
}

function renderLeaderboard() {
  const lb = state.leaderboard || {};
  $('#leaderboard').innerHTML =
    Object.entries(lb)
      .map(([g, list]) => `<div><b>${esc(gameName(g))}</b><ol>${list.map((r) => `<li>${esc(r.name)} — ${r.score}</li>`).join('')}</ol></div>`)
      .join('') || '<p class="muted">Aún no hay partidas hoy.</p>';
}

function renderNames() {
  const ids = selectedHeadsets();
  $('#names').innerHTML = ids
    .map((id) => {
      const h = state.headsets.find((x) => x.id === id);
      return `<label>${esc(h ? h.name : id)}<input data-name="${esc(id)}" placeholder="Nombre del jugador" value="${esc(playerNames[id] || '')}" maxlength="20" /></label>`;
    })
    .join('');
}

function renderActive() {
  const a = state.sessions.find((x) => x.id === state.activeSessionId);
  renderChangeGame(a);
  if (!a) {
    $('#active').innerHTML = '<p class="muted">No hay sesión activa. Inicia una desde la fila.</p>';
    return;
  }
  const cur = a.current;
  const label = !cur ? '—' : cur.kind === 'lobby' ? 'Lobby / cambio de juego' : gameName(cur.gameId);
  const pct = a.total ? 100 * (1 - a.remaining / a.total) : 0;
  $('#active').innerHTML = `
    <div class="active">
      <div>
        <div class="big ${a.remaining <= state.settings.warnSecondsBefore ? 'warn' : ''}">${mmss(a.remaining)}</div>
        <div class="muted">restante total ${a.state === 'paused' ? '· <b>EN PAUSA</b>' : ''}</div>
      </div>
      <div class="grow">
        <h3>${esc(a.customer)} · ${a.players} jugador(es)</h3>
        <p>Ahora: <b>${esc(label)}</b> (${mmss(a.segRemaining)})</p>
        <div class="bar"><span style="width:${pct}%"></span></div>
      </div>
      <div class="actions">
        ${a.state === 'running' ? `<button data-act="pause" data-id="${a.id}">Pausar</button>` : `<button data-act="resume" data-id="${a.id}">Reanudar</button>`}
        <button data-act="extend" data-id="${a.id}" class="ghost">+5 min</button>
        <button data-act="stop" data-id="${a.id}" class="danger">Terminar</button>
      </div>
    </div>`;
}

// Selector "Cambiar juego" para la sesión en curso. Va fuera de #active (que se redibuja
// cada segundo) y solo se redibuja cuando cambia el juego, para no perder la selección.
function renderChangeGame(a) {
  const box = $('#changeGame');
  const cur = a && a.current;
  const key = cur ? JSON.stringify([a.id, cur.kind, cur.gameId, a.players, a.adult, state.games.map((g) => g.id)]) : '';
  if (renderChangeGame.last === key) return;
  renderChangeGame.last = key;
  box.hidden = !cur;
  if (!cur) return (box.innerHTML = '');
  const options = state.games.filter(
    (g) => a.players >= g.minPlayers && a.players <= g.maxPlayers && (!(g.minAge >= 18) || a.adult) && !(cur.kind === 'game' && g.id === cur.gameId)
  );
  const label = cur.kind === 'lobby' ? 'Cambiar el siguiente juego por' : '¿No le gusta? Cambiar a';
  box.innerHTML = options.length
    ? `<span>${label}</span>
       <select id="changeGameSel">${options.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}${g.minAge ? ` (${g.minAge}+)` : ''}</option>`).join('')}</select>
       <button type="button" id="changeGameBtn" data-id="${esc(a.id)}">Cambiar juego</button>
       <small class="muted">Usa el tiempo que le queda al juego actual, sin costo extra.</small>`
    : '<small class="muted">No hay otros juegos disponibles para este grupo.</small>';
}

function renderSessions() {
  const labels = { pending: 'En fila', running: 'Jugando', paused: 'En pausa', ended: 'Terminada', cancelled: 'Cancelada' };
  const rows = [...state.sessions].sort((a, b) => {
    const order = { running: 0, paused: 0, pending: 1, ended: 2, cancelled: 3 };
    return order[a.state] - order[b.state] || a.createdAt - b.createdAt;
  });
  $('#sessions').innerHTML =
    rows
      .map((x) => {
        const btns = [];
        if (x.state === 'pending') btns.push(`<button data-act="start" data-id="${x.id}" ${state.activeSessionId ? 'disabled' : ''}>Iniciar</button>`);
        if (x.state === 'pending') btns.push(`<button data-act="stop" data-id="${x.id}" class="ghost">Cancelar</button>`);
        if (!x.paid && x.state !== 'cancelled') btns.push(`<button data-act="pay" data-id="${x.id}" class="ghost">Cobrar</button>`);
        return `<tr class="${x.state}">
          <td>${esc(x.customer)}${x.adult ? ' <span class="tag adult">+18</span>' : ''}</td>
          <td>${x.players}</td>
          <td>${x.playlist.map((p) => `${esc(gameName(p.gameId))} (${p.minutes}m)`).join(', ')}</td>
          <td>${x.state === 'pending' ? mmss(x.total) : mmss(x.remaining)}</td>
          <td>${money(x.price)} ${x.paid ? `<span class="tag ok">${esc(x.paymentMethod || 'pagado')}</span>` : '<span class="tag">pendiente</span>'}</td>
          <td>${labels[x.state]}</td>
          <td class="actions">${btns.join('')}</td>
        </tr>`;
      })
      .join('') || '<tr><td colspan="7" class="muted">Sin sesiones hoy.</td></tr>';
}

function renderPlaylist() {
  $('#playlist').innerHTML = playlist
    .map(
      (it, i) => `<div class="row item">
        <select data-i="${i}" data-k="gameId">${state.games.map((g) => `<option value="${esc(g.id)}" ${g.id === it.gameId ? 'selected' : ''}>${esc(g.name)}${g.minAge ? ` (${g.minAge}+)` : ''}</option>`).join('')}</select>
        <input data-i="${i}" data-k="minutes" type="number" min="1" max="180" value="${it.minutes}" /> <span>min</span>
        <button type="button" class="ghost tiny" data-remove="${i}">✕</button>
      </div>`
    )
    .join('');
}

function selectedHeadsets() {
  return [...document.querySelectorAll('#headsetPick input:checked')].map((i) => i.value);
}

function renderQuote() {
  if (!state) return;
  const players = selectedHeadsets().length;
  const minutes = playlist.reduce((a, p) => a + Number(p.minutes || 0), 0);
  const total = minutes * state.settings.pricePerMinute * players;
  const lobby = Math.max(0, playlist.length - 1) * state.settings.lobbyMinutes;
  $('#quote').textContent = players
    ? `${players} jugador(es) · ${minutes} min de juego (+${lobby} min lobby) · ${money(total)}`
    : 'Selecciona los visores para calcular el precio.';
}

function renderGames() {
  const key = JSON.stringify(state.games) + state.settings.adultContent;
  if (renderGames.last !== key) {
    $('#adultBox').hidden = !state.settings.adultContent;
    renderGames.last = key;
    $('#games').innerHTML = state.games
      .map(
        (g) => `<li><span><b>${esc(g.name)}</b>${g.minAge ? `<span class="age">${g.minAge}+</span>` : ''}<br><small class="muted">${esc(g.description || `escena: ${g.scene}`)} · ${g.minPlayers}-${g.maxPlayers} jug.</small></span>${g.client === 'web' ? '' : `<button class="ghost tiny" data-delgame="${esc(g.id)}">Eliminar</button>`}</li>`
      )
      .join('');
    $('#presets').innerHTML = PRESETS.map((p, i) => ({ p, i }))
      .filter(({ p }) => p.items.every(([id]) => state.games.some((g) => g.id === id)) && (!p.adult || state.settings.adultContent))
      .map(({ p, i }) => `<span class="chip preset ${p.adult ? 'adult' : ''}" data-preset="${i}">${esc(p.name)}</span>`)
      .join('');
  }
}

function renderSettings() {
  settingsRendered = true;
  const labels = {
    arenaName: 'Nombre de la arena',
    arenaWidthM: 'Ancho (m)',
    arenaLengthM: 'Largo (m)',
    m2PerPlayer: 'm² por jugador',
    currency: 'Moneda',
    pricePerMinute: 'Precio por minuto / jugador',
    lobbyMinutes: 'Minutos de lobby entre juegos',
    warnSecondsBefore: 'Aviso antes del final (seg)',
    adultContent: 'Habilitar contenido +18 (sangre, terror). Solo adultos con identificación.',
    tvHideAdult: 'Ocultar en la TV del público las partidas +18',
  };
  $('#settings').innerHTML =
    Object.entries(state.settings)
      .map(([k, v]) =>
        typeof v === 'boolean'
          ? `<label class="check"><input type="checkbox" name="${k}" ${v ? 'checked' : ''}/> ${labels[k] || k}</label>`
          : `<label>${labels[k] || k}<input name="${k}" value="${esc(v)}" ${typeof v === 'number' ? 'type="number" step="any"' : ''}/></label>`
      )
      .join('') + '<button type="submit">Guardar ajustes</button>';
}

// ---------- eventos ----------
document.addEventListener('click', async (e) => {
  const t = e.target;
  try {
    if (t.dataset.act) {
      const body = t.dataset.act === 'extend' ? { minutes: 5 } : t.dataset.act === 'pay' ? { paymentMethod: prompt('Método de pago (efectivo/tarjeta/transferencia)', 'efectivo') || 'efectivo' } : {};
      if (t.dataset.act === 'stop' && !confirm('¿Terminar / cancelar esta sesión?')) return;
      await api('POST', `/api/sessions/${t.dataset.id}/${t.dataset.act}`, body);
    }
    if (t.dataset.preset != null) {
      playlist = PRESETS[Number(t.dataset.preset)].items.map(([gameId, minutes]) => ({ gameId, minutes }));
      renderPlaylist();
      renderQuote();
    }
    if (t.id === 'changeGameBtn') {
      const sel = $('#changeGameSel');
      const name = sel.options[sel.selectedIndex].text;
      if (!confirm(`¿Cambiar a ${name}? El juego actual se cerrará en todos los visores.`)) return;
      await api('POST', `/api/sessions/${t.dataset.id}/changeGame`, { gameId: sel.value });
    }
    if (t.dataset.identify) await api('POST', `/api/headsets/${t.dataset.identify}/identify`);
    if (t.dataset.remove != null) {
      playlist.splice(Number(t.dataset.remove), 1);
      renderPlaylist();
      renderQuote();
    }
    if (t.dataset.delgame && confirm('¿Eliminar este juego del catálogo?')) await api('DELETE', `/api/games/${t.dataset.delgame}`);
  } catch (err) {
    alert(err.message);
  }
});

$('#addItem').onclick = () => {
  playlist.push({ gameId: state.games[0]?.id, minutes: 10 });
  renderPlaylist();
  renderQuote();
};

$('#playlist').addEventListener('input', (e) => {
  const { i, k } = e.target.dataset;
  if (i == null) return;
  playlist[i][k] = k === 'minutes' ? Number(e.target.value) : e.target.value;
  renderQuote();
});
$('#headsetPick').addEventListener('change', () => {
  renderQuote();
  renderNames();
});
$('#names').addEventListener('input', (e) => {
  if (e.target.dataset.name) playerNames[e.target.dataset.name] = e.target.value;
});

$('#newSession').onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const headsetIds = selectedHeadsets();
  $('#formError').textContent = '';
  try {
    await api('POST', '/api/sessions', {
      customer: f.get('customer') || 'Cliente',
      headsetIds,
      players: headsetIds.length,
      names: Object.fromEntries(headsetIds.filter((id) => playerNames[id]).map((id) => [id, playerNames[id]])),
      bots: f.get('bots'),
      theme: f.get('theme'),
      adult: $('#adultOn').checked,
      ageConfirmed: $('#adultOn').checked && $('#ageOk').checked,
      mode: f.get('mode'),
      playlist,
      price: f.get('price'),
      paid: Boolean(f.get('paymentMethod')),
      paymentMethod: f.get('paymentMethod') || null,
    });
    e.target.reset();
    document.querySelectorAll('#headsetPick input').forEach((i) => (i.checked = false));
    headsetIds.forEach((id) => delete playerNames[id]);
    renderNames();
    renderQuote();
  } catch (err) {
    $('#formError').textContent = err.message;
  }
};

$('#settings').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = Object.fromEntries(new FormData(e.target));
    e.target.querySelectorAll('input[type=checkbox]').forEach((c) => (data[c.name] = c.checked));
    await api('POST', '/api/settings', data);
    renderGames.last = '';
    alert('Ajustes guardados');
  } catch (err) {
    alert(err.message);
  }
};

$('#gameForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/games', Object.fromEntries(new FormData(e.target)));
    e.target.reset();
    renderPlaylist();
  } catch (err) {
    alert(err.message);
  }
};

connect();
