// Simula cada juego completo con bots (sin red) y valida reglas básicas.
const assert = require('assert');
const { catalog, createRoom } = require('../server/games');

let failures = 0;
for (const g of catalog) {
  for (const humans of [1, 2, 4]) {
    const msgs = [];
    const players = Array.from({ length: humans }, (_, i) => ({ id: `Q${i + 1}`, name: `Jugador ${i + 1}` }));
    // Todos los "humanos" se reemplazan por bots para la simulación.
    const room = createRoom({ gameId: g.id, players: [], duration: 120, arena: { w: 2.5, l: 5 }, send: (to, m) => msgs.push(m), bots: g.id === 'duelo' && humans === 1 ? 3 : humans, seed: 42 });
    try {
      let maxEnts = 0;
      let maxSnap = 0;
      for (let t = 0; t < 120; t += 1 / 30) {
        room.tick(1 / 30);
        maxEnts = Math.max(maxEnts, room.ents.size);
      }
      const snaps = msgs.filter((m) => m.type === 'g');
      snaps.forEach((s) => (maxSnap = Math.max(maxSnap, JSON.stringify(s).length)));
      const fx = msgs.filter((m) => m.type === 'fx');
      const kinds = {};
      fx.forEach((f) => (kinds[f.k] = (kinds[f.k] || 0) + 1));
      const res = fx.find((f) => f.k === 'results');
      assert.ok(res, 'debe emitir resultados');
      if (!res) throw new Error('sin resultados');
      const scores = [...room.players.values()].map((p) => `${p.name}:${p.score}`).join(' ');
      assert.ok([...room.players.values()].some((p) => p.score > 0), 'algún bot debe puntuar');
      assert.ok(maxEnts < 80, 'demasiadas entidades');
      console.log(`✓ ${g.id.padEnd(9)} bots=${humans} ents<=${maxEnts} snap<=${(maxSnap / 1024).toFixed(1)}KB "${res.title}" ${scores}`);
      console.log('   fx:', JSON.stringify(kinds));
    } catch (e) {
      failures++;
      console.log(`✗ ${g.id} bots=${humans}: ${e.stack}`);
    }
  }
}
// Seguridad: los bots (hologramas) nunca se acercan a menos de 0.8 m de una persona real.
{
  const room = createRoom({ gameId: 'duelo', players: [{ id: 'H1', name: 'Humano' }], duration: 120, arena: { w: 2.5, l: 5 }, send: () => {}, seed: 7 });
  const human = room.players.get('H1');
  let minD = Infinity;
  for (let t = 0; t < 120; t += 1 / 30) {
    // la persona camina de un lado a otro de la arena
    human.head = [Math.sin(t * 0.3) * 0.8, 1.7, Math.sin(t * 0.17) * 2];
    room.tick(1 / 30);
    if (room.phase !== 'play') continue;
    for (const b of room.players.values()) if (b.bot) minD = Math.min(minD, Math.hypot(b.head[0] - human.head[0], b.head[2] - human.head[2]));
  }
  if (minD < 0.8) {
    failures++;
    console.log(`✗ bots demasiado cerca de la persona: ${minD.toFixed(2)} m`);
  } else console.log(`✓ bots respetan distancia a personas (mínimo ${minD.toFixed(2)} m)`);
}
process.exit(failures ? 1 : 0);
