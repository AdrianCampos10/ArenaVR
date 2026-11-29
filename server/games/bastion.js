// OPERACIÓN BASTIÓN (12+, cooperativo, estilo militar táctico)
// El equipo defiende un búnker. Los enemigos aparecen afuera de las ventanas, se
// cubren y se asoman a disparar. Tres armas con munición y recarga física, granadas,
// dron de apoyo por racha y misiones: desactivar bombas y no dispararle a los aliados.
// Apariencia (opción de la sesión): robots, humanos (soldados de entrenamiento) o mixto.
const V = require('./vec');
const { buildBunker, wallHit, outsidePoint } = require('./bunker');
const W = require('./weapons');

const KINDS = {
  soldado: { hp: 2, expose: [1.4, 2.4], cover: [1.4, 2.8], shots: 2, pts: 100 },
  pesado: { hp: 6, expose: [2.2, 3.2], cover: [2.0, 3.0], shots: 4, pts: 250 },
  aliado: { hp: 1, pts: -150 },
};
const HEAD_STAND = 1.62;
const HEAD_CROUCH = 0.72; // escondido bajo el alféizar

module.exports = {
  id: 'bastion',
  name: 'Operación Bastión',
  minAge: 12,
  description: 'Shooter táctico cooperativo: defiende el búnker, recarga, lanza granadas y desactiva bombas.',
  minPlayers: 1,
  maxPlayers: 4,
  themed: true,
  create(room) {
    const B = buildBunker(room.arena);
    const theme = room.options.theme;
    const n = room.players.size;
    let wave = 0;
    let toSpawn = 0;
    let spawnAcc = 0;
    let breakT = 2;
    let allyAcc = 0;
    let teamScore = 0;
    let kills = 0;
    let bombsDefused = 0;
    let allyHits = 0;
    let bomb = null;
    let warnedAllies = false;

    for (const p of room.players.values()) {
      W.initArms(p, ['rifle', 'escopeta', 'precision']);
      Object.assign(p, { hp: 100, down: 0, grenades: 2, streak: 0, streakReady: false, kills: 0 });
    }

    const skin = () => (theme === 'humanos' ? 'h' : theme === 'robots' ? 'r' : room.rand() < 0.5 ? 'h' : 'r');
    const freeWindows = () => B.windows.filter((w) => ![...room.ents.values()].some((e) => e.win === w.id && e.k === 'en'));

    function spawnEnemy(kind) {
      const wins = freeWindows();
      if (!wins.length) return false;
      const win = wins[Math.floor(room.rand() * wins.length)];
      const depth = 0.9 + room.rand() * 1.4;
      const lateral = (room.rand() - 0.5) * win.w * 0.5;
      const p = outsidePoint(win, depth, lateral);
      const K = KINDS[kind];
      room.spawn({ k: 'en', kind, sk: skin(), p, win: win.id, face: win.n, hp: K.hp, st: 'enter', t: 1.2, shots: 0, head: HEAD_CROUCH });
      return true;
    }

    function spawnAlly() {
      const win = B.windows[Math.floor(room.rand() * B.windows.length)];
      const depth = 1.0 + room.rand() * 0.8;
      const dir = room.rand() < 0.5 ? 1 : -1;
      const from = outsidePoint(win, depth, -dir * (win.w * 0.9));
      const to = outsidePoint(win, depth, dir * (win.w * 0.9));
      room.spawn({ k: 'en', kind: 'aliado', sk: skin(), p: from, from, to, win: win.id, face: win.n, hp: 1, st: 'walk', t: 0, dur: 3.5 + room.rand() * 1.5, head: HEAD_STAND });
      if (!warnedAllies && theme !== 'mixto') {
        warnedAllies = true;
        room.fx({ k: 'announce', text: 'Aliados cruzando: brazalete VERDE. ¡No les dispares!', sfx: 'alarm' });
      }
    }

    function startWave() {
      wave++;
      toSpawn = 4 + Math.min(wave, 12) * 2 + n; // tope para sesiones de 1 hora
      room.fx({ k: 'announce', text: `OLEADA ${wave}`, big: true, sfx: 'wave' });
      if (wave % 3 === 0) launchBomb();
    }

    function launchBomb() {
      const win = B.windows[Math.floor(room.rand() * B.windows.length)];
      const land = room.randomPoint(0.5, 0, 0);
      land[1] = 0.05;
      bomb = room.spawn({ k: 'bomb', p: outsidePoint(win, 1.5, 0).map((v, i) => (i === 1 ? 1.4 : v)), from: null, to: land, t: 0, fly: 1.4, timer: 25, prog: 0, start: null });
      bomb.from = bomb.p.slice();
      room.fx({ k: 'announce', text: '¡BOMBA ADENTRO! Acércale la mano 3 seg para desactivarla', big: true, sfx: 'alarm' });
    }

    function hitboxes(e) {
      const base = [e.p[0], 0, e.p[2]];
      return [
        { c: [base[0], e.head, base[2]], r: 0.13, part: 'head' },
        { c: [base[0], e.head - 0.45, base[2]], r: 0.24, part: 'body' },
      ];
    }

    function damagePlayer(p, dmg, why) {
      if (p.down > 0) return;
      p.hp -= dmg;
      room.fx({ k: 'pHit', id: p.id, dmg, why });
      if (p.hp <= 0) {
        p.hp = 0;
        p.down = 5;
        p.streak = 0;
        room.addScore(p, -50);
        teamScore -= 50;
        room.fx({ k: 'pDown', id: p.id });
      }
    }

    function killEnemy(e, p, head) {
      room.remove(e.id);
      const K = KINDS[e.kind];
      if (e.kind === 'aliado') {
        room.addScore(p, K.pts);
        teamScore += K.pts;
        allyHits++;
        p.streak = 0;
        room.fx({ k: 'enDown', p: e.p, id: e.id, by: p.id, ally: true, pts: K.pts });
        room.fx({ k: 'announce', text: `¡FUEGO AMIGO! ${p.name} le dio a un aliado`, sfx: 'lose' });
        return;
      }
      const pts = K.pts + (head ? 50 : 0);
      room.addScore(p, pts);
      teamScore += pts;
      kills++;
      p.kills++;
      p.streak++;
      if (p.streak === 5 && !p.streakReady) {
        p.streakReady = true;
        if (!p.bot) room.send(p.id, { type: 'fx', k: 'streakReady' });
      }
      room.fx({ k: 'enDown', p: e.p, id: e.id, by: p.id, head, pts });
    }

    return {
      teamMode: 'coop',
      initData() {
        return { windows: B.windows.map((w) => ({ c: w.c, n: w.n, w: w.w, y0: w.y0, y1: w.y1, wall: w.wall })), wallH: B.wallH, theme };
      },
      fireCooldown: (p) => W.WEAPONS[p.arms.w].cd,
      canShoot: (p) => p.down <= 0 && W.canFire(p),
      rays: (p, o, d) => W.spreadRays(room, d, p.arms.w),
      onMessage(p, msg) {
        if (W.armsMessage(p, msg)) return;
        if (msg.type === 'grenade' && p.grenades > 0 && p.down <= 0 && Array.isArray(msg.o) && Array.isArray(msg.d)) {
          p.grenades--;
          const d = V.norm(msg.d.slice(0, 3));
          room.spawn({ k: 'gr', p: msg.o.slice(0, 3), v: V.add(V.mul(d, 6), [0, 1.5, 0]), t: 0, by: p.id, out: false });
        }
        if (msg.type === 'streak' && p.streakReady) {
          p.streakReady = false;
          p.streak = 0;
          const targets = [...room.ents.values()].filter((e) => e.k === 'en' && e.kind !== 'aliado').slice(0, 4);
          room.fx({ k: 'strike', by: p.id, ps: targets.map((e) => e.p) });
          room.fx({ k: 'announce', text: `¡${p.name} llamó al dron de apoyo!`, sfx: 'streak' });
          targets.forEach((e) => killEnemy(e, p, false));
        }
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
          if (p.bot && p.arms.ammo[p.arms.w] <= 0) p.arms.reloadT = p.arms.reloadT || W.RELOAD_SEC;
        }
        const enemies = [...room.ents.values()].filter((e) => e.k === 'en' && e.kind !== 'aliado');
        if (!toSpawn && !enemies.length && !bomb) {
          breakT -= dt;
          if (breakT <= 0) {
            for (const p of room.players.values()) p.grenades = Math.min(3, p.grenades + 1);
            startWave();
            breakT = 4;
          }
        }
        spawnAcc += dt;
        const maxActive = Math.min(8, 2 + n + Math.floor(wave / 3)); // máx. 8 a la vez (rendimiento Quest 2)
        if (toSpawn > 0 && spawnAcc > 1.1 && enemies.length < maxActive) {
          spawnAcc = 0;
          if (spawnEnemy(wave >= 2 && room.rand() < 0.2 + wave * 0.03 ? 'pesado' : 'soldado')) toSpawn--;
        }
        // Aliados: en modo mixto aparecen siempre; en los demás, en oleadas de rescate.
        allyAcc += dt;
        const allyEvery = theme === 'mixto' ? 7 : wave % 2 === 0 ? 9 : 999;
        if (allyAcc > allyEvery && wave > 0) {
          allyAcc = 0;
          spawnAlly();
        }

        for (const e of [...room.ents.values()]) {
          if (e.k === 'en') this.enemyTick(e, dt);
          else if (e.k === 'bul') this.bulletTick(e, dt);
          else if (e.k === 'gr') this.grenadeTick(e, dt);
          else if (e.k === 'bomb') this.bombTick(e, dt);
        }
      },
      enemyTick(e, dt) {
        e.t -= dt;
        if (e.kind === 'aliado') {
          const k = Math.min(1, (e.t * -1) / e.dur);
          e.p = V.lerp(e.from, e.to, k);
          if (k >= 1) room.remove(e.id);
          return;
        }
        const K = KINDS[e.kind];
        const range = (a) => a[0] + room.rand() * (a[1] - a[0]);
        if (e.st === 'enter' && e.t <= 0) {
          e.st = 'cover';
          e.t = range(K.cover) * 0.6;
        } else if (e.st === 'cover' && e.t <= 0) {
          e.st = 'expose';
          e.t = range(K.expose);
          e.shots = K.shots;
          e.fireT = 0.6 + room.rand() * 0.4;
        } else if (e.st === 'expose') {
          e.fireT -= dt;
          if (e.fireT <= 0 && e.shots > 0) {
            e.shots--;
            e.fireT = e.kind === 'pesado' ? 0.35 : 0.7;
            this.enemyFire(e);
          }
          if (e.t <= 0) {
            e.st = 'cover';
            e.t = range(K.cover);
          }
        }
        const target = e.st === 'expose' ? HEAD_STAND : HEAD_CROUCH;
        e.head += (target - e.head) * Math.min(1, dt * 8);
      },
      enemyFire(e) {
        const alive = [...room.players.values()].filter((p) => p.down <= 0);
        if (!alive.length) return;
        const t = alive[Math.floor(room.rand() * alive.length)];
        const from = [e.p[0], e.head - 0.15, e.p[2]];
        const aim = V.add(t.head, [(room.rand() - 0.5) * 0.5, (room.rand() - 0.5) * 0.4 - 0.2, (room.rand() - 0.5) * 0.5]);
        const v = V.mul(V.norm(V.sub(aim, from)), 3.2);
        room.spawn({ k: 'bul', p: from, v, t: 0, target: t.id, crossed: false });
        room.fx({ k: 'enFire', p: from, id: e.id });
      },
      bulletTick(b, dt) {
        const prev = b.p;
        b.p = V.add(b.p, V.mul(b.v, dt));
        b.t += dt;
        // ¿Cruzó la pared? Solo pasa por las ventanas.
        if (!b.crossed) {
          const seg = V.sub(b.p, prev);
          const len = V.len(seg);
          const hit = len > 0 && wallHit(B, prev, V.mul(seg, 1 / len));
          if (hit && hit.t <= len) {
            if (!hit.through) {
              room.remove(b.id);
              room.fx({ k: 'spark', p: hit.p });
              return;
            }
            b.crossed = true;
          }
        }
        for (const p of room.players.values()) {
          if (p.down > 0) continue;
          const body = [p.head[0], p.head[1] - 0.45, p.head[2]];
          if (V.dist(b.p, p.head) < 0.2 || V.dist(b.p, body) < 0.27) {
            room.remove(b.id);
            damagePlayer(p, 15, 'bala');
            return;
          }
        }
        if (b.t > 4) room.remove(b.id);
      },
      grenadeTick(g, dt) {
        const prev = g.p;
        g.v = V.add(g.v, [0, -9.8 * dt, 0]);
        g.p = V.add(g.p, V.mul(g.v, dt));
        g.t += dt;
        const seg = V.sub(g.p, prev);
        const len = V.len(seg);
        if (!g.out && len > 0) {
          const hit = wallHit(B, prev, V.mul(seg, 1 / len));
          if (hit && hit.t <= len) {
            if (hit.through) g.out = true;
            else {
              // rebota en la pared (suave) y cae adentro
              g.p = prev;
              g.v = V.mul(g.v, -0.3);
            }
          }
        }
        if (g.p[1] <= 0.05 || g.t > 2.2) {
          room.remove(g.id);
          const by = room.players.get(g.by);
          room.fx({ k: 'boom', p: [g.p[0], Math.max(0.1, g.p[1]), g.p[2]], s: 1.4, out: g.out });
          if (!g.out) return; // adentro: sin efecto (simulación de entrenamiento)
          for (const e of [...room.ents.values()]) {
            if (e.k !== 'en' || V.dist([e.p[0], 0, e.p[2]], [g.p[0], 0, g.p[2]]) > 1.4) continue;
            e.hp -= 4;
            if (e.hp <= 0 && by) killEnemy(e, by, false);
          }
        }
      },
      bombTick(b, dt) {
        if (b.t < b.fly) {
          b.t += dt;
          const k = Math.min(1, b.t / b.fly);
          b.p = V.add(V.lerp(b.from, b.to, k), [0, Math.sin(k * Math.PI) * 0.8, 0]);
          return;
        }
        b.timer -= dt;
        // Desactivar: cualquier mano (o cabeza agachada) cerca de la bomba
        let near = null;
        for (const p of room.players.values()) {
          if (p.down > 0) continue;
          if ([p.hand, p.left].filter(Boolean).some((h) => V.dist(h, b.p) < 0.4)) near = p;
        }
        if (near) {
          b.prog += dt / 3;
          b.who = near.id;
        } else b.prog = Math.max(0, b.prog - dt * 0.5);
        if (b.prog >= 1) {
          room.remove(b.id);
          bomb = null;
          bombsDefused++;
          room.addScore(near, 300);
          teamScore += 300;
          room.fx({ k: 'announce', text: `¡${near.name} desactivó la bomba! +300`, big: true, sfx: 'win' });
          room.fx({ k: 'defused', p: b.p });
        } else if (b.timer <= 0) {
          room.remove(b.id);
          bomb = null;
          teamScore -= 200;
          room.fx({ k: 'boom', p: b.p, s: 2.5, bomb: true });
          room.fx({ k: 'announce', text: '¡LA BOMBA EXPLOTÓ!', big: true, sfx: 'lose' });
          for (const p of room.players.values()) damagePlayer(p, 60, 'bomba');
        }
      },
      onShoot(p, o, d) {
        const wh = wallHit(B, o, d);
        let best = null;
        for (const e of room.ents.values()) {
          if (e.k !== 'en') continue;
          for (const hb of hitboxes(e)) {
            const t = V.raySphere(o, d, hb.c, hb.r);
            if (t != null && (!best || t < best.t)) best = { t, e, part: hb.part };
          }
        }
        // La pared bloquea si se cruza antes del objetivo y no es por la ventana
        if (best && wh && wh.t < best.t && !wh.through) return { t: wh.t, wall: true };
        if (!best) return { t: wh ? wh.t : 8 };
        const e = best.e;
        const dmg = W.WEAPONS[p.arms.w].dmg * (best.part === 'head' ? 2 : 1);
        e.hp -= dmg;
        if (e.hp <= 0) killEnemy(e, p, best.part === 'head');
        else room.fx({ k: 'enHit', p: V.add(o, V.mul(d, best.t)), id: e.id, by: p.id });
        return { hit: true, t: best.t };
      },
      botTarget(b) {
        if (b.down > 0) return null;
        const list = [...room.ents.values()].filter((e) => e.k === 'en' && e.kind !== 'aliado' && e.st === 'expose');
        if (bomb && bomb.t >= bomb.fly) {
          // el bot camina hacia la bomba
          b.bot.wp = [bomb.p[0], b.head[1], bomb.p[2]];
          b.left = bomb.p.slice();
        }
        if (!list.length) return null;
        const e = list[Math.floor(room.rand() * list.length)];
        return [e.p[0], e.head - 0.3, e.p[2]];
      },
      playerExtras(p) {
        return { hp: Math.max(0, Math.round(p.hp)), dn: p.down > 0 ? 1 : 0, gr: p.grenades, sr: p.streakReady ? 1 : 0, ...W.armsExtras(p) };
      },
      serialize(e) {
        const r = (a) => a.map((v) => Math.round(v * 1000) / 1000);
        if (e.k === 'en') return { i: e.id, k: 'en', s: e.kind, sk: e.sk, p: r(e.p), hd: Math.round(e.head * 100) / 100, st: e.st, f: e.face, hp: e.hp };
        if (e.k === 'bul') return { i: e.id, k: 'bul', p: r(e.p), v: r(e.v) };
        if (e.k === 'gr') return { i: e.id, k: 'gr', p: r(e.p), v: r(e.v) };
        return { i: e.id, k: 'bomb', p: r(e.p), tm: Math.ceil(e.timer), pr: Math.round(e.prog * 100) / 100, landed: e.t >= e.fly ? 1 : 0 };
      },
      extra() {
        return { wave, team: teamScore, kills, bomb: bomb ? Math.ceil(bomb.timer) : null };
      },
      results() {
        return { title: `Oleada ${wave} · ${kills} bajas`, team: teamScore, wave, kills, bombsDefused, allyHits };
      },
    };
  },
};

