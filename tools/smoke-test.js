// Prueba de extremo a extremo: levanta el servidor, conecta 2 visores falsos,
// crea una sesión corta y verifica que lanza juego -> lobby -> juego -> fin.
const path = require('path');
const os = require('os');
const fs = require('fs');
const assert = require('assert');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-'));
process.env.DATA_FILE = path.join(tmp, 'db.json');
process.env.PORT = '18080';
process.env.NO_HTTPS = '1';
const WebSocket = require('ws');
const { server } = require('../server/index.js');

const base = 'http://localhost:18080';
const post = (url, body) =>
  fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(async (r) => ({ status: r.status, data: await r.json() }));

function headset(id) {
  const msgs = [];
  const ws = new WebSocket(`ws://localhost:18080/ws/headset?id=${id}`);
  ws.on('message', (raw) => msgs.push(JSON.parse(raw)));
  return new Promise((res) => ws.on('open', () => res({ ws, msgs })));
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  await post('/api/settings', { lobbyMinutes: 0.05, warnSecondsBefore: 2 }); // lobby de 3 s
  const a = await headset('Q1');
  const b = await headset('Q2');
  await wait(200);

  // Capacidad: 2.5 x 5 / 3 = 4 jugadores
  let r = await post('/api/sessions', { customer: 'X', players: 5, playlist: [{ gameId: 'robots', minutes: 1 }] });
  assert.strictEqual(r.status, 400, 'debe rechazar más jugadores que la capacidad');

  r = await post('/api/sessions', {
    customer: 'Prueba',
    headsetIds: ['Q1', 'Q2'],
    playlist: [
      { gameId: 'burbujas', minutes: 0.05 },
      { gameId: 'pintura', minutes: 0.05 },
    ],
  });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  const id = r.data.id;
  assert.strictEqual(r.data.price, 0.1 * 5 * 2, 'precio = minutos * precio/min * jugadores');

  r = await post(`/api/sessions/${id}/start`);
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  r = await post('/api/sessions', { customer: 'Y', headsetIds: ['Q1'], playlist: [{ gameId: 'robots', minutes: 1 }] });
  r = await post(`/api/sessions/${r.data.id}/start`);
  assert.strictEqual(r.status, 409, 'no deben correr dos sesiones a la vez en la arena');

  await wait(11000);
  const types = a.msgs.map((m) => m.type).filter((t) => t !== 'time');
  console.log('Mensajes al visor Q1:', types.join(' -> '));
  const launches = a.msgs.filter((m) => m.type === 'launch').map((m) => m.gameId);
  assert.deepStrictEqual(launches, ['burbujas', 'pintura']);
  assert.ok(types.includes('lobby'), 'debe haber lobby entre juegos');
  assert.ok(types.includes('warn'), 'debe avisar antes del final');
  assert.strictEqual(types[types.length - 1], 'end', 'debe terminar la sesión');
  assert.ok(b.msgs.some((m) => m.type === 'end'));

  const rep = await fetch(base + '/api/reports').then((x) => x.json());
  assert.strictEqual(rep.sessions, 2);
  r = await post(`/api/sessions/${id}/pay`, { paymentMethod: 'tarjeta' });
  const rep2 = await fetch(base + '/api/reports').then((x) => x.json());
  assert.strictEqual(rep2.revenue, 1);

  console.log('OK: todas las pruebas pasaron');
  a.ws.close();
  b.ws.close();
  process.exit(0);
})().catch((e) => {
  console.error('FALLÓ:', e.message);
  process.exit(1);
});
