// Sala de juego genérica: corre en el servidor (fuente de verdad), recibe poses y
// disparos de los visores, resuelve impactos y transmite el estado a 15 Hz.
// Coordenadas de la arena: origen en el centro del piso, X a lo ancho, Z a lo largo, Y arriba.
const V = require('./vec');

const SNAPSHOT_HZ = 15;
const TEAM_COLORS = ['#ff8a1f', '#22c7ff', '#b45cff', '#3ee07a'];

class Room {
  constructor({ gameModule, players, duration, arena, send, bots = 0, seed, options = {} }) {
    this.mod = gameModule;
    // theme: 'robots' | 'humanos' | 'mixto'  ·  mode: modo de juego (si el juego tiene varios)
    this.options = { theme: 'robots', ...options };
    this.gameId = gameModule.id;
    this.arena = { w: arena.w, l: arena.l };
    this.duration = duration;
    this.introSec = Math.min(7, duration * 0.15);
    this.resultsSec = Math.min(9, duration * 0.15);
    this.elapsed = 0;
    this.send = send; // (playerId|null, msg) -> null = a todos (incluye espectadores)
    this.paused = false;
    this.phase = 'intro';
    this.players = new Map();
    this.ents = new Map();
    this.nextId = 1;
    this.snapAcc = 0;
    this.rand = mulberry32(seed || (Date.now() & 0xffffffff));
    this.final = null;

    const list = [...players];
    for (let i = 0; i < bots; i++) list.push({ id: `BOT-${i + 1}`, name: `Bot ${i + 1}`, bot: true });
    this.botsCount = bots;
    list.forEach((p, i) => this.addPlayer(p, i, list.length));
    this.game = gameModule.create(this);
    this.assignTeams();
    this.game.init?.();
  }

  // ---------- jugadores ----------
  addPlayer(p, index, total) {
    // Posición por defecto repartida a lo largo de la arena (se reemplaza con la pose real).
    const z = total > 1 ? -this.arena.l / 2 + 0.8 + (index * (this.arena.l - 1.6)) / (total - 1) : 0;
    const x = (index % 2 ? 1 : -1) * this.arena.w * 0.18;
    const yaw = z > 0 ? Math.PI : 0; // mirando hacia el centro
    this.players.set(p.id, {
      id: p.id,
      name: p.name || p.id,
      team: 0,
      score: 0,
      stats: { shots: 0, hits: 0 },
      head: [x, p.bot ? 1.55 + this.rand() * 0.15 : 1.6, z],
      yaw,
      hand: [x + 0.2, 1.3, z],
      dir: [0, 0, 1],
      left: null,
      lastShot: -99,
      bot: p.bot ? { wp: null, nextShot: 1 + this.rand() * 2, aimErr: 0.18 + this.rand() * 0.15 } : null,
    });
  }

  assignTeams() {
    const mode = this.game.teamMode || 'coop';
    const list = [...this.players.values()];
    list.forEach((p, i) => {
      if (mode === 'coop') p.team = 0;
      else if (mode === 'ffa') p.team = i;
      else if (mode === 'teams') p.team = list.length === 1 ? 0 : i % 2;
    });
  }

  teamColor(t) {
    return TEAM_COLORS[t % TEAM_COLORS.length];
  }

  // ---------- entidades ----------
  spawn(e) {
    e.id = this.nextId++;
    this.ents.set(e.id, e);
    return e;
  }

  remove(id) {
    this.ents.delete(id);
  }

  fx(msg, exceptPlayerId) {
    this.send(null, { type: 'fx', ...msg }, exceptPlayerId);
  }

  addScore(p, pts) {
    p.score = Math.max(0, p.score + pts);
  }

  // Punto aleatorio dentro de la arena (con margen).
  randomPoint(margin = 0.3, yMin = 0.8, yMax = 1.8) {
    return [
      (this.rand() - 0.5) * (this.arena.w - 2 * margin),
      yMin + this.rand() * (yMax - yMin),
      (this.rand() - 0.5) * (this.arena.l - 2 * margin),
    ];
  }

  // ---------- mensajes de los visores ----------
  onMessage(playerId, msg) {
    const p = this.players.get(playerId);
    if (!p || p.bot) return;
    if (msg.type === 'pose') {
      if (validVec(msg.h)) p.head = msg.h.slice(0, 3);
      if (typeof msg.y === 'number') p.yaw = msg.y;
      if (validVec(msg.r)) p.hand = msg.r.slice(0, 3);
      if (validVec(msg.rd)) p.dir = V.norm(msg.rd.slice(0, 3));
      p.left = validVec(msg.l) ? msg.l.slice(0, 3) : null;
    } else if (msg.type === 'shoot') {
      if (validVec(msg.o) && validVec(msg.d)) this.shoot(p, msg.o.slice(0, 3), V.norm(msg.d.slice(0, 3)));
    } else {
      this.game.onMessage?.(p, msg);
    }
  }

  shoot(p, o, d) {
    if (this.phase !== 'play' || this.paused) return;
    const cd = this.game.fireCooldown?.(p) ?? 0.3;
    if (this.elapsed - p.lastShot < cd * 0.85) return; // tolerancia por latencia
    if (this.game.canShoot && !this.game.canShoot(p)) return;
    p.lastShot = this.elapsed;
    p.stats.shots++;
    const rays = this.game.rays ? this.game.rays(p, o, d) : [d];
    for (const dir of rays) {
      const res = this.game.onShoot(p, o, dir) || {};
      const len = res.t != null ? res.t : 6;
      if (res.hit) p.stats.hits++;
      // El tirador ya dibujó su disparo localmente; los demás lo ven por este evento.
      this.fx({ k: 'shot', by: p.id, o: round(o), e: round(V.add(o, V.mul(dir, len))), c: p.team, hit: !!res.hit }, p.bot ? null : p.id);
    }
  }

  // ---------- ciclo ----------
  tick(dt) {
    if (this.paused || this.final) return;
    this.elapsed += dt;
    const left = this.duration - this.elapsed;
    const phase = this.elapsed < this.introSec ? 'intro' : left <= this.resultsSec ? 'results' : 'play';
    if (phase !== this.phase) {
      this.phase = phase;
      if (phase === 'play') this.fx({ k: 'announce', text: '¡YA!', big: true, sfx: 'go' });
      if (phase === 'results') this.finish();
    }
    if (this.phase === 'play') {
      this.game.tick(dt);
      this.tickBots(dt);
    } else if (this.phase === 'intro') {
      this.game.introTick?.(dt);
    }
    this.snapAcc += dt;
    if (this.snapAcc >= 1 / SNAPSHOT_HZ) {
      this.snapAcc = 0;
      this.send(null, this.snapshot());
    }
  }

  // Los bots son hologramas: nunca deben pararse encima de una persona real.
  humansNear(point, minDist) {
    for (const p of this.players.values()) {
      if (p.bot) continue;
      if (Math.hypot(p.head[0] - point[0], p.head[2] - point[2]) < minDist) return p;
    }
    return null;
  }

  tickBots(dt) {
    for (const b of this.players.values()) {
      if (!b.bot) continue;
      const st = b.bot;
      if (!st.wp || V.dist2(st.wp, b.head) < 0.05 || this.humansNear(st.wp, 1.1)) {
        for (let k = 0; k < 12; k++) {
          st.wp = this.randomPoint(0.5, b.head[1], b.head[1]);
          if (!this.humansNear(st.wp, 1.2)) break;
        }
      }
      // Holograma acorralado: se teletransporta lejos de las personas.
      if (this.humansNear(b.head, 0.85)) {
        const from = b.head.slice();
        for (let k = 0; k < 20; k++) {
          const p = this.randomPoint(0.4, b.head[1], b.head[1]);
          if (!this.humansNear(p, 1.5) || k === 19) {
            b.head = p;
            break;
          }
        }
        st.wp = null;
        this.fx({ k: 'teleport', a: round(from, 2), b: round(b.head, 2) });
        continue;
      }
      const step = V.sub(st.wp, b.head);
      const dist = V.len(step);
      const h = this.humansNear(b.head, 1.1);
      if (dist > 0.001 && !h) b.head = V.add(b.head, V.mul(step, Math.min(dist, 0.45 * dt) / dist));
      // Si una persona se acerca, el bot se aparta.
      if (h) {
        const away = V.norm([b.head[0] - h.head[0], 0, b.head[2] - h.head[2]]);
        b.head = V.add(b.head, V.mul(away, 0.6 * dt));
        b.head[0] = Math.max(-this.arena.w / 2 + 0.3, Math.min(this.arena.w / 2 - 0.3, b.head[0]));
        b.head[2] = Math.max(-this.arena.l / 2 + 0.3, Math.min(this.arena.l / 2 - 0.3, b.head[2]));
      }
      b.hand = [b.head[0] + Math.cos(b.yaw) * 0.2, b.head[1] - 0.3, b.head[2] - Math.sin(b.yaw) * 0.2];
      st.nextShot -= dt;
      const target = this.game.botTarget?.(b);
      if (target) {
        const aim = V.sub(target, b.hand);
        b.yaw = Math.atan2(aim[0], aim[2]);
        if (st.nextShot <= 0) {
          const [base, extra] = this.game.botFireDelay || [0.7, 0.9];
          st.nextShot = base + this.rand() * extra;
          const err = [(this.rand() - 0.5) * st.aimErr * 2, (this.rand() - 0.5) * st.aimErr * 2, (this.rand() - 0.5) * st.aimErr * 2];
          const dir = V.norm(V.add(aim, err));
          this.shoot(b, b.hand.slice(), dir);
        }
      }
    }
  }

  finish() {
    const ranking = [...this.players.values()]
      .sort((a, b) => b.score - a.score)
      .map((p) => ({ id: p.id, name: p.name, team: p.team, score: p.score, bot: !!p.bot, acc: p.stats.shots ? Math.min(100, Math.round((100 * p.stats.hits) / p.stats.shots)) : 0 }));
    const summary = this.game.results ? this.game.results(ranking) : {};
    this.final = null; // sigue corriendo la fase de resultados (animaciones)
    this.results = { gameId: this.gameId, ranking, ...summary };
    this.fx({ k: 'results', ...this.results, sfx: 'win' });
  }

  snapshot() {
    const ents = [];
    for (const e of this.ents.values()) ents.push(this.game.serialize ? this.game.serialize(e) : defaultSerialize(e));
    return {
      type: 'g',
      g: this.gameId,
      ph: this.phase,
      tl: Math.max(0, Math.ceil(this.duration - this.elapsed)),
      it: Math.max(0, Math.ceil(this.introSec - this.elapsed)),
      ents,
      pl: [...this.players.values()].map((p) => ({
        i: p.id,
        n: p.name,
        t: p.team,
        s: p.score,
        b: p.bot ? 1 : 0,
        h: round(p.head, 2),
        y: Math.round(p.yaw * 100) / 100,
        r: round(p.hand, 2),
        l: p.left ? round(p.left, 2) : null,
        ...(this.game.playerExtras ? this.game.playerExtras(p) : {}),
      })),
      x: this.game.extra ? this.game.extra() : {},
    };
  }

  // Datos estáticos que el cliente necesita al entrar (o al reconectar).
  initMessage() {
    return {
      type: 'ginit',
      g: this.gameId,
      arena: this.arena,
      teamMode: this.game.teamMode || 'coop',
      options: this.options,
      colors: TEAM_COLORS,
      data: this.game.initData ? this.game.initData() : {},
    };
  }
}

function defaultSerialize(e) {
  const o = { i: e.id, k: e.k, p: round(e.p) };
  if (e.v) o.v = round(e.v);
  if (e.r) o.r = Math.round(e.r * 100) / 100;
  if (e.c != null) o.c = e.c;
  if (e.hp != null) o.hp = e.hp;
  if (e.s != null) o.s = e.s;
  return o;
}

function validVec(a) {
  return Array.isArray(a) && a.length >= 3 && a.slice(0, 3).every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 50);
}

function round(v, d = 3) {
  const f = 10 ** d;
  return v.map((n) => Math.round(n * f) / f);
}

// PRNG determinístico (sirve para pruebas reproducibles).
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = { Room, TEAM_COLORS };
