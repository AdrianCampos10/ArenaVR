// Servidor de control de la arena VR.
// - Panel del operador (web) en http://<ip>:8080
// - Visores Meta Quest se conectan por WebSocket a ws://<ip>:8080/ws/headset?id=QUEST-01
// - El servidor es la "fuente de verdad" del tiempo: lanza juegos, avisa y corta la sesión.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const store = require('./store');
const games = require('./games');

const PORT = Number(process.env.PORT || 8080);
const ADMIN_PIN = process.env.ADMIN_PIN || ''; // vacío = sin PIN (solo para pruebas)
const HEADSET_KEY = process.env.HEADSET_KEY || ''; // vacío = cualquier visor puede conectarse
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443); // WebXR exige HTTPS en el Quest
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const STATIC_ROOTS = {
  '/vendor/three/': path.join(__dirname, '..', 'node_modules', 'three'),
  '/vendor/iwer/': path.join(__dirname, '..', 'node_modules', 'iwer', 'build'),
};

const db = store.load();
// Asegura que los juegos web incluidos estén en el catálogo.
for (const g of games.catalog) {
  const i = db.games.findIndex((x) => x.id === g.id);
  if (i >= 0) db.games[i] = { ...db.games[i], ...g };
  else db.games.push(g);
}
db.scores = db.scores || [];
const rooms = new Map(); // sessionId -> Room
const GAME_MSGS = new Set(['pose', 'shoot', 'shield', 'weapon', 'reload', 'grenade', 'streak']);
const spectators = new Set();
const headsets = new Map(); // id -> { id, name, battery, connected, lastSeen, ws, segmentKey }

// ---------- utilidades ----------
const uid = () => crypto.randomBytes(4).toString('hex');
const now = () => Date.now();

function arenaCapacity() {
  const s = db.settings;
  return Math.max(1, Math.floor((s.arenaWidthM * s.arenaLengthM) / s.m2PerPlayer));
}

function gameById(id) {
  return db.games.find((g) => g.id === id);
}

// Una sesión se convierte en una línea de tiempo: juego, lobby, juego, lobby, juego...
function buildTimeline(session) {
  const segs = [];
  session.playlist.forEach((item, i) => {
    if (i > 0 && db.settings.lobbyMinutes > 0) {
      segs.push({ kind: 'lobby', sec: Math.round(db.settings.lobbyMinutes * 60) });
    }
    segs.push({ kind: 'game', gameId: item.gameId, sec: Math.round(item.minutes * 60) });
  });
  return segs;
}

function totalSec(session) {
  return buildTimeline(session).reduce((a, s) => a + s.sec, 0);
}

function billableMinutes(session) {
  return session.playlist.reduce((a, it) => a + it.minutes, 0);
}

function computePrice(session) {
  return Math.round(billableMinutes(session) * db.settings.pricePerMinute * session.players * 100) / 100;
}

// Dónde va la sesión ahora mismo.
function position(session) {
  const segs = buildTimeline(session);
  const total = segs.reduce((a, s) => a + s.sec, 0);
  const elapsed = Math.min(session.elapsedMs / 1000, total);
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (elapsed < acc + segs[i].sec) {
      return { index: i, seg: segs[i], segRemaining: Math.ceil(acc + segs[i].sec - elapsed), remaining: Math.ceil(total - elapsed), total };
    }
    acc += segs[i].sec;
  }
  return { index: segs.length, seg: null, segRemaining: 0, remaining: 0, total };
}

function activeSession() {
  return db.sessions.find((s) => s.state === 'running' || s.state === 'paused');
}

// ---------- comunicación con visores ----------
function sendHeadset(id, msg) {
  const h = headsets.get(id);
  if (h && h.ws && h.ws.readyState === 1) h.ws.send(JSON.stringify(msg));
}

function sendSession(session, msg) {
  session.headsetIds.forEach((id) => sendHeadset(id, msg));
}

function segmentMessage(session, pos) {
  if (!pos.seg) return { type: 'end', sessionId: session.id };
  if (pos.seg.kind === 'lobby') return { type: 'lobby', sessionId: session.id, seconds: pos.segRemaining };
  const g = gameById(pos.seg.gameId) || { id: pos.seg.gameId, name: pos.seg.gameId, scene: pos.seg.gameId };
  return { type: 'launch', sessionId: session.id, gameId: g.id, gameName: g.name, scene: g.scene, seconds: pos.segRemaining };
}

// Crea / destruye la sala de juego cuando la sesión cambia de segmento.
function syncRoom(session, pos) {
  const key = `${session.id}:${pos.index}`;
  if (session.roomKey === key) return;
  session.roomKey = key;
  closeRoom(session);
  if (!pos.seg || pos.seg.kind !== 'game' || !games.byId[pos.seg.gameId]) return;
  const players = session.headsetIds.map((id) => ({ id, name: (session.names && session.names[id]) || headsets.get(id)?.name || id }));
  const room = games.createRoom({
    gameId: pos.seg.gameId,
    players,
    duration: pos.segRemaining,
    arena: { w: db.settings.arenaWidthM, l: db.settings.arenaLengthM },
    send: (to, msg, except) => roomSend(session, to, msg, except),
    bots: session.bots != null && session.bots !== '' ? Number(session.bots) : undefined,
    options: { theme: session.theme || 'robots', gore: !!session.adult, mode: session.mode || 'rotar', modeIndex: session.playlist.slice(0, pos.index + 1).filter((x) => x.gameId === pos.seg.gameId).length - 1 },
  });
  room.sessionId = session.id;
  room.paused = session.state === 'paused';
  rooms.set(session.id, room);
  const init = JSON.stringify(room.initMessage()); // los visores lo reciben en syncHeadsets
  if (!tvAllowed(session)) return;
  spectators.forEach((ws) => ws.readyState === 1 && ws.send(init));
}

// La pantalla pública no transmite partidas +18 (si así está configurado).
function tvAllowed(session) {
  return !(session && session.adult && db.settings.tvHideAdult);
}

function closeRoom(session) {
  const room = rooms.get(session.id);
  if (!room) return;
  rooms.delete(session.id);
  if (room.results) saveResults(session, room);
}

function roomSend(session, to, msg, except) {
  if (msg.type === 'fx' && msg.k === 'results') {
    const room = rooms.get(session.id);
    if (room) saveResults(session, room);
  }
  const raw = JSON.stringify(msg);
  const targets = to ? [to] : session.headsetIds;
  targets.forEach((id) => {
    if (id === except) return;
    const h = headsets.get(id);
    if (h && h.ws && h.ws.readyState === 1) h.ws.send(raw);
  });
  if (!to && tvAllowed(session)) spectators.forEach((ws) => ws.readyState === 1 && ws.send(raw));
}

function saveResults(session, room) {
  if (room.saved || !room.results) return;
  room.saved = true;
  session.results = session.results || [];
  session.results.push({ gameId: room.gameId, at: now(), ranking: room.results.ranking, title: room.results.title });
  room.results.ranking
    .filter((r) => !r.bot)
    .forEach((r) => db.scores.push({ gameId: room.gameId, name: r.name, score: r.score, at: now(), sessionId: session.id }));
  if (db.scores.length > 5000) db.scores = db.scores.slice(-5000);
  store.save(db);
}

function leaderboard(from) {
  const out = {};
  for (const s of db.scores) {
    if (s.at < from) continue;
    (out[s.gameId] = out[s.gameId] || []).push(s);
  }
  for (const k of Object.keys(out)) out[k] = out[k].sort((a, b) => b.score - a.score).slice(0, 5).map(({ name, score }) => ({ name, score }));
  return out;
}

// Manda a cada visor el segmento actual si aún no lo tiene (sirve también al reconectar).
function syncHeadsets(session, pos) {
  syncRoom(session, pos);
  const key = `${session.id}:${pos.index}`;
  session.headsetIds.forEach((id) => {
    const h = headsets.get(id);
    if (!h || !h.connected) return;
    if (h.segmentKey !== key) {
      h.segmentKey = key;
      sendHeadset(id, segmentMessage(session, pos));
      const room = rooms.get(session.id);
      if (room) sendHeadset(id, room.initMessage());
    }
  });
}

// ---------- panel del operador ----------
const panels = new Set();

function publicState() {
  const active = activeSession();
  return {
    settings: db.settings,
    capacity: arenaCapacity(),
    games: db.games,
    headsets: [...headsets.values()].map(({ ws, segmentKey, ...h }) => h),
    sessions: db.sessions
      .filter((s) => s.state !== 'ended' || now() - (s.endedAt || 0) < 6 * 3600e3)
      .map((s) => {
        const pos = position(s);
        return {
          ...s,
          total: pos.total,
          remaining: s.state === 'pending' ? pos.total : pos.remaining,
          segRemaining: pos.segRemaining,
          current: s.state === 'pending' ? null : pos.seg,
        };
      }),
    activeSessionId: active ? active.id : null,
    today: report(startOfDay(), now()),
    leaderboard: leaderboard(startOfDay()),
    net: { ips: localIps(), port: PORT, httpsPort: HTTPS_PORT },
  };
}

function localIps() {
  return Object.values(require('os').networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

function broadcastPanels() {
  const msg = JSON.stringify({ type: 'state', state: publicState() });
  panels.forEach((ws) => ws.readyState === 1 && ws.send(msg));
}

function startOfDay() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function report(from, to) {
  const list = db.sessions.filter((s) => s.createdAt >= from && s.createdAt <= to && s.state !== 'cancelled');
  const paid = list.filter((s) => s.paid);
  const byGame = {};
  list.forEach((s) =>
    s.playlist.forEach((it) => {
      byGame[it.gameId] = (byGame[it.gameId] || 0) + it.minutes * s.players;
    })
  );
  return {
    sessions: list.length,
    players: list.reduce((a, s) => a + s.players, 0),
    revenue: paid.reduce((a, s) => a + s.price, 0),
    pending: list.filter((s) => !s.paid).reduce((a, s) => a + s.price, 0),
    playerMinutesByGame: byGame,
  };
}

// ---------- motor de sesiones (tick cada segundo) ----------
let lastTick = now();
setInterval(() => {
  const t = now();
  const dt = t - lastTick;
  lastTick = t;
  const s = activeSession();
  if (s && s.state === 'running') {
    s.elapsedMs += dt;
    const pos = position(s);
    if (!pos.seg) {
      endSession(s, 'time');
    } else {
      syncHeadsets(s, pos);
      if (!s.warned && pos.remaining <= db.settings.warnSecondsBefore) {
        s.warned = true;
        sendSession(s, { type: 'warn', message: `Queda ${Math.ceil(pos.remaining / 60)} min`, remaining: pos.remaining });
      }
      sendSession(s, { type: 'time', remaining: pos.remaining, segRemaining: pos.segRemaining });
    }
    store.save(db);
  }
  broadcastPanels();
}, 1000);

// Bucle de juego a 30 Hz para las salas activas.
let lastGameTick = now();
setInterval(() => {
  const t = now();
  const dt = Math.min(0.1, (t - lastGameTick) / 1000);
  lastGameTick = t;
  for (const room of rooms.values()) {
    try {
      room.tick(dt);
    } catch (e) {
      console.error('[juego] error en la sala', room.gameId, e);
    }
  }
}, 1000 / 30);

function endSession(s, reason) {
  closeRoom(s);
  s.state = 'ended';
  s.endedAt = now();
  s.endReason = reason;
  sendSession(s, { type: 'end', sessionId: s.id, reason });
  s.headsetIds.forEach((id) => {
    const h = headsets.get(id);
    if (h) h.segmentKey = null;
  });
  store.save(db);
}

// ---------- acciones ----------
class ApiError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}

function getSession(id) {
  const s = db.sessions.find((x) => x.id === id);
  if (!s) throw new ApiError(404, 'Sesión no encontrada');
  return s;
}

function validatePlaylist(playlist, players, adult) {
  if (!Array.isArray(playlist) || playlist.length === 0) throw new ApiError(400, 'La playlist está vacía');
  return playlist.map((it) => {
    const g = gameById(it.gameId);
    if (!g) throw new ApiError(400, `Juego desconocido: ${it.gameId}`);
    const minutes = Number(it.minutes);
    if (!(minutes > 0 && minutes <= 180)) throw new ApiError(400, 'Minutos inválidos');
    if (players < g.minPlayers || players > g.maxPlayers) {
      throw new ApiError(400, `${g.name} es para ${g.minPlayers}-${g.maxPlayers} jugadores`);
    }
    if (g.minAge >= 18 && !adult) throw new ApiError(400, `${g.name} es +18: marca la sesión como grupo adulto`);
    return { gameId: g.id, minutes };
  });
}

const actions = {
  createSession(body) {
    const headsetIds = Array.isArray(body.headsetIds) ? [...new Set(body.headsetIds)] : [];
    const players = Number(body.players || headsetIds.length);
    if (!(players >= 1)) throw new ApiError(400, 'Número de jugadores inválido');
    if (players > arenaCapacity()) {
      throw new ApiError(400, `La arena admite máximo ${arenaCapacity()} jugadores con seguridad`);
    }
    if (headsetIds.length && headsetIds.length !== players) {
      throw new ApiError(400, 'Asigna un visor por jugador');
    }
    // Modo +18: debe estar habilitado en ajustes y confirmado por el operador en cada sesión.
    const adult = !!body.adult;
    if (adult && !db.settings.adultContent) throw new ApiError(400, 'El contenido +18 está deshabilitado en Ajustes');
    if (adult && body.ageConfirmed !== true) throw new ApiError(400, 'Confirma que verificaste que todos son mayores de 18');
    const session = {
      id: uid(),
      adult,
      customer: String(body.customer || 'Cliente').slice(0, 80),
      players,
      headsetIds,
      playlist: validatePlaylist(body.playlist, players, adult),
      state: 'pending',
      elapsedMs: 0,
      warned: false,
      names: body.names && typeof body.names === 'object' ? Object.fromEntries(Object.entries(body.names).map(([k, v]) => [k, String(v).slice(0, 20)])) : {},
      bots: body.bots != null && body.bots !== '' ? Math.max(0, Math.min(3, Number(body.bots) || 0)) : null,
      theme: ['robots', 'humanos', 'mixto'].includes(body.theme) ? body.theme : 'robots',
      mode: ['rotar', 'eliminacion', 'colina', 'bandera'].includes(body.mode) ? body.mode : 'rotar',
      paid: Boolean(body.paid),
      paymentMethod: body.paymentMethod || null,
      createdAt: now(),
    };
    session.price = body.price != null && body.price !== '' ? Number(body.price) : computePrice(session);
    db.sessions.push(session);
    store.save(db);
    return session;
  },

  start(s) {
    if (s.state !== 'pending') throw new ApiError(400, 'La sesión ya se inició');
    if (activeSession()) throw new ApiError(409, 'Ya hay una sesión en la arena');
    if (!s.headsetIds.length) throw new ApiError(400, 'Asigna visores antes de iniciar');
    const offline = s.headsetIds.filter((id) => !headsets.get(id)?.connected);
    if (offline.length) throw new ApiError(409, `Visores desconectados: ${offline.join(', ')}`);
    s.state = 'running';
    s.startedAt = now();
    sendSession(s, { type: 'assign', sessionId: s.id, customer: s.customer, totalSeconds: totalSec(s) });
    syncHeadsets(s, position(s));
  },

  pause(s) {
    if (s.state !== 'running') throw new ApiError(400, 'La sesión no está corriendo');
    s.state = 'paused';
    if (rooms.get(s.id)) rooms.get(s.id).paused = true;
    sendSession(s, { type: 'pause' });
  },

  resume(s) {
    if (s.state !== 'paused') throw new ApiError(400, 'La sesión no está en pausa');
    s.state = 'running';
    if (rooms.get(s.id)) rooms.get(s.id).paused = false;
    sendSession(s, { type: 'resume' });
  },

  stop(s) {
    if (s.state === 'pending') {
      s.state = 'cancelled';
      return;
    }
    if (s.state === 'ended' || s.state === 'cancelled') throw new ApiError(400, 'La sesión ya terminó');
    endSession(s, 'operator');
  },

  extend(s, body) {
    if (s.state === 'ended' || s.state === 'cancelled') throw new ApiError(400, 'La sesión ya terminó');
    const minutes = Number(body.minutes);
    if (!(minutes > 0 && minutes <= 120)) throw new ApiError(400, 'Minutos inválidos');
    s.playlist[s.playlist.length - 1].minutes += minutes;
    const extra = Math.round(minutes * db.settings.pricePerMinute * s.players * 100) / 100;
    s.price = Math.round((s.price + extra) * 100) / 100;
    s.paid = false; // queda saldo por cobrar
    s.warned = false;
    const room = rooms.get(s.id);
    if (room && s.playlist.length && room.gameId === s.playlist[s.playlist.length - 1].gameId) {
      room.duration += minutes * 60;
      if (room.phase === 'results') room.phase = 'play';
    }
    // Fuerza a reenviar el segmento con el nuevo tiempo.
    s.headsetIds.forEach((id) => headsets.get(id) && (headsets.get(id).segmentKey = null));
  },

  // Cambia el juego actual (o el siguiente, si están en el lobby) por otro, sin cobrar extra:
  // el nuevo juego usa el tiempo que le quedaba a ese tramo.
  changeGame(s, body) {
    if (s.state !== 'running' && s.state !== 'paused') throw new ApiError(400, 'La sesión no está en curso');
    const g = gameById(body.gameId);
    if (!g) throw new ApiError(400, `Juego desconocido: ${body.gameId}`);
    if (s.players < g.minPlayers || s.players > g.maxPlayers) {
      throw new ApiError(400, `${g.name} es para ${g.minPlayers}-${g.maxPlayers} jugadores`);
    }
    if (g.minAge >= 18 && !s.adult) throw new ApiError(400, `${g.name} es +18 y esta sesión no es de grupo adulto`);
    const pos = position(s);
    if (!pos.seg) throw new ApiError(400, 'La sesión ya terminó');
    // Índice en la playlist del juego actual (o del siguiente si estamos en lobby).
    // = cuántos juegos ya pasaron antes del tramo actual.
    const pi = buildTimeline(s).slice(0, pos.index).filter((x) => x.kind === 'game').length;
    const item = s.playlist[pi];
    if (!item) throw new ApiError(400, 'No hay juego que cambiar');
    if (item.gameId === g.id) throw new ApiError(400, `${g.name} ya es el juego de ese tramo`);
    item.gameId = g.id;
    if (pos.seg.kind === 'game') {
      // Fuerza a recrear la sala y reenviar el juego a los visores.
      s.roomKey = null;
      s.headsetIds.forEach((id) => headsets.get(id) && (headsets.get(id).segmentKey = null));
      syncHeadsets(s, position(s));
      if (s.state === 'paused') sendSession(s, { type: 'pause' });
    }
  },

  pay(s, body) {
    s.paid = true;
    s.paymentMethod = body.paymentMethod || 'efectivo';
    s.paidAt = now();
  },
};

// ---------- HTTP ----------
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new ApiError(400, 'JSON inválido'));
      }
    });
  });
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.stl': 'model/stl', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream' };

async function handleApi(req, res, url) {
  if (ADMIN_PIN && req.headers['x-admin-pin'] !== ADMIN_PIN) throw new ApiError(401, 'PIN incorrecto');
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const body = req.method === 'POST' || req.method === 'PUT' ? await readBody(req) : {};

  if (req.method === 'GET' && parts[1] === 'state') return publicState();

  if (req.method === 'POST' && parts[1] === 'settings') {
    const allowed = Object.keys(db.settings);
    for (const k of allowed) {
      if (body[k] === undefined) continue;
      const t = typeof db.settings[k];
      db.settings[k] = t === 'number' ? Number(body[k]) : t === 'boolean' ? body[k] === true || body[k] === 'true' || body[k] === 'on' : String(body[k]);
    }
    store.save(db);
    return db.settings;
  }

  if (parts[1] === 'games') {
    if (req.method === 'POST') {
      const id = String(body.id || body.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!id) throw new ApiError(400, 'Falta el nombre del juego');
      const game = {
        id,
        name: String(body.name || id),
        scene: String(body.scene || id),
        minPlayers: Number(body.minPlayers || 1),
        maxPlayers: Number(body.maxPlayers || 4),
      };
      const i = db.games.findIndex((g) => g.id === id);
      if (i >= 0) db.games[i] = game;
      else db.games.push(game);
      store.save(db);
      return game;
    }
    if (req.method === 'DELETE' && parts[2]) {
      db.games = db.games.filter((g) => g.id !== parts[2]);
      store.save(db);
      return { ok: true };
    }
  }

  if (parts[1] === 'headsets' && req.method === 'POST' && parts[2]) {
    const h = headsets.get(parts[2]);
    if (!h) throw new ApiError(404, 'Visor no encontrado');
    if (parts[3] === 'rename') h.name = String(body.name || h.id).slice(0, 40);
    if (parts[3] === 'identify') sendHeadset(h.id, { type: 'identify' });
    return { ok: true };
  }

  if (parts[1] === 'sessions') {
    if (req.method === 'POST' && !parts[2]) return actions.createSession(body);
    if (req.method === 'POST' && parts[2] && actions[parts[3]] && parts[3] !== 'createSession') {
      const s = getSession(parts[2]);
      actions[parts[3]](s, body);
      store.save(db);
      broadcastPanels();
      return s;
    }
  }

  if (req.method === 'GET' && parts[1] === 'reports') {
    const from = url.searchParams.get('from') ? new Date(url.searchParams.get('from')).getTime() : startOfDay();
    const to = url.searchParams.get('to') ? new Date(url.searchParams.get('to')).getTime() + 86400e3 - 1 : now();
    return { from, to, ...report(from, to) };
  }

  throw new ApiError(404, 'Ruta no encontrada');
}

async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    try {
      json(res, 200, await handleApi(req, res, url));
    } catch (e) {
      json(res, e.status || 500, { error: e.message });
    }
    return;
  }
  // Lista de modelos 3D opcionales (monstruos realistas en public/models/monstruos/*.glb)
  if (url.pathname === '/models/lista.json') {
    const dir = path.join(PUBLIC_DIR, 'models', 'monstruos');
    const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => f.replace(/\.glb$/, '')) : [];
    return json(res, 200, list);
  }
  // Archivos estáticos del panel, del juego (/play) y librerías (/vendor)
  let root = PUBLIC_DIR;
  let rel = url.pathname === '/' ? 'index.html' : url.pathname;
  if (rel === '/play' || rel === '/play/') rel = '/play/index.html';
  if (rel === '/tv' || rel === '/tv/') rel = '/play/index.html';
  for (const [prefix, dir] of Object.entries(STATIC_ROOTS)) {
    if (rel.startsWith(prefix)) {
      root = dir;
      rel = rel.slice(prefix.length);
    }
  }
  const file = path.normalize(path.join(root, decodeURIComponent(rel)));
  if (!file.startsWith(root)) return json(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, data) => {
    if (err) return json(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(handleRequest);

// ---------- WebSocket ----------
const wss = new WebSocketServer({ noServer: true });

function handleUpgrade(req, socket, head) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/ws/panel') {
    if (ADMIN_PIN && url.searchParams.get('pin') !== ADMIN_PIN) return socket.destroy();
    return wss.handleUpgrade(req, socket, head, (ws) => onPanel(ws));
  }
  if (url.pathname === '/ws/headset') {
    const id = (url.searchParams.get('id') || '').slice(0, 40);
    if (!id || (HEADSET_KEY && url.searchParams.get('key') !== HEADSET_KEY)) return socket.destroy();
    return wss.handleUpgrade(req, socket, head, (ws) => onHeadset(ws, id));
  }
  if (url.pathname === '/ws/spectator') {
    return wss.handleUpgrade(req, socket, head, (ws) => onSpectator(ws));
  }
  socket.destroy();
}
server.on('upgrade', handleUpgrade);

function onSpectator(ws) {
  spectators.add(ws);
  const s = activeSession();
  const room = s && rooms.get(s.id);
  ws.send(JSON.stringify({ type: 'hello', leaderboard: leaderboard(startOfDay()), arena: { w: db.settings.arenaWidthM, l: db.settings.arenaLengthM }, arenaName: db.settings.arenaName }));
  if (room && tvAllowed(s)) ws.send(JSON.stringify(room.initMessage()));
  ws.on('close', () => spectators.delete(ws));
}

// Clientes del modo TV / espectador reciben el ranking periódicamente.
setInterval(() => {
  if (!spectators.size) return;
  const s = activeSession();
  const msg = JSON.stringify({ type: 'tv', leaderboard: leaderboard(startOfDay()), queue: db.sessions.filter((x) => x.state === 'pending').map((x) => x.customer), active: s ? { customer: s.customer, remaining: position(s).remaining, adult: !!s.adult } : null, game: s && rooms.get(s.id) ? rooms.get(s.id).gameId : null, hideGame: !!(s && s.adult && db.settings.tvHideAdult) });
  spectators.forEach((ws) => ws.readyState === 1 && ws.send(msg));
}, 2000);

function onPanel(ws) {
  panels.add(ws);
  ws.send(JSON.stringify({ type: 'state', state: publicState() }));
  ws.on('close', () => panels.delete(ws));
}

function onHeadset(ws, id) {
  const prev = headsets.get(id);
  if (prev && prev.ws && prev.ws !== ws) prev.ws.terminate();
  const h = prev || { id, name: id, battery: null };
  Object.assign(h, { ws, connected: true, lastSeen: now(), segmentKey: null });
  headsets.set(id, h);
  console.log(`[visor] conectado ${id}`);

  // Si el visor se reconecta en mitad de una sesión, retoma donde iba.
  const s = activeSession();
  if (s && s.headsetIds.includes(id)) {
    sendHeadset(id, { type: 'assign', sessionId: s.id, customer: s.customer, totalSeconds: totalSec(s) });
    syncHeadsets(s, position(s));
    if (s.state === 'paused') sendHeadset(id, { type: 'pause' });
    sendHeadset(id, { type: 'me', id, name: (s.names && s.names[id]) || h.name });
  } else {
    sendHeadset(id, { type: 'idle' });
  }

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    h.lastSeen = now();
    if (GAME_MSGS.has(msg.type)) {
      const s = activeSession();
      const room = s && rooms.get(s.id);
      if (room && s.headsetIds.includes(id)) room.onMessage(id, msg);
      return;
    }
    if (msg.type === 'hello' || msg.type === 'status') {
      if (msg.name && h.name === h.id) h.name = String(msg.name).slice(0, 40);
      if (msg.battery != null) h.battery = Number(msg.battery);
      if (msg.scene) h.scene = String(msg.scene).slice(0, 60);
    }
  });
  ws.on('close', () => {
    if (h.ws === ws) {
      h.connected = false;
      h.ws = null;
      console.log(`[visor] desconectado ${id}`);
    }
  });
}

// HTTPS con certificado autofirmado (se genera una vez y se guarda en data/).
async function startHttps() {
  if (process.env.NO_HTTPS) return;
  const dir = path.dirname(store.DATA_FILE);
  const keyFile = path.join(dir, 'arena-key.pem');
  const certFile = path.join(dir, 'arena-cert.pem');
  try {
    if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
      const selfsigned = require('selfsigned');
      const pems = await selfsigned.generate([{ name: 'commonName', value: 'arena-vr.local' }], { days: 3650, keySize: 2048 });
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(keyFile, pems.private);
      fs.writeFileSync(certFile, pems.cert);
    }
    const https = require('https');
    const secure = https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, handleRequest);
    secure.on('upgrade', handleUpgrade);
    secure.listen(HTTPS_PORT, () => console.log(`  HTTPS (para los Quest): https://<IP>:${HTTPS_PORT}/play`));
  } catch (e) {
    console.warn('  No se pudo iniciar HTTPS:', e.message);
  }
}
startHttps();

server.listen(PORT, () => {
  const ips = Object.values(require('os').networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  console.log(`Arena VR lista en http://localhost:${PORT}`);
  ips.forEach((ip) => console.log(`  Panel: http://${ip}:${PORT}   Juego en el Quest: https://${ip}:${HTTPS_PORT}/play   TV: http://${ip}:${PORT}/tv`));
  if (!ADMIN_PIN) console.log('  Aviso: sin ADMIN_PIN, cualquiera en la red puede usar el panel.');
});

module.exports = { server };
