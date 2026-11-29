// Prueba visual: abre jugadores en modo escritorio + TV, juega con puntería automática
// y guarda capturas de cada fase. Uso: node tools/visual-test.js <juego> [jugadores] [carpeta]
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');

const game = process.argv[2] || 'burbujas';
const nPlayers = Number(process.argv[3] || 2);
const out = process.argv[4] || path.join(os.tmpdir(), 'arena-shots');
fs.mkdirSync(out, { recursive: true });
process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'arena-db-')), 'db.json');
process.env.PORT = process.env.TEST_PORT || '18090';
process.env.NO_HTTPS = '1';
const { server } = require('../server/index.js');
const base = 'http://localhost:' + process.env.PORT;
const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) => r.json());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Puntería automática en el navegador: apunta a la entidad más cercana y dispara.
const autoAim = () => {
  const a = window.__arena;
  if (!a || window.__aimTimer) return;
  window.__aimTimer = setInterval(() => {
    const s = a.snap;
    const e = a.engine;
    if (!s || s.ph !== 'play') return (e.triggerHeld = false);
    const cam = e.camera.position;
    let targets = s.ents.filter((x) => x.k !== 'pw' && x.s !== 'friend' && !(x.a < 0.3)).map((x) => x.p);
    if (s.g === 'pintura') {
      const tiles = a.current.inst && a.current.inst.__tiles;
    }
    const myId = new URLSearchParams(location.search).get('id');
    const me = s.pl.find((p) => p.i === myId);
    if (s.g === 'infestacion') targets = s.ents.filter((x) => x.k === 'mo').map((x) => [x.p[0], x.s === 'corredor' ? 0.5 : x.s === 'bruto' ? 1.6 : 1.3, x.p[2]]);
    if (s.g === 'bastion') targets = s.ents.filter((x) => x.k === 'en' && x.s !== 'aliado' && x.st === 'expose').map((x) => [x.p[0], x.hd - 0.35, x.p[2]]);
    if (s.g === 'nova') targets = s.pl.filter((p) => me && p.t !== me.t && !p.dn).map((p) => [p.h[0], p.h[1] - 0.4, p.h[2]]);
    if (s.g === 'duelo') targets = s.pl.filter((p) => p.i !== new URLSearchParams(location.search).get('id') && !p.dn).map((p) => [p.h[0], p.h[1] - 0.4, p.h[2]]);
    if (s.g === 'pintura' && Math.random() < 0.6) targets = [[(Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.5, Math.random() < 0.5 ? -2.5 : 2.5]];
    if (!targets.length) return (e.triggerHeld = false);
    targets.sort((p, q) => Math.hypot(p[0] - cam.x, p[2] - cam.z) - Math.hypot(q[0] - cam.x, q[2] - cam.z));
    const t = targets[Math.floor(Math.random() * Math.min(2, targets.length))];
    const dx = t[0] - cam.x, dy = t[1] - cam.y, dz = t[2] - cam.z;
    e.yaw = Math.atan2(-dx, -dz);
    e.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    e.triggerHeld = true;
  }, 350);
};

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const pages = [];
  for (let i = 1; i <= nPlayers; i++) {
    const p = await browser.newPage({ viewport: { width: 960, height: 600 } });
    p.on('pageerror', (e) => errors.push(`P${i}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errors.push(`P${i}: ${m.text()}`));
    await p.goto(`${base}/play/?id=P${i}&desktop=1&shot=1`);
    pages.push(p);
  }
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  tv.on('pageerror', (e) => errors.push(`TV: ${e.message}`));
  await tv.goto(`${base}/tv?auto=1&shot=1`);
  await wait(1500);
  await pages[0].screenshot({ path: path.join(out, `${game}-0-lobby.png`) });

  const names = { P1: 'Ana', P2: 'Leo', P3: 'Sofi', P4: 'Max' };
  if (process.env.ADULT) await post('/api/settings', { adultContent: true });
  const sess = await post('/api/sessions', {
    adult: !!process.env.ADULT, ageConfirmed: !!process.env.ADULT, customer: 'Prueba', headsetIds: pages.map((_, i) => `P${i + 1}`), names, playlist: [{ gameId: game, minutes: 1 }], theme: process.env.THEME || 'robots', mode: process.env.MODE || 'rotar' });
  if (sess.error) throw new Error(sess.error);
  await post(`/api/sessions/${sess.id}/start`);
  for (const p of pages) await p.evaluate(autoAim);
  await wait(3500);
  await pages[0].screenshot({ path: path.join(out, `${game}-1-intro.png`) });
  await wait(10000);
  await pages[0].screenshot({ path: path.join(out, `${game}-2-play.png`) });
  if (pages[1]) await pages[1].screenshot({ path: path.join(out, `${game}-2-play-p2.png`) });
  await tv.screenshot({ path: path.join(out, `${game}-2-tv.png`) });
  await wait(20000);
  await pages[0].screenshot({ path: path.join(out, `${game}-3-play.png`) });
  await wait(20000);
  await pages[0].screenshot({ path: path.join(out, `${game}-4-results.png`) });
  const st = await fetch(base + '/api/state').then((r) => r.json());
  console.log('Ranking:', JSON.stringify(st.leaderboard[game]));
  console.log('Errores:', errors.length ? errors.slice(0, 10).join('\n') : 'ninguno');
  await browser.close();
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
