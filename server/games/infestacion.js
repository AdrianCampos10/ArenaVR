// INFESTACIÓN (+18, cooperativo, terror)
// Monstruos entran por brechas en las paredes de la arena y van por los jugadores.
// Oscuridad, linterna en el arma, sangre y desmembramiento. Solo en sesiones +18.
const V = require('./vec');
const W = require('./weapons');

const KINDS = {
  caminante: { hp: 5, speed: 0.42, head: 1.6, dmg: 12, atk: 1.3, pts: 100, r: 0.28 },
  corredor: { hp: 3, speed: 1.05, head: 0.55, dmg: 9, atk: 0.9, pts: 150, r: 0.25 },
  bruto: { hp: 28, speed: 0.3, head: 2.1, dmg: 30, atk: 1.8, pts: 600, r: 0.45 },
  escupidor: { hp: 7, speed: 0.25, head: 1.5, dmg: 15, atk: 3.5, pts: 250, r: 0.3, ranged: true },
};

module.exports = {
  id: 'infestacion',
  name: 'Infestación',
  minAge: 18,
  description: 'Terror +18: monstruos entran por las paredes. Linterna, sangre y desmembramiento. Cooperativo.',
  minPlayers: 1,
  maxPlayers: 4,
  create(room) {
    const n = room.players.size;
    const hw = room.arena.w / 2;
    const hl = room.arena.l / 2;
    // Brechas: agujeros en las paredes por donde entran
    const breaches = [
      [-hw - 0.9, 0, -hl / 2], [-hw - 0.9, 0, hl / 2], [hw + 0.9, 0, -hl / 2], [hw + 0.9, 0, hl / 2],
      [0, 0, -hl - 0.9], [0, 0, hl + 0.9],
    ];
    let wave = 0;
    let toSpawn = 0;
    let spawnAcc = 0;
    let breakT = 3;
    let kills = 0;
    let team = 0;

    for (const p of room.players.values()) {
      W.initArms(p, ['pistola', 'escopetaPesada', 'asalto']);
      Object.assign(p, { hp: 100, down: 0, kills: 0 });
    }

    function startWave() {
      wave++;
      toSpawn = 5 + Math.min(wave, 10) * 3 + n * 2; // tope para sesiones de 1 hora
      room.fx({ k: 'announce', text: wave % 4 === 0 ? `NOCHE ${wave}: ¡ALGO GRANDE VIENE!` : `NOCHE ${wave}`, big: true, sfx: wave % 4 === 0 ? 'alarm' : 'wave' });
      if (wave % 4 === 0) spawn('bruto');
    }

    function spawn(kind) {
      const b = breaches[Math.floor(room.rand() * breaches.length)];
      const K = KINDS[kind];
      room.spawn({
        k: 'mo', kind, p: [b[0] + (room.rand() - 0.5) * 0.6, 0, b[2] + (room.rand() - 0.5) * 0.6], hp: K.hp * (kind === 'bruto' ? 1 + 0.3 * (n - 1) : 1),
        yaw: 0, atkT: 1, st: 'enter', t: 0, lost: [], target: null, seed: Math.floor(room.rand() * 1000),
      });
    }

    // Hitboxes calculadas con las mismas medidas del modelo del cliente
    // (public/play/js/monsters.js): torso a 0.95·s del piso, inclinado 0.28 rad hacia adelante.
    const LEAN = 0.28;
    const tilt = (y, z) => [y * Math.cos(LEAN) - z * Math.sin(LEAN), y * Math.sin(LEAN) + z * Math.cos(LEAN)];
    function parts(e) {
      const fwd = [Math.sin(e.yaw), 0, Math.cos(e.yaw)];
      const right = [Math.cos(e.yaw), 0, -Math.sin(e.yaw)];
      const at = (up, side, fw) => [e.p[0] + right[0] * side + fwd[0] * fw, up, e.p[2] + right[2] * side + fwd[2] * fw];
      if (e.kind === 'corredor') {
        return [
          { part: 'head', c: at(0.51, 0, 0.4), r: 0.15 },
          { part: 'torso', c: at(0.45, 0, 0.15), r: 0.26 },
          { part: 'torso', c: at(0.45, 0, -0.2), r: 0.24 },
        ].filter((x) => !e.lost.includes(x.part));
      }
      const s = e.kind === 'bruto' ? 1.45 : 1;
      const base = 0.95 * s;
      // punto del torso (y, z locales) -> mundo
      const torsoAt = (y, z, side = 0) => {
        const [ty, tz] = tilt(y, z);
        return at(base + ty, side, tz);
      };
      const head = torsoAt(0.79 * s, 0.08 * s);
      const chest = torsoAt(0.32 * s, 0);
      // brazos estirados hacia adelante: brazo y antebrazo (el bruto los tiene 1.3 veces más largos)
      const f = e.kind === 'bruto' ? 1.3 : 1;
      const arm = (side) => [
        [0.51 * s, 0.3 * s * f],
        [0.45 * s, 0.6 * s * f],
      ].map(([y, z]) => ({ c: torsoAt(y, z, side * 0.22 * s), r: 0.12 * s }));
      return [
        { part: 'head', c: head, r: 0.14 * (e.kind === 'bruto' ? s * 0.75 : 1) },
        { part: 'torso', c: chest, r: (e.kind === 'escupidor' ? 0.3 : 0.26) * s },
        ...arm(-1).map((x) => ({ part: 'armL', ...x })),
        ...arm(1).map((x) => ({ part: 'armR', ...x })),
        { part: 'legs', c: at(0.47 * s, 0, 0), r: 0.24 * s },
      ].filter((x) => !e.lost.includes(x.part));
    }

    function damagePlayer(p, dmg, kind) {
      if (p.down > 0) return;
      p.hp -= dmg;
      room.fx({ k: 'pHit', id: p.id, dmg, kind });
      if (p.hp <= 0) {
        p.hp = 0;
        p.down = 6;
        room.addScore(p, -100);
        team -= 100;
        room.fx({ k: 'pDown', id: p.id });
      }
    }

    function kill(e, p, part, dir) {
      room.remove(e.id);
      const K = KINDS[e.kind];
      const pts = K.pts + (part === 'head' ? 50 : 0);
      room.addScore(p, pts);
      team += pts;
      kills++;
      p.kills++;
      room.fx({ k: 'moDie', id: e.id, kind: e.kind, p: e.p, part, dir, yaw: e.yaw, by: p.id, pts, seed: e.seed, lost: e.lost });
    }

    return {
      teamMode: 'coop',
      initData: () => ({ breaches }),
      fireCooldown: (p) => W.WEAPONS[p.arms.w].cd,
      canShoot: (p) => p.down <= 0 && W.canFire(p),
      rays: (p, o, d) => W.spreadRays(room, d, p.arms.w),
      onMessage(p, msg) {
        W.armsMessage(p, msg);
      },
      tick(dt) {
        for (const p of room.players.values()) {
          W.armsTick(p, dt);
          if (p.down > 0) {
            p.down -= dt;
            if (p.down <= 0) {
              p.hp = 100;
              if (!p.bot) room.send(p.id, { type: 'fx', k: 'respawn' });
            }
          }
        }
        const monsters = [...room.ents.values()].filter((e) => e.k === 'mo');
        if (!toSpawn && !monsters.length) {
          breakT -= dt;
          if (breakT <= 0) {
            startWave();
            breakT = 5;
          }
        }
        spawnAcc += dt;
        const maxActive = Math.min(9, 3 + n * 2 + Math.floor(wave / 2)); // máx. 9 a la vez (rendimiento Quest 2)
        if (toSpawn > 0 && spawnAcc > Math.max(0.5, 1.6 - wave * 0.1) && monsters.length < maxActive) {
          spawnAcc = 0;
          toSpawn--;
          const r = room.rand();
          spawn(wave >= 2 && r < 0.3 ? 'corredor' : wave >= 3 && r < 0.42 ? 'escupidor' : 'caminante');
        }
        const alive = [...room.players.values()].filter((p) => p.down <= 0);
        for (const e of [...room.ents.values()]) {
          if (e.k === 'acid') {
            e.p = V.add(e.p, V.mul(e.v, dt));
            e.v[1] -= 4 * dt;
            e.t += dt;
            for (const p of alive) {
              if (V.dist(e.p, p.head) < 0.3 || V.dist(e.p, [p.head[0], p.head[1] - 0.5, p.head[2]]) < 0.3) {
                room.remove(e.id);
                damagePlayer(p, KINDS.escupidor.dmg, 'acido');
                break;
              }
            }
            if (room.ents.has(e.id) && (e.p[1] < 0 || e.t > 3)) {
              room.remove(e.id);
              room.fx({ k: 'acidSplash', p: [e.p[0], 0.02, e.p[2]] });
            }
            continue;
          }
          const K = KINDS[e.kind];
          e.t += dt;
          // Objetivo: el jugador vivo más cercano
          let target = null;
          let best = Infinity;
          for (const p of alive) {
            const d = Math.hypot(p.head[0] - e.p[0], p.head[2] - e.p[2]);
            if (d < best) {
              best = d;
              target = p;
            }
          }
          if (!target) continue;
          const to = [target.head[0] - e.p[0], 0, target.head[2] - e.p[2]];
          e.yaw = Math.atan2(to[0], to[2]);
          const stopAt = K.ranged ? 2.2 : 0.65 + K.r;
          const legless = e.lost.includes('legs');
          const speed = K.speed * (legless ? 0.35 : 1) * (1 + Math.min(wave, 12) * 0.03);
          if (best > stopAt) {
            const step = Math.min(best - stopAt, speed * dt);
            e.p = V.add(e.p, V.mul(V.norm(to), step));
            // separación entre monstruos
            for (const o of room.ents.values()) {
              if (o === e || o.k !== 'mo') continue;
              const dx = e.p[0] - o.p[0];
              const dz = e.p[2] - o.p[2];
              const dd = Math.hypot(dx, dz);
              if (dd > 0 && dd < 0.5) e.p = V.add(e.p, [(dx / dd) * (0.5 - dd) * 0.5, 0, (dz / dd) * (0.5 - dd) * 0.5]);
            }
            e.st = 'walk';
          } else {
            e.st = 'attack';
            e.atkT -= dt;
            if (e.atkT <= 0) {
              e.atkT = K.atk;
              if (K.ranged) {
                const from = [e.p[0], K.head - 0.2, e.p[2]];
                const aim = V.sub(target.head, from);
                const flat = Math.hypot(aim[0], aim[2]);
                const tt = flat / 3;
                room.spawn({ k: 'acid', p: from, v: [aim[0] / tt, (aim[1] + 0.5 * 4 * tt * tt) / tt, aim[2] / tt], t: 0 });
                room.fx({ k: 'spit', id: e.id, p: from });
              } else {
                damagePlayer(target, K.dmg * (e.lost.includes('armL') && e.lost.includes('armR') ? 0.4 : 1), e.kind);
                room.fx({ k: 'swipe', id: e.id, target: target.id });
              }
            }
          }
        }
      },
      onShoot(p, o, d) {
        let best = null;
        for (const e of room.ents.values()) {
          if (e.k === 'acid') {
            const t = V.raySphere(o, d, e.p, 0.12);
            if (t != null && (!best || t < best.t)) best = { t, e, part: 'acid' };
            continue;
          }
          for (const hb of parts(e)) {
            const t = V.raySphere(o, d, hb.c, hb.r);
            if (t != null && (!best || t < best.t)) best = { t, e, part: hb.part };
          }
        }
        if (!best) return { t: 8 };
        const e = best.e;
        const hit = V.add(o, V.mul(d, best.t));
        if (best.part === 'acid') {
          room.remove(e.id);
          room.fx({ k: 'acidSplash', p: hit });
          return { hit: true, t: best.t };
        }
        const base = W.WEAPONS[p.arms.w].dmg;
        const mult = best.part === 'head' ? 3 : best.part === 'torso' ? 1 : 0.8;
        e.hp -= base * mult;
        // Desmembramiento: brazos y piernas se pueden arrancar
        if ((best.part === 'armL' || best.part === 'armR' || best.part === 'legs') && e.kind !== 'bruto' && room.rand() < 0.55 && !e.lost.includes(best.part)) {
          e.lost.push(best.part);
          room.fx({ k: 'sever', id: e.id, part: best.part, p: hit, dir: d, kind: e.kind, yaw: e.yaw });
        }
        if (e.hp <= 0) kill(e, p, best.part, d);
        else room.fx({ k: 'gore', p: hit, dir: d, part: best.part, id: e.id, by: p.id, big: best.part === 'head' });
        return { hit: true, t: best.t };
      },
      botTarget(b) {
        if (b.down > 0) return null;
        let best = null;
        let bd = Infinity;
        for (const e of room.ents.values()) {
          if (e.k !== 'mo') continue;
          const d = V.dist2(e.p, b.head);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (!best) return null;
        return parts(best).find((x) => x.part === 'torso').c;
      },
      playerExtras(p) {
        return { hp: Math.max(0, Math.round(p.hp)), dn: p.down > 0 ? 1 : 0, ...W.armsExtras(p) };
      },
      serialize(e) {
        const r = (a) => a.map((v) => Math.round(v * 1000) / 1000);
        if (e.k === 'acid') return { i: e.id, k: 'acid', p: r(e.p), v: r(e.v) };
        return { i: e.id, k: 'mo', s: e.kind, p: r(e.p), y: Math.round(e.yaw * 100) / 100, st: e.st, sd: e.seed, l: e.lost.length ? e.lost : undefined, hp: Math.ceil(e.hp) };
      },
      extra: () => ({ wave, team, kills }),
      results: () => ({ title: `Sobrevivieron ${wave} noches · ${kills} monstruos`, team, wave, kills }),
    };
  },
};
