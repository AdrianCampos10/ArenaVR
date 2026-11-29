// Protecciones del modo +18: ajuste global, confirmación por sesión y TV sin la partida.
const path = require('path');
const os = require('os');
const fs = require('fs');
const assert = require('assert');
process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'arena-adult-')), 'db.json');
process.env.PORT = '18140';
process.env.NO_HTTPS = '1';
const WebSocket = require('ws');
const { server } = require('../server/index.js');
const base = 'http://localhost:18140';
const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then(async (r) => ({ status: r.status, data: await r.json() }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  const q = new WebSocket('ws://localhost:18140/ws/headset?id=A1');
  const qmsgs = [];
  q.on('message', (m) => qmsgs.push(JSON.parse(m)));
  const tv = new WebSocket('ws://localhost:18140/ws/spectator');
  const tvMsgs = [];
  tv.on('message', (m) => tvMsgs.push(JSON.parse(m)));
  await wait(400);
  const body = { customer: 'Adultos', headsetIds: ['A1'], playlist: [{ gameId: 'infestacion', minutes: 1 }] };

  let r = await post('/api/sessions', body);
  assert.strictEqual(r.status, 400, 'sin modo adulto no se puede elegir un juego +18');
  r = await post('/api/sessions', { ...body, adult: true, ageConfirmed: true });
  assert.strictEqual(r.status, 400, 'si el ajuste global está apagado, se rechaza');
  assert.match(r.data.error, /deshabilitado/);
  await post('/api/settings', { adultContent: true });
  r = await post('/api/sessions', { ...body, adult: true });
  assert.strictEqual(r.status, 400, 'sin confirmar identificación, se rechaza');
  r = await post('/api/sessions', { ...body, adult: true, ageConfirmed: true });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  await post(`/api/sessions/${r.data.id}/start`);
  await wait(3000);
  const ginit = qmsgs.find((m) => m.type === 'ginit');
  assert.ok(ginit && ginit.options.gore === true, 'el visor recibe el juego con gore activado');
  assert.ok(qmsgs.some((m) => m.type === 'g'), 'el visor recibe la partida');
  assert.ok(!tvMsgs.some((m) => m.type === 'g' || m.type === 'ginit' || m.type === 'fx'), 'la TV no debe recibir la partida +18');
  const tvInfo = tvMsgs.filter((m) => m.type === 'tv').pop();
  assert.ok(tvInfo && tvInfo.hideGame === true, 'la TV sabe que debe ocultar la partida');
  console.log('OK: protecciones +18 verificadas');
  process.exit(0);
})().catch((e) => {
  console.error('FALLÓ:', e.message);
  process.exit(1);
});
