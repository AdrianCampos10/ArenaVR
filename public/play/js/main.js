// Punto de entrada del cliente de juego (Quest Browser, escritorio o TV).
import * as THREE from 'three';
import { Engine } from './engine.js';
import { Net } from './net.js';
import { Audio } from './audio.js';
import { GAMES } from './games/index.js';
import { text, roundRect, star } from './hud.js';

const params = new URLSearchParams(location.search);
const isTV = location.pathname.startsWith('/tv') || params.has('tv');
const $ = (s) => document.querySelector(s);

// ID del visor (persistente)
let headsetId = params.get('id') || localStorage.getItem('arenaHeadsetId');
if (!headsetId) {
  headsetId = 'QUEST-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  localStorage.setItem('arenaHeadsetId', headsetId);
}
const headsetKey = params.get('key') || localStorage.getItem('arenaHeadsetKey') || '';

const audio = new Audio();
const TEAM_NAMES = ['Naranja', 'Celeste', 'Morado', 'Verde'];
let colors = ['#ff8a1f', '#22c7ff', '#b45cff', '#3ee07a'];
let current = { id: null, def: null, inst: null };
let lastSnap = null;
let results = null;
let introKey = '';
let lastIt = null;
let paused = false;
let lobbyState = {};
let lobbyCountdown = null;
let myName = headsetId;
let placedDesktop = false;
let teamMode = 'coop';
let gameOptions = {};

const engine = new Engine({
  audio,
  onShoot(ray) {
    if (paused) return;
    current.inst?.localShot?.(ray, lastSnap && lastSnap.pl.find((p) => p.i === headsetId));
    if (current.id !== 'lobby' && lastSnap && lastSnap.ph === 'play') {
      net.send({ type: 'shoot', o: ray.o.toArray().map(r3), d: ray.d.toArray().map(r4) });
    }
  },
  onShield(on) {
    net.send({ type: 'shield', on });
  },
  onPose(pose) {
    if (current.id !== 'lobby') net.send({ type: 'pose', ...pose });
  },
});

function r3(n) {
  return Math.round(n * 1000) / 1000;
}
function r4(n) {
  return Math.round(n * 10000) / 10000;
}

// ---------- cambio de juego ----------
function setGame(id, initData) {
  if (current.id === id && current.inst) {
    if (initData) current.inst.onInit?.(initData);
    return;
  }
  current.inst?.dispose?.();
  if (engine.scoreboard) engine.scoreboard.visible = false;
  engine.fx.clear();
  engine.clearAvatars();
  engine.hudCenter.visible = false;
  engine.hudTop.last = '';
  engine.canFire = true;
  engine.downTint = false;
  const def = GAMES[id] || GAMES.lobby;
  engine.setStyle(def.style);
  audio.setMusic(def.music);
  const inst = def.create({ engine, arena: engine.arena, fx: engine.fx, audio, net, meId: isTV ? null : headsetId, colors, options: gameOptions });
  engine.targets = inst.targets || [];
  current = { id: def.id, def, inst };
  results = null;
  introKey = '';
  lastSnap = null;
  if (initData) inst.onInit?.(initData);
  if (def.id === 'lobby') inst.setState(lobbyState);
}

// Si se están mostrando resultados, espera unos segundos antes de volver al lobby.
let lobbyTimer = null;
function goLobby(state) {
  clearTimeout(lobbyTimer);
  if (results && current.id !== 'lobby') {
    lobbyState = { ...lobbyState, ...state };
    lobbyTimer = setTimeout(() => setLobby({}), 7000);
  } else setLobby(state);
}

function setLobby(state) {
  clearTimeout(lobbyTimer);
  lobbyState = { ...lobbyState, ...state };
  if (current.id !== 'lobby') setGame('lobby');
  current.inst.setState(lobbyState);
}

// ---------- mensajes del servidor ----------
function onMessage(m) {
  switch (m.type) {
    case 'idle':
      setLobby({ status: 'Esperando que el operador inicie la sesión…', seconds: null, next: null });
      break;
    case 'assign':
      setLobby({ status: `¡Hola ${m.customer}! Preparados…`, seconds: null });
      break;
    case 'me':
      myName = m.name || myName;
      $('#who').textContent = myName;
      break;
    case 'launch':
      lobbyState.next = null;
      break;
    case 'ginit':
      clearTimeout(lobbyTimer);
      colors = m.colors || colors;
      teamMode = m.teamMode || 'coop';
      gameOptions = m.options || {};
      engine.setArenaSize(m.arena.w, m.arena.l);
      setGame(m.g, m.data);
      break;
    case 'lobby':
      lobbyCountdown = { until: performance.now() / 1000 + m.seconds };
      goLobby({ status: 'Siguiente juego en', seconds: m.seconds });
      break;
    case 'end':
      lobbyCountdown = null;
      goLobby({ status: '¡Gracias por jugar! Entrega el visor al staff', seconds: null, next: null });
      setTimeout(() => engine.showBanner('¡Sesión terminada!', '#7dffb0', 4, true), results ? 7000 : 0);
      break;
    case 'pause':
      paused = true;
      engine.canFire = false;
      $('#pauseScreen').hidden = engine.mode === 'xr';
      engine.showBanner('EN PAUSA', '#ffd23f', 9999, true);
      break;
    case 'resume':
      paused = false;
      engine.canFire = true;
      $('#pauseScreen').hidden = true;
      engine.bannerT = 0.01;
      if (!$('#overlay').classList.contains('hidden') && engine.mode === 'xr') $('#hint').textContent = '¡El juego continúa! Toca para volver.';
      break;
    case 'warn':
      engine.showBanner(m.message, '#ffb547', 3);
      audio.play('alarm');
      break;
    case 'time':
      if (current.id === 'lobby' && lobbyCountdown && !results) setLobby({ seconds: Math.max(0, Math.ceil(lobbyCountdown.until - performance.now() / 1000)) });
      break;
    case 'identify':
      engine.showBanner(`¡Este es ${myName}!`, '#5bf0ff', 3, true);
      engine.haptic(1, 600);
      audio.play('magic');
      break;
    case 'g':
      onSnapshot(m);
      break;
    case 'fx':
      onFx(m);
      break;
    case 'hello':
    case 'tv':
      if (m.arena) engine.setArenaSize(m.arena.w, m.arena.l);
      setLobbyTV(m);
      break;
  }
}

function setLobbyTV(m) {
  lobbyState = { ...lobbyState, leaderboard: m.leaderboard || lobbyState.leaderboard, queue: m.queue || [], active: m.active || null, hideGame: !!m.hideGame };
  if (current.id === 'lobby') current.inst.setState(lobbyState);
  // Si la sala terminó, la TV vuelve al ranking.
  if (current.id !== 'lobby' && m.type === 'tv' && !m.game) setGame('lobby');
}

function onSnapshot(s) {
  if (current.id !== s.g) return; // aún no llega ginit
  lastSnap = s;
  current.inst.onSnapshot?.(s);
  engine.updateAvatars(s.pl, headsetId, colors, 1 / 15);
  const me = s.pl.find((p) => p.i === headsetId);
  if (me && current.def.style && (current.id === 'pintura' || current.id === 'duelo')) engine.setMyColor(colors[me.t % colors.length]);
  if (engine.mode === 'desktop' && me && !placedDesktop) {
    placedDesktop = true;
    engine.placeDesktop(me.h[0], me.h[2], me.h[2] > 0 ? 0 : Math.PI);
  }
  if (engine.mode === 'spectator') drawScoreboard(s);
  if (s.ph === 'intro') {
    drawIntro(s, me);
    if (s.it !== lastIt && s.it <= 3 && s.it > 0) audio.play('tick');
    lastIt = s.it;
  } else if (s.ph === 'play') {
    engine.hudCenter.visible = false;
  } else if (s.ph === 'results' && results) {
    drawResults(s);
  }
}

const stats = { shotsBy: {}, fx: {} };
function onFx(f) {
  stats.fx[f.k] = (stats.fx[f.k] || 0) + 1;
  if (f.k === 'shot') {
    stats.shotsBy[f.by] = (stats.shotsBy[f.by] || 0) + 1;
    if (f.by === headsetId) return;
    const c = colors[f.c % colors.length] || '#fff';
    engine.fx.tracer(f.o, f.e, current.id === 'burbujas' ? '#bff6ff' : current.id === 'robots' ? '#3ef3ff' : current.id === 'feria' ? '#ffcf6b' : current.id === 'bastion' ? '#ffb547' : c, 0.008, 0.15);
    if (current.id === 'duelo' && !isTV) audio.play('laser');
    return;
  }
  if (f.k === 'teleport') {
    engine.fx.burst(f.a, '#b45cff', { count: 25, speed: 1, size: 0.04, gravity: 0.5 });
    engine.fx.burst(f.b, '#b45cff', { count: 25, speed: 1, size: 0.04, gravity: -0.5 });
    audio.play('respawn');
    return;
  }
  if (f.k === 'announce') {
    engine.showBanner(f.text, '#ffffff', f.big ? 2.4 : 2.2, !!f.big);
    if (f.sfx) audio.play(f.sfx);
    return;
  }
  if (f.k === 'results') {
    results = f;
    if (f.sfx) audio.play(f.sfx);
    const winners = f.ranking.filter((r, i) => (f.winnerTeam != null && f.winnerTeam >= 0 ? r.team === f.winnerTeam : i === 0));
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        const p = [(Math.random() - 0.5) * 2, 1.8 + Math.random() * 0.5, (Math.random() - 0.5) * 4];
        engine.fx.burst(p, '#ffd23f', { count: 60, speed: 2.5, size: 0.045, gravity: -1.2, colors: ['#ff5fa2', '#ffd23f', '#4cc9ff', '#5dff9b', '#ffffff'] });
        audio.play('pop', { note: i * 2 });
      }, i * 280);
    }
    if (winners.some((w) => w.id === headsetId)) engine.haptic(1, 400);
    return;
  }
  current.inst?.onFx?.(f);
}

// ---------- marcador lateral (TV) ----------
function drawScoreboard(s) {
  const sb = engine.scoreboard;
  if (!sb) return;
  sb.visible = s.ph !== 'results';
  const list = [...s.pl].sort((a, b) => b.s - a.s);
  sb.draw(JSON.stringify(list.map((p) => [p.n, p.s, p.t, p.dn])), (c, w, h) => {
    roundRect(c, 6, 6, w - 12, h - 12, 36, 'rgba(8,10,28,0.7)');
    text(c, 'JUGADORES', w / 2, 56, 40, '#9fb3ff');
    list.slice(0, 6).forEach((p, i) => {
      const y = 130 + i * 70;
      const col = current.id === 'pintura' || current.id === 'duelo' ? colors[p.t % colors.length] : '#ffffff';
      text(c, `${i + 1}. ${p.n}`, 30, y, 38, p.dn ? '#777' : col, 'left', 700);
      text(c, String(p.s), w - 30, y, 40, '#ffd23f', 'right');
    });
  });
}

// ---------- pantallas de intro y resultados ----------
function drawIntro(s, me) {
  const def = current.def;
  const key = `${def.id}|${s.it}|${me && me.t}`;
  if (key === introKey) return;
  introKey = key;
  engine.hudCenter.visible = true;
  engine.hudCenter.draw(key, (c, w, h) => {
    roundRect(c, 6, 6, w - 12, h - 12, 50, 'rgba(8,10,28,0.82)');
    text(c, def.title, w / 2, 90, 80, '#ffffff');
    if (def.age) {
      roundRect(c, w / 2 - 80, 145, 160, 54, 27, '#ff3d81');
      text(c, def.age, w / 2, 172, 38, '#fff');
    }
    const lines = [...(def.instructions || [])];
    if (gameOptions.gore && !lines.some((l) => l.includes('+18'))) lines[3] = 'Modo +18: sangre y violencia gráfica activadas';
    lines.forEach((l, i) => text(c, l, w / 2, 245 + i * 58, 38, i === 3 ? (gameOptions.gore ? '#ff5555' : '#ffb547') : '#e8f3ff', 'center', 600));
    const realTeams = new Set(s.pl.map((p) => p.t)).size > 1;
    if (teamMode === 'teams' && realTeams && me) {
      text(c, `Tu equipo: ${TEAM_NAMES[me.t]}`, w / 2, h - 150, 52, colors[me.t]);
    } else if (teamMode === 'teams' && def.id === 'pintura') {
      text(c, '¡Tú contra Gotín!', w / 2, h - 150, 48, colors[0]);
    } else if (teamMode === 'ffa') {
      text(c, `Cada quien por su cuenta · ${s.pl.length} jugadores`, w / 2, h - 150, 44, '#ff9df5');
    } else {
      text(c, '¡Todos juntos en equipo!', w / 2, h - 150, 44, '#7dffb0');
    }
    text(c, s.it > 0 ? String(s.it) : '¡YA!', w / 2, h - 70, 90, '#ffd23f');
  });
}

function drawResults(s) {
  const f = results;
  const key = 'res' + current.id + JSON.stringify(f.ranking);
  engine.hudCenter.visible = true;
  engine.hudCenter.draw(key, (c, w, h) => {
    roundRect(c, 6, 6, w - 12, h - 12, 50, 'rgba(8,10,28,0.85)');
    text(c, 'RESULTADOS', w / 2, 60, 44, '#9fb3ff');
    text(c, f.title || '', w / 2, 130, 64, '#ffd23f');
    let y = 220;
    if (f.stars != null) {
      for (let i = 0; i < 3; i++) star(c, w / 2 - 110 + i * 110, y, 46, i < f.stars);
      y += 80;
    }
    f.ranking.slice(0, 4).forEach((r, i) => {
      const isMe = r.id === headsetId;
      const col = current.id === 'pintura' || f.teamScores ? colors[r.team] : '#ffffff';
      roundRect(c, 120, y - 34, w - 240, 68, 20, isMe ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)');
      text(c, `${i + 1}. ${r.name}${r.bot ? ' (bot)' : ''}`, 150, y, 42, col, 'left', 700);
      text(c, `${r.acc}% puntería`, w * 0.6, y, 28, '#aab', 'center', 600);
      text(c, `${r.score}`, w - 150, y, 46, '#ffd23f', 'right');
      y += 80;
    });
  });
}

// ---------- red ----------
const net = new Net(
  isTV ? '/ws/spectator' : `/ws/headset?id=${encodeURIComponent(headsetId)}${headsetKey ? `&key=${encodeURIComponent(headsetKey)}` : ''}`,
  onMessage,
  (ok) => {
    $('#status').textContent = ok ? 'Conectado a la arena ✓' : 'Sin conexión con el servidor, reintentando…';
    if (ok && !isTV) net.send({ type: 'hello', name: headsetId, battery: null });
  }
);

engine.onAction = (a) => {
  if (!paused) current.inst?.onAction?.(a);
};

engine.onFrame = (dt, t) => {
  current.inst?.update?.(dt, t);
  if (lastSnap && current.id !== 'lobby') engine.updateAvatars(lastSnap.pl, headsetId, colors, dt);
};

setGame('lobby');

// ---------- pantalla de inicio ----------
$('#who').textContent = isTV ? 'Pantalla de público (TV)' : `${headsetId} · ${engine.device}${engine.lowSpec ? ' (calidad baja)' : ''}`;
$('#optId').value = headsetId;
$('#optVR').checked = !!engine.settings.vr;
$('#optLeft').checked = !!engine.settings.leftHanded;
$('#optQuality').value = engine.settings.quality || 'auto';
$('#optSave').onclick = () => {
  engine.settings.vr = $('#optVR').checked;
  engine.settings.leftHanded = $('#optLeft').checked;
  engine.settings.quality = $('#optQuality').value;
  engine.saveSettings();
  const id = $('#optId').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (id && id !== headsetId) {
    localStorage.setItem('arenaHeadsetId', id);
  }
  location.reload();
};

async function setupEntry() {
  if (params.get('emulate')) {
    // Emulador de Quest para probar WebXR sin visor (IWER de Meta).
    const { XRDevice, metaQuest3 } = await import('/vendor/iwer/iwer.module.js');
    const dev = new XRDevice(metaQuest3);
    dev.installRuntime({ forceInstall: true });
    window.__xrDevice = dev;
  }
  if (isTV) {
    $('#enterXR').hidden = true;
    $('#enterDesktop').textContent = 'Iniciar pantalla de TV';
    $('#hint').textContent = 'Muestra el juego en vivo y el ranking del día para la gente que espera.';
  } else if (navigator.xr) {
    const ar = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    const vr = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
    if (ar || vr) {
      $('#enterXR').hidden = false;
      $('#hint').textContent = ar ? 'Realidad mixta disponible: verás la habitación real.' : 'Modo VR.';
    }
  } else if (!window.isSecureContext) {
    $('#hint').textContent = 'Para entrar en VR abre esta página con https:// (puerto 8443).';
  }
  if (params.has('desktop') || (isTV && params.has('auto'))) start(isTV ? 'tv' : 'desktop');
}

async function start(kind) {
  audio.unlock();
  try {
    if (kind === 'xr') await engine.startXR();
    else if (kind === 'tv') engine.startSpectator();
    else engine.startDesktop();
    $('#overlay').classList.add('hidden');
  } catch (e) {
    $('#hint').textContent = 'No se pudo iniciar: ' + e.message;
  }
}

// Si el Quest cerró la sesión VR (visor quitado, reposo, botón Meta), vuelve a la pantalla
// de inicio con un botón grande para regresar al mismo juego, sin recargar la página.
engine.onXREnd = () => {
  $('#overlay').classList.remove('hidden');
  $('#enterXR').hidden = false;
  $('#enterXR').textContent = 'Volver al juego';
  $('#hint').textContent = paused ? 'La sesión está en pausa. Entra y espera a que el operador la reanude.' : 'Saliste de la realidad virtual. Toca para volver al juego.';
};
$('#enterXR').onclick = () => start('xr');
$('#enterDesktop').onclick = () => start(isTV ? 'tv' : 'desktop');
setupEntry();

// Acceso para pruebas automatizadas
window.__arena = { engine, stats, get current() { return current; }, get snap() { return lastSnap; }, THREE };
