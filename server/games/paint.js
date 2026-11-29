// GUERRA DE PINTURA (6+ años, equipos)
// Las paredes de la arena se llenan de azulejos. Dispara pintura para pintarlos
// de tu color. "Gotín", un duende gris, va limpiando la pintura: dispárale para
// hacerlo explotar en tu color. Gana el equipo con más pared pintada.
const V = require('./vec');

const TILE = 0.42;

function buildTiles(arena) {
  const tiles = [];
  const rows = 4;
  const y0 = 0.45;
  const add = (wall, cols, along, fixed, nx, nz, dirAxis) => {
    const span = cols * TILE;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const a = -span / 2 + TILE * (c + 0.5);
        const y = y0 + TILE * (r + 0.5);
        const p = dirAxis === 'z' ? [fixed, y, a] : [a, y, fixed];
        tiles.push({ wall, c, r, p, n: [nx, 0, nz] });
      }
    }
  };
  const hw = arena.w / 2;
  const hl = arena.l / 2;
  const sideCols = Math.floor((arena.l - 0.3) / TILE);
  const endCols = Math.floor((arena.w - 0.3) / TILE);
  add(0, sideCols, 'z', -hw, 1, 0, 'z'); // pared izquierda, mira hacia +x
  add(1, sideCols, 'z', hw, -1, 0, 'z');
  add(2, endCols, 'x', -hl, 0, 1, 'x');
  add(3, endCols, 'x', hl, 0, -1, 'x');
  return { tiles, sideCols, endCols, rows };
}

module.exports = {
  id: 'pintura',
  name: 'Guerra de Pintura',
  minAge: 6,
  description: 'Dos equipos pintan las paredes de su color. Cuidado con Gotín, el duende que limpia.',
  minPlayers: 1,
  maxPlayers: 4,
  buildTiles,
  create(room) {
    const { tiles } = buildTiles(room.arena);
    const owner = new Array(tiles.length).fill(-1); // -1 nadie, 0/1 equipos, 9 = gris
    let goblin = null;
    let balloonAcc = 0;
    const solo = room.players.size === 1;

    // Intersección rayo-pared: devuelve { t, idx } del azulejo más cercano.
    function rayTiles(o, d) {
      let best = null;
      for (let i = 0; i < tiles.length; i++) {
        const tl = tiles[i];
        const denom = V.dot(d, tl.n);
        if (denom >= -1e-4) continue; // de espaldas
        const t = V.dot(V.sub(tl.p, o), tl.n) / denom;
        if (t < 0 || (best && t >= best.t)) continue;
        const hit = V.add(o, V.mul(d, t));
        const rel = V.sub(hit, tl.p);
        const along = Math.abs(tl.n[0]) > 0 ? Math.abs(rel[2]) : Math.abs(rel[0]);
        if (along <= TILE / 2 && Math.abs(rel[1]) <= TILE / 2) best = { t, idx: i, hit };
      }
      return best;
    }

    function paint(idx, team, p) {
      if (idx < 0 || idx >= tiles.length) return false;
      if (owner[idx] === team) return false;
      owner[idx] = team;
      if (p) room.addScore(p, 1);
      return true;
    }

    function paintArea(center, team, p, radius) {
      const tl = tiles[center];
      let n = 0;
      tiles.forEach((o, i) => {
        if (o.wall === tl.wall && Math.abs(o.c - tl.c) <= radius && Math.abs(o.r - tl.r) <= radius) n += paint(i, team, p) ? 1 : 0;
      });
      return n;
    }

    function spawnGoblin() {
      const idx = Math.floor(room.rand() * tiles.length);
      goblin = room.spawn({ k: 'gob', tile: idx, p: tiles[idx].p.slice(), stun: 0, moveAcc: 0, hp: 1 });
    }

    function goblinTick(dt) {
      if (!goblin) return;
      if (goblin.stun > 0) {
        goblin.stun -= dt;
        if (goblin.stun <= 0) {
          room.remove(goblin.id);
          goblin = null;
          spawnGoblin();
        }
        return;
      }
      goblin.moveAcc += dt;
      const speed = solo ? 0.55 : 0.75; // segundos por salto
      if (goblin.moveAcc >= speed) {
        goblin.moveAcc = 0;
        // Salta a un azulejo vecino, prefiriendo los pintados.
        const cur = tiles[goblin.tile];
        const near = tiles
          .map((t, i) => ({ t, i }))
          .filter(({ t }) => t.wall === cur.wall && Math.abs(t.c - cur.c) <= 1 && Math.abs(t.r - cur.r) <= 1 && !(t.c === cur.c && t.r === cur.r));
        const painted = near.filter(({ i }) => owner[i] >= 0 && owner[i] !== 9);
        const pool = painted.length && room.rand() < 0.8 ? painted : near;
        const pick = pool[Math.floor(room.rand() * pool.length)];
        if (pick) {
          goblin.tile = pick.i;
          goblin.p = tiles[pick.i].p.slice();
          if (owner[pick.i] !== 9 && owner[pick.i] !== -1) owner[pick.i] = 9;
          else if (owner[pick.i] === -1 && room.rand() < 0.5) owner[pick.i] = 9;
        }
      }
    }

    function spawnBalloon() {
      const p = room.randomPoint(0.5, 1.3, 2.0);
      room.spawn({ k: 'bal', p, base: p.slice(), r: 0.16, age: room.rand() * 10, v: [0, 0, 0], c: Math.floor(room.rand() * 3) });
    }

    function teamCounts() {
      const c = [0, 0, 0];
      owner.forEach((o) => {
        if (o === 0) c[0]++;
        else if (o === 1) c[1]++;
        else if (o === 9) c[2]++;
      });
      return c;
    }

    return {
      teamMode: 'teams',
      fireCooldown: () => 0.18,
      init() {
        spawnGoblin();
        spawnBalloon();
      },
      tick(dt) {
        goblinTick(dt);
        balloonAcc += dt;
        const balloons = [...room.ents.values()].filter((e) => e.k === 'bal');
        if (balloonAcc > 5 && balloons.length < 3) {
          balloonAcc = 0;
          spawnBalloon();
        }
        for (const b of balloons) {
          b.age += dt;
          const np = [b.base[0] + Math.sin(b.age * 0.5) * 0.4, b.base[1] + Math.sin(b.age * 1.3) * 0.12, b.base[2] + Math.cos(b.age * 0.4) * 0.6];
          b.v = V.mul(V.sub(np, b.p), 1 / Math.max(dt, 1e-3));
          b.p = np;
        }
      },
      onShoot(p, o, d) {
        const team = p.team;
        // 1) Gotín y globos (objetos en el aire) tienen prioridad si están más cerca.
        let obj = null;
        let ot = Infinity;
        for (const e of room.ents.values()) {
          const r = e.k === 'gob' ? 0.26 : e.r * 1.4;
          if (e.k === 'gob' && e.stun > 0) continue;
          const t = V.raySphere(o, d, e.p, r);
          if (t != null && t < ot) {
            ot = t;
            obj = e;
          }
        }
        const wall = rayTiles(o, d);
        if (obj && (!wall || ot < wall.t + 0.1)) {
          if (obj.k === 'gob') {
            obj.stun = 3;
            const n = paintArea(obj.tile, team, p, 1);
            room.addScore(p, 3);
            room.fx({ k: 'splat', p: obj.p, c: team, big: true, by: p.id });
            room.fx({ k: 'announce', text: `¡${p.name} atrapó a Gotín! +${n + 3}`, sfx: 'magic' });
          } else {
            room.remove(obj.id);
            // El globo revienta y pinta un área de la pared hacia donde iba el disparo.
            const behind = rayTiles(obj.p, d);
            if (behind) paintArea(behind.idx, team, p, 1);
            room.fx({ k: 'splat', p: obj.p, c: team, big: true, by: p.id });
          }
          return { hit: true, t: ot };
        }
        if (wall) {
          const changed = paint(wall.idx, team, p);
          room.fx({ k: 'splat', p: wall.hit, c: team, by: p.id, n: tiles[wall.idx].n });
          return { hit: changed, t: wall.t };
        }
        return { t: 6 };
      },
      botTarget(b) {
        if (goblin && goblin.stun <= 0 && room.rand() < 0.3) return goblin.p;
        // Apunta a un azulejo que no sea de su equipo.
        const cand = [];
        for (let i = 0; i < tiles.length; i += 3) if (owner[i] !== b.team) cand.push(tiles[i].p);
        return cand.length ? cand[Math.floor(room.rand() * cand.length)] : tiles[0].p;
      },
      serialize(e) {
        if (e.k === 'gob') return { i: e.id, k: 'gob', p: e.p, s: e.stun > 0 ? 1 : 0 };
        return { i: e.id, k: 'bal', p: e.p.map((v) => Math.round(v * 1000) / 1000), v: e.v.map((v) => Math.round(v * 100) / 100), r: e.r, c: e.c };
      },
      initData() {
        return { tiles: tiles.map((t) => [t.p[0], t.p[1], t.p[2], t.n[0], t.n[2]]), size: TILE };
      },
      extra() {
        const counts = teamCounts();
        // Ownership compacto: un carácter por azulejo.
        return { o: owner.map((o) => (o === -1 ? '.' : o === 9 ? 'g' : String(o))).join(''), counts, total: tiles.length, solo };
      },
      results(ranking) {
        const [a, b, g] = teamCounts();
        if (solo) {
          const pct = Math.round((100 * a) / tiles.length);
          return { title: a > g ? `¡Le ganaste a Gotín! ${pct}% pintado` : `Gotín ganó esta vez (${pct}%)`, counts: [a, b, g], winnerTeam: a > g ? 0 : -1 };
        }
        return { title: a === b ? '¡Empate!' : `¡Gana el equipo ${a > b ? 'Naranja' : 'Celeste'}!`, counts: [a, b, g], winnerTeam: a === b ? -1 : a > b ? 0 : 1 };
      },
    };
  },
};
