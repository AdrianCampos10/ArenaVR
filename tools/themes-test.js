// Simula Operación Bastión y Escudo Nova con cada apariencia y modo.
const assert = require('assert');
const { createRoom } = require('../server/games');

let fails = 0;
const run = (gameId, options, bots, check) => {
  const msgs = [];
  const room = createRoom({ gameId, players: [], duration: 150, arena: { w: 2.5, l: 5 }, send: (to, m) => msgs.push(m), bots, seed: 11, options });
  // Los bots necesitan "manos" para desactivar bombas / tomar banderas
  try {
    for (let t = 0; t < 150; t += 1 / 30) room.tick(1 / 30);
    const fx = {};
    msgs.filter((m) => m.type === 'fx').forEach((f) => (fx[f.k] = (fx[f.k] || 0) + 1));
    const res = msgs.find((m) => m.k === 'results');
    const snap = msgs.filter((m) => m.type === 'g').pop();
    check({ room, fx, res, snap });
    console.log(`✓ ${gameId} ${JSON.stringify(options)} "${res.title}" fx=${JSON.stringify(fx)}`);
  } catch (e) {
    fails++;
    console.log(`✗ ${gameId} ${JSON.stringify(options)}: ${e.stack}`);
  }
};

for (const theme of ['robots', 'humanos', 'mixto']) {
  run('bastion', { theme }, 2, ({ fx, snap, res }) => {
    assert.ok(fx.enDown > 3, 'los bots deben derribar enemigos');
    assert.ok(fx.enFire > 3, 'los enemigos deben disparar');
    const skins = new Set(snap.ents.filter((e) => e.k === 'en').map((e) => e.sk));
    if (theme === 'humanos') assert.ok(!skins.has('r'));
    if (theme === 'robots') assert.ok(!skins.has('h'));
    assert.ok(res.wave >= 2, 'debe avanzar de oleada');
  });
}
for (const mode of ['eliminacion', 'colina', 'bandera']) {
  for (const theme of ['robots', 'mixto']) {
    run('nova', { theme, mode }, 4, ({ fx, res, room }) => {
      assert.ok(fx.tag > 2 || fx.nHit > 5, 'debe haber combate');
      assert.ok(res.teamScores, 'debe haber puntaje por equipo');
      if (mode !== 'bandera') assert.ok(res.teamScores[0] + res.teamScores[1] > 0, 'algún equipo debe puntuar');
      const skins = new Set([...room.players.values()].map((p) => p.sk));
      if (theme === 'robots') assert.deepStrictEqual([...skins], ['r']);
    });
  }
}
process.exit(fails ? 1 : 0);
