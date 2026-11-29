// Prueba del camino WebXR real con el emulador de Quest 3 (IWER):
// entra en XR, calibra con los 2 marcadores (botón B) y dispara con el gatillo.
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { chromium } = require('playwright');

const out = process.argv[2] || path.join(os.tmpdir(), 'arena-shots');
const game = process.argv[3] || 'robots';
fs.mkdirSync(out, { recursive: true });
process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'arena-db-')), 'db.json');
process.env.PORT = process.env.TEST_PORT || '18093';
process.env.NO_HTTPS = '1';
const { server } = require('../server/index.js');
const base = 'http://localhost:' + process.env.PORT;
const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) => r.json());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const xr = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  xr.on('pageerror', (e) => errors.push('XR: ' + e.message));
  xr.on('console', (m) => m.type() === 'error' && errors.push('XR: ' + m.text()));
  await xr.goto(`${base}/play/?id=X1&emulate=1&shot=1`);
  await xr.waitForSelector('#enterXR:not([hidden])', { timeout: 15000 });
  await xr.click('#enterXR');
  await wait(1500);
  const mode = await xr.evaluate(() => ({ mode: __arena.engine.mode, passthrough: __arena.engine.passthrough, gun: !!__arena.engine.gunCtrl, off: !!__arena.engine.offCtrl }));
  console.log('Sesión XR:', JSON.stringify(mode));
  assert.strictEqual(mode.mode, 'xr');
  assert.ok(mode.gun, 'el control derecho debe tener el blaster');

  // Calibración: mueve el control para que la punta toque el marcador 1 y luego el 2.
  // El origen del emulador está desplazado y girado 90° para comprobar que la calibración lo corrige.
  const touch = async (x, z) => {
    await xr.evaluate(([x, z]) => {
      const dev = window.__xrDevice;
      const c = dev.controllers.right;
      c.position.set(x, 0.12, z);
      c.quaternion.set(0, 0, 0, 1);
    }, [x, z]);
    await wait(300);
    // corrige el offset de la punta para que quede exactamente sobre el marcador
    await xr.evaluate(([x, z]) => {
      const e = __arena.engine;
      const tip = e.blaster.localToWorld(e.blaster.userData.muzzle.clone());
      const c = window.__xrDevice.controllers.right;
      c.position.set(x + (x - tip.x), 0.12, z + (z - tip.z));
    }, [x, z]);
    await wait(300);
    await xr.evaluate(() => window.__xrDevice.controllers.right.updateButtonValue('b-button', 1));
    await wait(200);
    await xr.evaluate(() => window.__xrDevice.controllers.right.updateButtonValue('b-button', 0));
    await wait(200);
  };
  // Marcador 1 en (0.5, -0.3) del espacio local, marcador 2 a 1 m en dirección +X local.
  await touch(0.5, -0.3);
  await touch(1.5, -0.3);
  const cal = await xr.evaluate(() => __arena.engine.cal);
  console.log('Calibración:', JSON.stringify(cal));
  assert.ok(cal && Math.abs(cal.x - 0.5) < 0.03 && Math.abs(cal.z + 0.3) < 0.03, 'origen calibrado en el marcador 1');
  assert.ok(Math.abs(cal.yaw - Math.PI / 2) < 0.05, 'el eje Z de la arena debe apuntar hacia el marcador 2');
  await xr.screenshot({ path: path.join(out, 'xr-0-lobby.png') });

  // Segundo jugador en escritorio
  const p2 = await browser.newPage({ viewport: { width: 800, height: 500 } });
  p2.on('pageerror', (e) => errors.push('P2: ' + e.message));
  await p2.goto(`${base}/play/?id=P2&desktop=1`);
  await wait(800);
  const sess = await post('/api/sessions', { customer: 'XR', headsetIds: ['X1', 'P2'], names: { X1: 'Quest', P2: 'Compu' }, playlist: [{ gameId: game, minutes: 0.6 }] });
  await post(`/api/sessions/${sess.id}/start`);
  await wait(8500);
  // Cabeza en el centro de la arena, apuntando hacia +Z de la arena (= +X local) y disparando
  await xr.evaluate(() => {
    const dev = window.__xrDevice;
    dev.position.set(0.5, 1.6, -0.3);
    const q = new __arena.THREE.Quaternion().setFromAxisAngle(new __arena.THREE.Vector3(0, 1, 0), -Math.PI / 2);
    dev.quaternion.set(q.x, q.y, q.z, q.w);
    const c = dev.controllers.right;
    c.position.set(0.7, 1.35, -0.15);
    const qc = q.clone().multiply(new __arena.THREE.Quaternion().setFromAxisAngle(new __arena.THREE.Vector3(1, 0, 0), 0.35));
    c.quaternion.set(qc.x, qc.y, qc.z, qc.w);
    c.updateButtonValue('trigger', 1);
  });
  await wait(4000);
  await xr.screenshot({ path: path.join(out, `xr-1-${game}.png`) });
  const shotsSeen = await p2.evaluate(() => __arena.stats.shotsBy.X1 || 0);
  const head = await p2.evaluate(() => __arena.snap && __arena.snap.pl.find((p) => p.i === 'X1').h);
  console.log('Disparos de X1 vistos por P2:', shotsSeen, '· cabeza de X1 en coords de arena:', JSON.stringify(head));
  assert.ok(shotsSeen > 5, 'los disparos del Quest deben llegar al servidor y a los demás');
  assert.ok(head && Math.abs(head[0]) < 0.05 && Math.abs(head[2]) < 0.05, 'la cabeza debe estar en el centro de la arena tras calibrar');
  await xr.evaluate(() => window.__xrDevice.controllers.right.updateButtonValue('trigger', 0));
  if (game === 'bastion') {
    const me = () => xr.evaluate(() => __arena.snap.pl.find((p) => p.i === 'X1'));
    const press = async (hand, btn) => {
      await xr.evaluate(([h, b]) => window.__xrDevice.controllers[h].updateButtonValue(b, 1), [hand, btn]);
      await wait(250);
      await xr.evaluate(([h, b]) => window.__xrDevice.controllers[h].updateButtonValue(b, 0), [hand, btn]);
      await wait(400);
    };
    const before = await me();
    await press('right', 'a-button');
    const afterA = await me();
    console.log('Botón A: arma', before.w, '→', afterA.w);
    assert.notStrictEqual(afterA.w, before.w, 'A debe cambiar de arma');
    await press('left', 'trigger');
    const afterG = await me();
    console.log('Gatillo izquierdo: granadas', before.gr, '→', afterG.gr);
    assert.ok(afterG.gr < before.gr, 'el gatillo izquierdo debe lanzar una granada');
    // Recarga física: acercar la mano izquierda al blaster
    await xr.evaluate(() => {
      const d = window.__xrDevice;
      d.controllers.right.updateButtonValue('trigger', 1);
    });
    await wait(1200);
    await xr.evaluate(() => window.__xrDevice.controllers.right.updateButtonValue('trigger', 0));
    const spent = await me();
    await xr.evaluate(() => {
      const d = window.__xrDevice;
      const r = d.controllers.right.position;
      d.controllers.left.position.set(r.x, r.y, r.z);
    });
    await wait(300);
    const rl = await me();
    console.log('Golpe al blaster: munición', spent.am, '/', spent.mg, '· recargando =', rl.rl);
    assert.ok(rl.rl === 1 || rl.am === rl.mg, 'acercar la mano al blaster debe recargar');
  }
  console.log('Errores:', errors.length ? errors.join('\n') : 'ninguno');
  console.log('OK: camino WebXR verificado');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error('FALLÓ:', e.message);
  process.exit(1);
});
