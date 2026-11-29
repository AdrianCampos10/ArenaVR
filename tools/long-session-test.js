// Sesión de 1 hora: cada juego corre 60 minutos simulados con 4 bots.
// Verifica que no se acumulen entidades ni crezca el tamaño de los mensajes.
const { catalog, createRoom } = require('../server/games');
let fails = 0;
for (const g of catalog) {
  let maxEnts = 0;
  let maxSnap = 0;
  let count = 0;
  const room = createRoom({ gameId: g.id, players: [], duration: 3600, arena: { w: 2.5, l: 5 }, bots: 4, seed: 5, options: { gore: true, theme: 'mixto' }, send: (to, m) => {
    if (m.type === 'g' && ++count % 30 === 0) maxSnap = Math.max(maxSnap, JSON.stringify(m).length);
  } });
  const t0 = Date.now();
  for (let t = 0; t < 3600; t += 1 / 30) {
    room.tick(1 / 30);
    if (room.ents.size > maxEnts) maxEnts = room.ents.size;
  }
  const ok = maxEnts <= 40 && maxSnap < 8000;
  if (!ok) fails++;
  console.log(`${ok ? '✓' : '✗'} ${g.id.padEnd(11)} 60 min: máx ${maxEnts} entidades, snapshot máx ${(maxSnap / 1024).toFixed(1)} KB, simulado en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
process.exit(fails ? 1 : 0);
