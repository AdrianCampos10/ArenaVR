// FERIA DE TIRO (8+ años, competencia individual)
// Dianas con forma de alien aparecen sobre las paredes y se deslizan por rieles.
// ¡No le des a los astronautas! Aciertos seguidos suben el combo (x2, x3, x4).
// Un platillo dorado cruza la arena de vez en cuando: vale mucho.
const V = require('./vec');

module.exports = {
  id: 'feria',
  name: 'Feria de Tiro',
  minAge: 8,
  description: 'Galería de tiro espacial: aliens sí, astronautas no. Combos y platillos dorados.',
  minPlayers: 1,
  maxPlayers: 4,
  create(room) {
    const hw = room.arena.w / 2;
    const hl = room.arena.l / 2;
    const n = room.players.size;
    let spawnAcc = 0;
    let ufoAcc = 0;
    let speedUp = 1;
    const combo = new Map(); // playerId -> combo

    // Rieles: en las 4 paredes, a tres alturas.
    const rails = [];
    for (const y of [0.95, 1.4, 1.85]) {
      rails.push({ p0: [-hw, y, -hl + 0.3], p1: [-hw, y, hl - 0.3], n: [1, 0, 0] });
      rails.push({ p0: [hw, y, hl - 0.3], p1: [hw, y, -hl + 0.3], n: [-1, 0, 0] });
      rails.push({ p0: [hw - 0.3, y, -hl], p1: [-hw + 0.3, y, -hl], n: [0, 0, 1] });
      rails.push({ p0: [-hw + 0.3, y, hl], p1: [hw - 0.3, y, hl], n: [0, 0, -1] });
    }

    function spawnTarget() {
      const rail = rails[Math.floor(room.rand() * rails.length)];
      const t0 = room.rand();
      const dir = V.norm(V.sub(rail.p1, rail.p0));
      const sign = room.rand() < 0.5 ? 1 : -1;
      const friend = room.rand() < 0.22;
      const p = V.add(V.lerp(rail.p0, rail.p1, t0), V.mul(rail.n, 0.06));
      room.spawn({
        k: 'tg',
        kind: friend ? 'friend' : 'alien',
        p,
        v: V.mul(dir, sign * (0.25 + room.rand() * 0.35) * speedUp),
        n: rail.n,
        rail,
        life: (2.8 - Math.min(1.2, room.elapsed / 60)) / Math.sqrt(speedUp),
        age: 0,
      });
    }

    function spawnUfo() {
      const z0 = (room.rand() < 0.5 ? -1 : 1) * (hl - 0.2);
      const p = [(room.rand() - 0.5) * room.arena.w * 0.6, 2.0 + room.rand() * 0.3, z0];
      room.spawn({ k: 'tg', kind: 'gold', p, v: [0, 0, -Math.sign(z0) * 0.9], n: [0, 0, -Math.sign(z0)], life: (room.arena.l - 0.4) / 0.9, age: 0 });
      room.fx({ k: 'announce', text: '¡PLATILLO DORADO!', sfx: 'magic' });
    }

    return {
      teamMode: 'ffa',
      fireCooldown: () => 0.28,
      tick(dt) {
        speedUp = 1 + Math.min(0.8, room.elapsed / 150);
        spawnAcc += dt;
        const targets = [...room.ents.values()];
        const maxAlive = 3 + n * 2;
        if (spawnAcc > 0.75 / speedUp && targets.length < maxAlive) {
          spawnAcc = 0;
          spawnTarget();
        }
        ufoAcc += dt;
        if (ufoAcc > 16 && !targets.some((t) => t.kind === 'gold')) {
          ufoAcc = 0;
          spawnUfo();
        }
        for (const e of targets) {
          e.age += dt;
          e.p = V.add(e.p, V.mul(e.v, dt));
          // Rebota al final del riel
          if (e.rail) {
            const a = V.dot(V.sub(e.p, e.rail.p0), V.norm(V.sub(e.rail.p1, e.rail.p0)));
            const L = V.dist(e.rail.p0, e.rail.p1);
            if (a < 0 || a > L) e.v = V.mul(e.v, -1);
          }
          if (e.age > e.life) room.remove(e.id);
        }
      },
      onShoot(p, o, d) {
        let best = null;
        let bt = Infinity;
        for (const e of room.ents.values()) {
          if (e.age < 0.25) continue; // aún se está levantando
          const t = V.raySphere(o, d, e.p, e.kind === 'gold' ? 0.2 : 0.17);
          if (t != null && t < bt) {
            bt = t;
            best = e;
          }
        }
        let c = combo.get(p.id) || 0;
        if (!best) {
          if (c >= 3) room.send(p.id, { type: 'fx', k: 'comboLost' });
          combo.set(p.id, 0);
          return { t: 6 };
        }
        room.remove(best.id);
        if (best.kind === 'friend') {
          room.addScore(p, -20);
          combo.set(p.id, 0);
          room.fx({ k: 'tgHit', p: best.p, kind: 'friend', by: p.id, pts: -20, n: best.n });
          return { hit: false, t: bt };
        }
        c += 1;
        combo.set(p.id, c);
        const mult = Math.min(4, 1 + Math.floor(c / 3));
        const pts = (best.kind === 'gold' ? 50 : 10) * mult;
        room.addScore(p, pts);
        room.fx({ k: 'tgHit', p: best.p, kind: best.kind, by: p.id, pts, mult, n: best.n });
        return { hit: true, t: bt };
      },
      botTarget(b) {
        const list = [...room.ents.values()].filter((e) => e.kind !== 'friend' && e.age > 0.3);
        if (!list.length) return null;
        return list[Math.floor(room.rand() * list.length)].p;
      },
      playerExtras(p) {
        const c = combo.get(p.id) || 0;
        return { cb: c, mx: Math.min(4, 1 + Math.floor(c / 3)) };
      },
      serialize(e) {
        return { i: e.id, k: 'tg', s: e.kind, p: e.p.map((v) => Math.round(v * 1000) / 1000), v: e.v.map((v) => Math.round(v * 100) / 100), n: e.n, a: Math.round(e.age * 10) / 10, l: Math.round(e.life * 10) / 10 };
      },
      results(ranking) {
        const top = ranking[0];
        const tie = ranking[1] && ranking[1].score === top.score;
        return { title: tie ? '¡Empate!' : `¡${top.name} es el mejor tirador!` };
      },
    };
  },
};
