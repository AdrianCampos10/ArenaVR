// INVASIÓN ROBÓTICA (10+ años, cooperativo)
// Drones salen de portales en las paredes y van por el Núcleo de energía que flota
// en el centro de la arena. Defiéndelo oleada tras oleada. Los artilleros disparan
// orbes lentos a los jugadores: esquívalos o derríbalos.
const V = require('./vec');

const KINDS = {
  scout: { hp: 1, speed: 0.5, r: 0.15, pts: 10, dmg: 6 },
  tank: { hp: 4, speed: 0.26, r: 0.23, pts: 30, dmg: 15 },
  gunner: { hp: 2, speed: 0.38, r: 0.18, pts: 25, dmg: 10 },
  boss: { hp: 24, speed: 0.16, r: 0.42, pts: 250, dmg: 40 },
};

module.exports = {
  id: 'robots',
  name: 'Invasión Robótica',
  minAge: 10,
  description: 'Defiende el Núcleo de energía de oleadas de drones. Cooperativo.',
  minPlayers: 1,
  maxPlayers: 4,
  create(room) {
    const n = room.players.size;
    const hw = room.arena.w / 2;
    const hl = room.arena.l / 2;
    const core = [0, 2.3, 0]; // por encima de la cabeza de un adulto alto
    const portals = [
      [-hw - 0.15, 1.7, -hl / 2],
      [hw + 0.15, 1.7, hl / 2],
      [-hw - 0.15, 1.5, hl / 2],
      [hw + 0.15, 1.5, -hl / 2],
      [0, 1.9, -hl - 0.15],
      [0, 1.9, hl + 0.15],
    ];
    let coreHp = 100;
    let wave = 0;
    let toSpawn = [];
    let spawnAcc = 0;
    let breakT = 2;
    let bestWave = 0;
    let runs = 1;
    let gameOverT = 0;
    let kills = 0;

    function startWave() {
      wave++;
      bestWave = Math.max(bestWave, wave);
      const count = 3 + Math.min(wave, 12) * 2 + n; // tope para sesiones de 1 hora
      toSpawn = [];
      if (wave % 5 === 0) toSpawn.push('boss');
      for (let i = 0; i < count; i++) {
        const r = room.rand();
        toSpawn.push(wave >= 3 && r < 0.18 + wave * 0.02 ? 'tank' : wave >= 2 && r < 0.45 ? 'gunner' : 'scout');
      }
      room.fx({ k: 'announce', text: wave % 5 === 0 ? `OLEADA ${wave} · ¡JEFE!` : `OLEADA ${wave}`, big: true, sfx: wave % 5 === 0 ? 'alarm' : 'wave' });
    }

    function spawnDrone(kind, at) {
      const k = KINDS[kind];
      const portal = at || portals[Math.floor(room.rand() * portals.length)];
      const hpScale = kind === 'boss' ? 1 + 0.25 * (n - 1) + 0.1 * Math.floor(wave / 5) : 1;
      return room.spawn({
        k: 'dr',
        kind,
        p: portal.slice(),
        v: [0, 0, 0],
        hp: Math.ceil(k.hp * hpScale),
        max: Math.ceil(k.hp * hpScale),
        age: 0,
        phase: room.rand() * 6,
        // Los artilleros se quedan flotando en un punto entre el portal y el centro.
        hold: kind === 'gunner' ? V.lerp(portal, [0, 1.7, 0], 0.35 + room.rand() * 0.15) : null,
        fireT: 2 + room.rand() * 2,
        spawnT: 4,
      });
    }

    function damageCore(d) {
      coreHp = Math.max(0, coreHp - d);
      room.fx({ k: 'coreHit', p: core, hp: coreHp });
      if (coreHp <= 0) {
        gameOverT = 6;
        room.fx({ k: 'announce', text: `¡NÚCLEO DESTRUIDO! Llegaron a la oleada ${wave}`, big: true, sfx: 'lose' });
        for (const e of [...room.ents.values()]) {
          room.fx({ k: 'boom', p: e.p, s: 0.6 });
          room.remove(e.id);
        }
      }
    }

    function resetRun() {
      runs++;
      coreHp = 100;
      wave = 0;
      toSpawn = [];
      breakT = 1;
      room.fx({ k: 'announce', text: '¡Nuevo intento! El núcleo está reparado', sfx: 'magic' });
    }

    return {
      teamMode: 'coop',
      fireCooldown: () => 0.2,
      tick(dt) {
        if (gameOverT > 0) {
          gameOverT -= dt;
          if (gameOverT <= 0) resetRun();
          return;
        }
        const drones = [...room.ents.values()].filter((e) => e.k === 'dr');
        if (!toSpawn.length && !drones.length) {
          breakT -= dt;
          if (breakT <= 0) {
            if (wave > 0) coreHp = Math.min(100, coreHp + 10);
            startWave();
            breakT = 3;
          }
        }
        spawnAcc += dt;
        if (toSpawn.length && spawnAcc > Math.max(0.5, 1.5 - wave * 0.08)) {
          spawnAcc = 0;
          spawnDrone(toSpawn.shift());
        }

        for (const e of [...room.ents.values()]) {
          e.age += dt;
          if (e.k === 'orb') {
            e.p = V.add(e.p, V.mul(e.v, dt));
            const target = room.players.get(e.target);
            if (target && V.dist(e.p, target.head) < 0.28) {
              room.remove(e.id);
              room.addScore(target, -10);
              room.fx({ k: 'playerHit', id: target.id, p: e.p });
              continue;
            }
            if (e.age > 8) room.remove(e.id);
            continue;
          }
          const k = KINDS[e.kind];
          let dest = core;
          if (e.hold && e.age < 16) dest = e.hold;
          const to = V.sub(dest, e.p);
          const d = V.len(to);
          const bob = [0, Math.sin(e.age * 3 + e.phase) * 0.08, 0];
          const speed = k.speed * (1 + Math.min(wave, 15) * 0.03);
          let vel = d > 0.02 ? V.mul(to, Math.min(speed, d / dt) / d) : [0, 0, 0];
          // Movimiento lateral en zigzag para los exploradores.
          if (e.kind === 'scout') vel = V.add(vel, [Math.sin(e.age * 2.2 + e.phase) * 0.25, 0, Math.cos(e.age * 1.7 + e.phase) * 0.25]);
          e.v = V.add(vel, V.mul(bob, 1));
          e.p = V.add(e.p, V.mul(e.v, dt));
          if (e.kind === 'gunner' || e.kind === 'boss') {
            e.fireT -= dt;
            if (e.fireT <= 0 && room.players.size) {
              e.fireT = e.kind === 'boss' ? 2.4 : 3.2 + room.rand() * 1.5;
              const list = [...room.players.values()];
              const t = list[Math.floor(room.rand() * list.length)];
              const dir = V.norm(V.sub(t.head, e.p));
              room.spawn({ k: 'orb', p: e.p.slice(), v: V.mul(dir, 0.85), target: t.id, age: 0, hp: 1 });
              room.fx({ k: 'orbFire', p: e.p });
            }
          }
          if (e.kind === 'boss') {
            e.spawnT -= dt;
            if (e.spawnT <= 0) {
              e.spawnT = 5;
              spawnDrone('scout', e.p);
            }
          }
          if (V.dist(e.p, core) < 0.3 + k.r) {
            room.remove(e.id);
            room.fx({ k: 'boom', p: e.p, s: e.kind === 'boss' ? 2 : 1 });
            damageCore(k.dmg);
            if (coreHp <= 0) return;
          }
        }
      },
      onShoot(p, o, d) {
        let best = null;
        let bt = Infinity;
        for (const e of room.ents.values()) {
          const r = e.k === 'orb' ? 0.14 : KINDS[e.kind].r * 1.25;
          const t = V.raySphere(o, d, e.p, r);
          if (t != null && t < bt) {
            bt = t;
            best = e;
          }
        }
        if (!best) return { t: 7 };
        // El núcleo bloquea los disparos (no te dispares a través de él).
        const tc = V.raySphere(o, d, core, 0.25);
        if (tc != null && tc < bt) return { t: tc };
        best.hp--;
        if (best.k === 'orb') {
          room.remove(best.id);
          room.addScore(p, 5);
          room.fx({ k: 'boom', p: best.p, s: 0.35, by: p.id });
          return { hit: true, t: bt };
        }
        if (best.hp <= 0) {
          room.remove(best.id);
          room.addScore(p, KINDS[best.kind].pts);
          kills++;
          room.fx({ k: 'boom', p: best.p, s: best.kind === 'boss' ? 2.2 : best.kind === 'tank' ? 1.2 : 0.8, by: p.id, pts: KINDS[best.kind].pts });
          if (best.kind === 'boss') room.fx({ k: 'announce', text: `¡${p.name} derribó al jefe!`, sfx: 'win' });
        } else {
          room.fx({ k: 'spark', p: best.p, by: p.id });
        }
        return { hit: true, t: bt };
      },
      botTarget(b) {
        let best = null;
        let bd = Infinity;
        for (const e of room.ents.values()) {
          const d = V.dist2(e.p, core) * (e.k === 'orb' && e.target === b.id ? 0.1 : 1);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        return best && best.p;
      },
      serialize(e) {
        const o = { i: e.id, k: e.k, p: e.p.map((v) => Math.round(v * 1000) / 1000), v: e.v.map((v) => Math.round(v * 100) / 100) };
        if (e.k === 'dr') {
          o.s = e.kind;
          o.hp = e.hp;
          o.m = e.max;
        }
        return o;
      },
      initData() {
        return { core, portals };
      },
      extra() {
        return { core: coreHp, wave, best: bestWave, runs, kills, over: gameOverT > 0 };
      },
      results() {
        return { title: `Mejor oleada: ${bestWave}`, wave: bestWave, kills };
      },
    };
  },
};
