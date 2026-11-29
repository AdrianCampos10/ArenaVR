// Persistencia simple en un archivo JSON (suficiente para un local con 1 arena).
const fs = require('fs');
const path = require('path');

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'db.json');

const DEFAULTS = {
  settings: {
    arenaName: 'Arena VR',
    arenaWidthM: 2.5,
    arenaLengthM: 5,
    m2PerPlayer: 3, // espacio mínimo recomendado por jugador
    currency: 'MXN',
    pricePerMinute: 5, // por jugador
    lobbyMinutes: 1, // pausa entre juegos de la playlist
    warnSecondsBefore: 60,
  },
  games: [
    { id: 'laser-tag', name: 'Laser Tag MR', scene: 'LaserTag', minPlayers: 2, maxPlayers: 4 },
    { id: 'zombies', name: 'Zombies Coop', scene: 'Zombies', minPlayers: 1, maxPlayers: 4 },
    { id: 'party', name: 'Party Minijuegos', scene: 'Party', minPlayers: 2, maxPlayers: 4 },
  ],
  sessions: [],
};

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return {
      settings: { ...DEFAULTS.settings, ...raw.settings },
      games: raw.games || DEFAULTS.games,
      sessions: raw.sessions || [],
    };
  } catch {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
}

let saveTimer = null;
function save(db) {
  // Agrupa escrituras para no escribir el disco cada segundo.
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  }, 300);
}

module.exports = { load, save, DATA_FILE };
