// ESCUDO NOVA (13+, PvP por equipos, estilo arena sci-fi)
// Escudo de energía que se recarga + vida. Plasma (rompe escudos) y carabina (daña la
// vida). La Lanza de Fusión aparece en el centro. Modos: Eliminación, Rey de la Colina
// y Captura la Bandera (bases en cada extremo de la arena: ¡hay que caminar!).
// Apariencia: robots, humanos o mixto (en mixto solo un brazalete distingue a tu equipo
// y el fuego amigo está activo: ¡fíjate antes de disparar!).
const V = require('./vec');
const W = require('./weapons');

const MODES = ['eliminacion', 'colina', 'bandera'];
const MODE_NAMES = { eliminacion: 'Eliminación', colina: 'Rey de la Colina', bandera: 'Captura la Bandera' };
const BASE_DMG = 14;

module.exports = {
  id: 'nova',
  name: 'Escudo Nova',
  minAge: 13,
  description: 'Arena sci-fi por equipos: escudos, plasma, Lanza de Fusión. Eliminación, Colina o Bandera.',
  minPlayers: 1,
  maxPlayers: 4,
  themed: true,
  // Completa con bots hasta 4 jugadores (2 vs 2)
  autoBots: (humans) => Math.max(0, 4 - humans),
  create(room) {
    const theme = room.options.theme;
    const mixed = theme === 'mixto';
    const mode = MODES.includes(room.options.mode) ? room.options.mode : MODES[Math.floor(room.rand() * 3)];
    const hl = room.arena.l / 2;
    const ts = [0, 0];
    const bases = [[0, 0, -hl + 0.5], [0, 0, hl - 0.5]];
    const flags = [0, 1].map((t) => ({ team: t, home: true, carrier: null, p: [bases[t][0], 1.1, bases[t][2]], dropT: 0 }));
    let fusionAcc = 15;
    let zoneAcc = 0;
    let zoneOwner = -1;

    const list = [...room.players.values()];
    list.forEach((p, i) => {
      W.initArms(p, ['plasma', 'carabina']);
      Object.assign(p, {
        shield: 100,
        hp: 100,
        down: 0,
        inv: 0,
        sinceDmg: 99,
        kills: 0,
        sk: theme === 'humanos' ? 'h' : theme === 'robots' ? 'r' : room.rand() < 0.5 ? 'h' : 'r',
      });
    });

    const alive = (p) => p.down <= 0;
    const isEnemy = (a, b) => a.team !== b.team;

    function hitboxes(p) {
      return [
        { c: p.head, r: 0.14, part: 'head' },
        { c: [p.head[0], p.head[1] - 0.48, p.head[2]], r: 0.25, part: 'body' },
        { c: [p.head[0], p.head[1] - 0.9, p.head[2]], r: 0.2, part: 'body' },
      ];
    }

    function dropFlag(p) {
      for (const f of flags) {
        if (f.carrier === p.id) {
          f.carrier = null;
          f.p = [p.head[0], 0.9, p.head[2]];
          f.dropT = 10;
          room.fx({ k: 'announce', text: `Bandera ${f.team ? 'celeste' : 'naranja'} tirada`, sfx: 'alarm' });
        }
      }
    }

    function damage(target, by, weapon, part) {
      const Wp = W.WEAPONS[weapon];
      const friendly = !isEnemy(target, by);
      if (friendly && !mixed) return false;
      const mult = friendly ? 0.5 : 1;
      target.sinceDmg = 0;
      if (target.shield > 0) {
        target.shield -= BASE_DMG * Wp.shieldMult * mult;
        if (target.shield < 0) {
          target.hp += target.shield * (Wp.hpMult / Wp.shieldMult);
          target.shield = 0;
          room.fx({ k: 'shieldBreak', id: target.id, p: target.head });
        }
      } else {
        target.hp -= BASE_DMG * Wp.hpMult * (part === 'head' ? 1.5 : 1) * mult;
      }
      if (target.hp <= 0) {
        target.hp = 0;
        target.down = 4;
        target.shieldOn = false;
        dropFlag(target);
        if (friendly) {
          room.addScore(by, -1);
          room.fx({ k: 'announce', text: `¡FUEGO AMIGO! ${by.name} derribó a ${target.name}`, sfx: 'lose' });
        } else {
          room.addScore(by, 1);
          by.kills++;
          if (mode === 'eliminacion') ts[by.team]++;
        }
        room.fx({ k: 'tag', id: target.id, by: by.id, p: target.head, head: part === 'head', pts: friendly ? -1 : 1, ff: friendly });
      } else {
        room.fx({ k: 'nHit', id: target.id, by: by.id, p: target.head, sh: target.shield > 0 ? 1 : 0, ff: friendly });
      }
      return true;
    }

    return {
      teamMode: 'teams',
      botFireDelay: [0.9, 1.1],
      initData() {
        return { mode, modeName: MODE_NAMES[mode], bases, mixed, theme };
      },
      fireCooldown: (p) => W.WEAPONS[p.arms.w].cd,
      canShoot: (p) => alive(p) && W.canFire(p),
      rays: (p, o, d) => W.spreadRays(room, d, p.arms.w),
      onMessage(p, msg) {
        if (msg.type === 'weapon' && msg.w === 'fusion' && !p.arms.list.includes('fusion')) return;
        W.armsMessage(p, msg);
      },
      tick(dt) {
        for (const p of room.players.values()) {
          W.armsTick(p, dt);
          // La Lanza de Fusión se va al vaciarse
          if (p.arms.w === 'fusion' && p.arms.ammo.fusion <= 0) {
            p.arms.list = ['plasma', 'carabina'];
            p.arms.w = 'plasma';
            p.arms.reloadT = 0;
          }
          if (p.down > 0) {
            p.down -= dt;
            if (p.down <= 0) {
              p.hp = 100;
              p.shield = 100;
              p.inv = 2;
              if (!p.bot) room.send(p.id, { type: 'fx', k: 'respawn' });
            }
            continue;
          }
          if (p.inv > 0) p.inv -= dt;
          p.sinceDmg += dt;
          if (p.sinceDmg > 3 && p.shield < 100) p.shield = Math.min(100, p.shield + 45 * dt);
        }

        // Lanza de Fusión en el centro
        fusionAcc += dt;
        const fusion = [...room.ents.values()].find((e) => e.k === 'fu');
        if (!fusion && fusionAcc > 30) {
          fusionAcc = 0;
          room.spawn({ k: 'fu', p: [0, 1.1, 0] });
          room.fx({ k: 'announce', text: '¡LANZA DE FUSIÓN en el centro!', sfx: 'magic' });
        }
        if (fusion) {
          for (const p of room.players.values()) {
            if (!alive(p) || p.arms.list.includes('fusion')) continue;
            if ([p.head, p.hand, p.left].filter(Boolean).some((q) => V.dist(q, fusion.p) < 0.35)) {
              room.remove(fusion.id);
              p.arms.list = ['plasma', 'carabina', 'fusion'];
              p.arms.ammo.fusion = 3;
              p.arms.w = 'fusion';
              room.fx({ k: 'pickup', id: p.id, s: 'fusion', p: fusion.p });
              break;
            }
          }
        }

        if (mode === 'colina') {
          const inZone = [...room.players.values()].filter((p) => alive(p) && Math.hypot(p.head[0], p.head[2]) < 0.75);
          const teams = new Set(inZone.map((p) => p.team));
          zoneOwner = teams.size === 1 ? [...teams][0] : teams.size > 1 ? -2 : -1;
          zoneAcc += dt;
          if (zoneAcc >= 1) {
            zoneAcc = 0;
            if (zoneOwner >= 0) {
              ts[zoneOwner]++;
              inZone.forEach((p) => room.addScore(p, 1));
            }
          }
        }

        if (mode === 'bandera') {
          for (const f of flags) {
            if (f.carrier) {
              const c = room.players.get(f.carrier);
              f.p = [c.head[0], c.head[1] + 0.35, c.head[2]];
              // ¿Llegó a su base con su propia bandera en casa?
              const home = bases[c.team];
              if (flags[c.team].home && Math.hypot(c.head[0] - home[0], c.head[2] - home[2]) < 0.5) {
                ts[c.team]++;
                room.addScore(c, 3);
                f.carrier = null;
                f.home = true;
                f.p = [bases[f.team][0], 1.1, bases[f.team][2]];
                room.fx({ k: 'announce', text: `¡${c.name} capturó la bandera! +1 equipo ${c.team ? 'Celeste' : 'Naranja'}`, big: true, sfx: 'win' });
              }
              continue;
            }
            if (!f.home) {
              f.dropT -= dt;
              if (f.dropT <= 0) {
                f.home = true;
                f.p = [bases[f.team][0], 1.1, bases[f.team][2]];
              }
            }
            for (const p of room.players.values()) {
              if (!alive(p)) continue;
              const touch = [p.head, p.hand, p.left].filter(Boolean).some((q) => V.dist(q, f.p) < 0.4);
              if (!touch) continue;
              if (p.team !== f.team) {
                f.carrier = p.id;
                f.home = false;
                room.fx({ k: 'announce', text: `¡${p.name} tomó la bandera ${f.team ? 'celeste' : 'naranja'}!`, sfx: 'alarm' });
                break;
              } else if (!f.home) {
                f.home = true;
                f.p = [bases[f.team][0], 1.1, bases[f.team][2]];
                room.fx({ k: 'announce', text: `${p.name} regresó su bandera`, sfx: 'pickup' });
              }
            }
          }
        }
      },
      onShoot(p, o, d) {
        let best = null;
        for (const q of room.players.values()) {
          if (q.id === p.id || !alive(q)) continue;
          if (!mixed && !isEnemy(p, q)) continue;
          for (const hb of hitboxes(q)) {
            const t = V.raySphere(o, d, hb.c, hb.r);
            if (t != null && (!best || t < best.t)) best = { t, q, part: hb.part };
          }
        }
        if (!best) return { t: 8 };
        if (best.q.inv > 0) return { t: best.t };
        damage(best.q, p, p.arms.w, best.part);
        return { hit: isEnemy(p, best.q), t: best.t };
      },
      botTarget(b) {
        if (!alive(b)) return null;
        // Objetivo de movimiento según el modo
        if (mode === 'colina') b.bot.wp = room.rand() < 0.02 ? [(room.rand() - 0.5) * 0.8, b.head[1], (room.rand() - 0.5) * 0.8] : b.bot.wp;
        if (mode === 'bandera') {
          const mine = flags.find((f) => f.carrier === b.id);
          const enemyFlag = flags[1 - b.team];
          const goal = mine ? bases[b.team] : enemyFlag.p;
          if (room.rand() < 0.03) b.bot.wp = [goal[0], b.head[1], goal[2]];
          b.left = b.head.slice();
        }
        const enemies = [...room.players.values()].filter((q) => q.id !== b.id && alive(q) && isEnemy(b, q));
        if (!enemies.length) return null;
        enemies.sort((a, c) => V.dist2(a.head, b.head) - V.dist2(c.head, b.head));
        const t = enemies[0];
        // Arma correcta: plasma contra escudos, carabina contra la vida
        const want = b.arms.list.includes('fusion') ? 'fusion' : t.shield > 0 ? 'plasma' : 'carabina';
        if (b.arms.w !== want) W.armsMessage(b, { type: 'weapon', w: want });
        return [t.head[0], t.head[1] - 0.4, t.head[2]];
      },
      playerExtras(p) {
        return {
          sk: p.sk,
          sd: Math.round(p.shield),
          hp: Math.round(p.hp),
          dn: p.down > 0 ? 1 : 0,
          iv: p.inv > 0 ? 1 : 0,
          fl: flags.some((f) => f.carrier === p.id) ? 1 : 0,
          ...W.armsExtras(p),
        };
      },
      serialize(e) {
        return { i: e.id, k: e.k, p: e.p };
      },
      extra() {
        return {
          ts,
          mode,
          zone: zoneOwner,
          flags: mode === 'bandera' ? flags.map((f) => ({ p: f.p.map((v) => Math.round(v * 100) / 100), home: f.home, c: f.carrier })) : null,
        };
      },
      results() {
        const title = ts[0] === ts[1] ? '¡Empate!' : `¡Gana el equipo ${ts[0] > ts[1] ? 'Naranja' : 'Celeste'}!`;
        return { title: `${MODE_NAMES[mode]}: ${title}`, teamScores: ts, winnerTeam: ts[0] === ts[1] ? -1 : ts[0] > ts[1] ? 0 : 1 };
      },
    };
  },
};
