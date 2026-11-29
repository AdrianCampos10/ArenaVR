// DUELO DE LUZ (13+ años, PvP)
// Laser tag en el mismo espacio físico. Blaster en la mano derecha, escudo de
// energía en la izquierda (botón grip). Recoge potenciadores caminando hacia ellos.
// 2-3 jugadores: todos contra todos. 4: 2 vs 2. Solo: contra bots holográficos.
const V = require('./vec');

const DOWN_SEC = 3;
const INV_SEC = 1.5;
const POWERS = ['rapid', 'triple', 'shield'];
const POWER_SEC = 9;

module.exports = {
  id: 'duelo',
  name: 'Duelo de Luz',
  minAge: 13,
  description: 'Laser tag en realidad mixta: blaster, escudo de energía y potenciadores.',
  minPlayers: 1,
  maxPlayers: 4,
  botsWhenAlone: 2,
  create(room) {
    let powerAcc = 4;
    const count = room.players.size;

    for (const p of room.players.values()) {
      Object.assign(p, { down: 0, inv: 0, shieldOn: false, energy: 1, power: null, powerT: 0, streak: 0 });
    }

    const hitboxes = (p) => [
      { c: p.head, r: 0.14, part: 'head' },
      { c: [p.head[0], p.head[1] - 0.48, p.head[2]], r: 0.25, part: 'body' },
      { c: [p.head[0], p.head[1] - 0.85, p.head[2]], r: 0.2, part: 'body' },
    ];

    function enemies(p) {
      return [...room.players.values()].filter((o) => o.id !== p.id && (room.game.teamMode === 'ffa' || o.team !== p.team));
    }

    function spawnPower() {
      const p = room.randomPoint(0.45, 1.0, 1.35);
      room.spawn({ k: 'pw', p, s: POWERS[Math.floor(room.rand() * POWERS.length)], age: 0 });
    }

    return {
      teamMode: count >= 4 ? 'teams' : 'ffa',
      botFireDelay: [1.3, 1.4], // bots más lentos que un humano para que se les pueda ganar
      fireCooldown: (p) => (p.power === 'rapid' ? 0.12 : 0.32),
      canShoot: (p) => p.down <= 0,
      rays(p, o, d) {
        if (p.power !== 'triple') return [d];
        const up = [0, 1, 0];
        return [d, V.rotate(d, up, 0.07), V.rotate(d, up, -0.07)];
      },
      onMessage(p, msg) {
        if (msg.type === 'shield') p.shieldOn = !!msg.on && p.energy > 0.12 && p.down <= 0;
      },
      tick(dt) {
        powerAcc += dt;
        const pws = [...room.ents.values()].filter((e) => e.k === 'pw');
        if (powerAcc > 7 && pws.length < 2) {
          powerAcc = 0;
          spawnPower();
        }
        for (const p of room.players.values()) {
          if (p.down > 0) {
            p.down -= dt;
            if (p.down <= 0) {
              p.inv = INV_SEC;
              if (!p.bot) room.send(p.id, { type: 'fx', k: 'respawn' });
            }
          }
          if (p.inv > 0) p.inv -= dt;
          if (p.powerT > 0) {
            p.powerT -= dt;
            if (p.powerT <= 0) p.power = null;
          }
          if (p.bot) {
            // Los bots levantan el escudo de vez en cuando.
            if (room.rand() < dt * 0.4) p.shieldOn = !p.shieldOn && p.energy > 0.5;
            p.left = [p.head[0] + Math.cos(p.yaw) * 0.25, p.head[1] - 0.35, p.head[2] - Math.sin(p.yaw) * 0.25];
          }
          const unlimited = p.power === 'shield';
          if (p.shieldOn && !unlimited) p.energy -= dt * 0.38;
          else p.energy = Math.min(1, p.energy + dt * 0.18);
          if (p.energy <= 0) {
            p.energy = 0;
            p.shieldOn = false;
          }
          // Recoger potenciadores con la cabeza o cualquier mano.
          for (const e of pws) {
            if (!room.ents.has(e.id) || p.down > 0) continue;
            const pts = [p.head, p.hand, p.left].filter(Boolean);
            if (pts.some((q) => V.dist(q, e.p) < 0.32)) {
              room.remove(e.id);
              p.power = e.s;
              p.powerT = POWER_SEC;
              if (e.s === 'shield') p.energy = 1;
              room.fx({ k: 'pickup', id: p.id, s: e.s, p: e.p });
            }
          }
        }
        for (const e of pws) e.age += dt;
      },
      onShoot(p, o, d) {
        // Busca el impacto más cercano: escudos, cuerpos y potenciadores (bloquean).
        let best = null;
        for (const q of enemies(p)) {
          if (q.down > 0) continue;
          if (q.shieldOn && q.left) {
            const t = V.raySphere(o, d, q.left, 0.3);
            if (t != null && (!best || t < best.t)) best = { t, q, part: 'shield' };
          }
          for (const hb of hitboxes(q)) {
            const t = V.raySphere(o, d, hb.c, hb.r);
            if (t != null && (!best || t < best.t)) best = { t, q, part: hb.part };
          }
        }
        if (!best) return { t: 8 };
        const q = best.q;
        if (best.part === 'shield') {
          room.fx({ k: 'block', p: V.add(o, V.mul(d, best.t)), id: q.id });
          return { t: best.t };
        }
        if (q.inv > 0) return { t: best.t };
        const pts = best.part === 'head' ? 2 : 1;
        room.addScore(p, pts);
        p.streak++;
        q.streak = 0;
        q.down = DOWN_SEC;
        q.shieldOn = false;
        room.fx({ k: 'tag', id: q.id, by: p.id, p: V.add(o, V.mul(d, best.t)), head: best.part === 'head', pts });
        if (p.streak === 3) room.fx({ k: 'announce', text: `¡${p.name} lleva racha de 3!`, sfx: 'streak' });
        return { hit: true, t: best.t };
      },
      botTarget(b) {
        if (b.down > 0) return null;
        const list = enemies(b).filter((q) => q.down <= 0);
        if (!list.length) return null;
        list.sort((a, c) => V.dist2(a.head, b.head) - V.dist2(c.head, b.head));
        const t = list[0];
        return [t.head[0], t.head[1] - 0.4, t.head[2]];
      },
      playerExtras(p) {
        return { dn: p.down > 0 ? 1 : 0, iv: p.inv > 0 ? 1 : 0, sh: p.shieldOn ? 1 : 0, en: Math.round(p.energy * 100) / 100, pw: p.power || undefined };
      },
      serialize(e) {
        return { i: e.id, k: 'pw', p: e.p.map((v) => Math.round(v * 1000) / 1000), s: e.s };
      },
      extra() {
        if (this.teamMode !== 'teams') return {};
        const ts = [0, 0];
        for (const p of room.players.values()) ts[p.team] += p.score;
        return { ts };
      },
      results(ranking) {
        if (this.teamMode === 'teams') {
          const ts = [0, 0];
          ranking.forEach((r) => (ts[r.team] += r.score));
          return { title: ts[0] === ts[1] ? '¡Empate!' : `¡Gana el equipo ${ts[0] > ts[1] ? 'Naranja' : 'Celeste'}!`, teamScores: ts, winnerTeam: ts[0] === ts[1] ? -1 : ts[0] > ts[1] ? 0 : 1 };
        }
        const top = ranking[0];
        const tie = ranking[1] && ranking[1].score === top.score;
        return { title: tie ? '¡Empate!' : `¡${top.name} gana el duelo!` };
      },
    };
  },
};
