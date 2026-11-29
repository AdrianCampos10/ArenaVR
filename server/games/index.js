// Registro de juegos y fábrica de salas.
const { Room } = require('./room');

const modules = [require('./bubbles'), require('./paint'), require('./gallery'), require('./robots'), require('./duel'), require('./bastion'), require('./nova'), require('./infestacion')];
const byId = Object.fromEntries(modules.map((m) => [m.id, m]));

// Entrada del catálogo que usa el panel del operador.
const catalog = modules.map((m) => ({
  id: m.id,
  name: m.name,
  scene: m.id,
  client: 'web',
  minAge: m.minAge,
  description: m.description,
  minPlayers: m.minPlayers,
  maxPlayers: m.maxPlayers,
  themed: !!m.themed,
}));

function createRoom({ gameId, players, duration, arena, send, bots, seed, options }) {
  const mod = byId[gameId];
  if (!mod) return null;
  const autoBots = bots != null ? bots : mod.autoBots ? mod.autoBots(players.length) : players.length === 1 && mod.botsWhenAlone ? mod.botsWhenAlone : 0;
  return new Room({ gameModule: mod, players, duration, arena, send, bots: autoBots, seed, options });
}

module.exports = { catalog, createRoom, byId };
