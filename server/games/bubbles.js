// BURBUJAS MÁGICAS (4+ años, cooperativo)
// Burbujas de colores suben flotando por la arena. Cada burbuja reventada toca
// una nota musical: entre todos van armando una canción. Sin violencia, sin perder.
const V = require('./vec');

module.exports = {
  id: 'burbujas',
  name: 'Burbujas Mágicas',
  minAge: 4,
  description: 'Revienta burbujas de colores y crea música en equipo. Ideal para peques.',
  minPlayers: 1,
  maxPlayers: 4,
  create(room) {
    const n = room.players.size;
    const maxAlive = 9 + 3 * n;
    let spawnAcc = 0;
    let team = 0;
    let combo = 0;
    let lastPop = -10;
    let rainbowUntil = -1;
    // Meta de estrellas según jugadores y duración (≈ 18 burbujas/min por niño para 3 estrellas)
    const playMin = Math.max(0.5, (room.duration - room.introSec - room.resultsSec) / 60);
    const goal = Math.round(18 * playMin * Math.max(1, n * 0.8));

    function spawnBubble(kind, at) {
      const r = kind === 'big' ? 0.24 : kind === 'tiny' ? 0.08 : kind === 'gold' ? 0.13 : 0.11 + room.rand() * 0.07;
      const p = at ? at.slice() : room.randomPoint(0.35, 0.45, 1.0);
      const e = room.spawn({
        k: 'bub',
        kind,
        p,
        base: p.slice(),
        r,
        c: kind === 'gold' ? 6 : Math.floor(room.rand() * 6),
        rise: kind === 'tiny' ? 0.05 : 0.11 + room.rand() * 0.1,
        phase: room.rand() * 6.28,
        wob: 0.12 + room.rand() * 0.12,
        age: 0,
        v: [0, 0, 0],
      });
      if (kind === 'tiny') {
        // Salen disparadas hacia afuera y frenan.
        const a = room.rand() * 6.28;
        e.burst = [Math.cos(a) * 0.5, 0.25 + room.rand() * 0.3, Math.sin(a) * 0.5];
      }
      return e;
    }

    function pop(e, p, chain = false) {
      room.remove(e.id);
      const pts = e.kind === 'gold' ? 5 : e.kind === 'big' ? 2 : 1;
      const mult = room.elapsed < rainbowUntil ? 2 : 1;
      room.addScore(p, pts * mult);
      team += pts * mult;
      if (!chain) {
        combo = room.elapsed - lastPop < 1.6 ? combo + 1 : 0;
        lastPop = room.elapsed;
      }
      room.fx({ k: 'pop', p: e.p.map((v) => Math.round(v * 1000) / 1000), c: e.c, r: e.r, note: combo % 15, by: p.id, pts: pts * mult });
      if (e.kind === 'big') for (let i = 0; i < 5 && room.ents.size < 38; i++) spawnBubble('tiny', e.p);
      if (e.kind === 'gold') {
        rainbowUntil = room.elapsed + 8;
        room.fx({ k: 'announce', text: '¡ARCOÍRIS! Puntos dobles', sfx: 'magic' });
        // Explota también las burbujas cercanas: ¡efecto cadena!
        for (const o of [...room.ents.values()]) if (o.k === 'bub' && V.dist(o.p, e.p) < 0.9) pop(o, p, true);
      }
    }

    return {
      teamMode: 'coop',
      fireCooldown: () => 0.22,
      init() {
        for (let i = 0; i < Math.ceil(maxAlive / 2); i++) spawnBubble('n');
      },
      introTick(dt) {
        this.moveAll(dt);
      },
      tick(dt) {
        spawnAcc += dt;
        const alive = room.ents.size;
        const every = room.elapsed < rainbowUntil ? 0.2 : 0.45;
        if (spawnAcc > every && alive < Math.min(32, maxAlive * (room.elapsed < rainbowUntil ? 1.6 : 1))) {
          spawnAcc = 0;
          const r = room.rand();
          spawnBubble(r < 0.05 ? 'gold' : r < 0.15 ? 'big' : 'n');
        }
        this.moveAll(dt);
      },
      moveAll(dt) {
        for (const e of [...room.ents.values()]) {
          e.age += dt;
          if (e.burst) {
            e.base = V.add(e.base, V.mul(e.burst, dt));
            e.burst = V.mul(e.burst, Math.max(0, 1 - 1.5 * dt));
          }
          e.base[1] += e.rise * dt;
          const ox = Math.sin(e.age * 0.9 + e.phase) * e.wob;
          const oz = Math.cos(e.age * 0.7 + e.phase) * e.wob;
          const np = [e.base[0] + ox, e.base[1], e.base[2] + oz];
          e.v = V.mul(V.sub(np, e.p), 1 / Math.max(dt, 1e-3));
          e.p = np;
          if (e.p[1] > 2.4 || e.age > 40) room.remove(e.id); // se escapan por el techo
        }
      },
      onShoot(p, o, d) {
        // Asistencia de puntería generosa para niños: radio x1.7
        let best = null;
        let bt = Infinity;
        for (const e of room.ents.values()) {
          const t = V.raySphere(o, d, e.p, e.r * 1.7 + 0.04);
          if (t != null && t < bt) {
            bt = t;
            best = e;
          }
        }
        if (best) {
          pop(best, p);
          return { hit: true, t: bt };
        }
        return { t: 5 };
      },
      botTarget(b) {
        let best = null;
        let bd = Infinity;
        for (const e of room.ents.values()) {
          const d = V.dist2(e.p, b.head);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        return best && best.p;
      },
      serialize(e) {
        return { i: e.id, k: 'bub', p: e.p.map((v) => Math.round(v * 1000) / 1000), v: e.v.map((v) => Math.round(v * 100) / 100), r: Math.round(e.r * 100) / 100, c: e.c, s: e.kind };
      },
      extra() {
        return { team, goal, stars: team >= goal ? 3 : team >= goal * 0.6 ? 2 : team >= goal * 0.3 ? 1 : 0, rainbow: room.elapsed < rainbowUntil };
      },
      results() {
        const stars = team >= goal ? 3 : team >= goal * 0.6 ? 2 : team >= goal * 0.3 ? 1 : 0;
        return { title: stars === 3 ? '¡Increíble!' : stars === 2 ? '¡Muy bien!' : '¡Bien hecho!', team, stars };
      },
    };
  },
};
