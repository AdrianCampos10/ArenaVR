// OPERACIÓN BASTIÓN — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';
import { makeHumanoid, makeHumanoidAvatar, makeEnvironment, mulberry } from '../models.js';
import { Gore } from '../gore.js';

export const WEAPONS = {
  rifle: { name: 'RIFLE', cd: 0.13, style: 'rifle', sfx: 'blaster', color: '#ffb547' },
  escopeta: { name: 'ESCOPETA', cd: 0.75, style: 'escopeta', sfx: 'boom', color: '#ff8a1f', pellets: 6 },
  precision: { name: 'PRECISIÓN', cd: 1.1, style: 'precision', sfx: 'laser', color: '#ff3344' },
};
const ORDER = ['rifle', 'escopeta', 'precision'];
const ENEMY = '#ff3344';
const ALLY = '#3ee07a';

function concreteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8a84';
  g.fillRect(0, 0, 128, 128);
  const r = mulberry(3);
  for (let i = 0; i < 900; i++) {
    const v = 110 + Math.floor(r() * 60);
    g.fillStyle = `rgba(${v},${v},${v - 6},0.35)`;
    g.fillRect(r() * 128, r() * 128, 2, 2);
  }
  g.strokeStyle = 'rgba(40,40,40,0.35)';
  g.lineWidth = 2;
  for (let y = 0; y < 128; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default {
  id: 'bastion',
  title: 'Operación Bastión',
  age: '12+',
  instructions: [
    'Defiende el búnker: dispara por las ventanas',
    'A = cambiar arma · golpea el blaster con la otra mano = recargar',
    'Gatillo izquierdo = granada · B = dron de apoyo (racha de 5)',
    'Brazalete VERDE = aliado: ¡no le dispares!',
  ],
  music: 'robots',
  style: {
    blaster: 'rifle',
    color: '#ffb547',
    laser: false,
    fireCooldown: 0.13,
    virtual: true,
    env: { top: '#3b3f5c', bottom: '#c98a5a', floor: '#4a4538', grid: '#5c5646', stars: false },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId } = ctx;
    const group = new THREE.Group();
    arena.add(group);
    let theme = 'robots';
    let me = null;
    let last = null;
    const concrete = concreteTexture();
    // Modo +18: sangre (humanos) o aceite (robots)
    const gore = ctx.options && ctx.options.gore ? new Gore(arena) : null;
    const fluid = (sk) => (sk === 'r' ? '#121212' : '#7a0a0a');

    // TV: vista desde arriba, dentro del búnker
    engine.tvView = { pos: [0, 4.2, -engine.arenaSize.l / 2 - 1.2], look: [0, 0.6, 0.8] };
    // Compañeros como soldados/robots según la apariencia elegida.
    engine.avatarFactory = (p, color) => makeHumanoidAvatar(p.n, { skin: p.sk || (theme === 'humanos' ? 'h' : 'r'), band: ALLY, armor: null, labelColor: 'rgba(30,90,50,0.8)', seed: hash(p.i) });

    function buildBunker(data) {
      theme = data.theme;
      const { w, l } = engine.arenaSize;
      const wallMat = new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.95 });
      const frameMat = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6, metalness: 0.5 });
      const H = data.wallH;
      const T = 0.12;
      // Construye cada pared por tramos, dejando huecos en las ventanas.
      const walls = [
        { n: [1, 0, 0], at: -w / 2, len: l, axis: 'z' },
        { n: [-1, 0, 0], at: w / 2, len: l, axis: 'z' },
        { n: [0, 0, 1], at: -l / 2, len: w, axis: 'x' },
        { n: [0, 0, -1], at: l / 2, len: w, axis: 'x' },
      ];
      walls.forEach((wall, wi) => {
        const wins = data.windows.filter((x) => x.wall === wi).map((x) => ({ a: wall.axis === 'z' ? x.c[2] : x.c[0], w: x.w, y0: x.y0, y1: x.y1 }));
        const box = (a0, a1, y0, y1) => {
          if (a1 - a0 < 0.01 || y1 - y0 < 0.01) return;
          const len = a1 - a0;
          const geo = new THREE.BoxGeometry(wall.axis === 'z' ? T : len, y1 - y0, wall.axis === 'z' ? len : T);
          const m = new THREE.Mesh(geo, wallMat);
          const mid = (a0 + a1) / 2;
          const off = wall.at - wall.n[0] * T / 2 - wall.n[2] * T / 2;
          m.position.set(wall.axis === 'z' ? off : mid, (y0 + y1) / 2, wall.axis === 'z' ? mid : off);
          group.add(m);
        };
        const sill = wins.length ? wins[0].y0 : H;
        const top = wins.length ? wins[0].y1 : H;
        box(-wall.len / 2, wall.len / 2, 0, sill);
        box(-wall.len / 2, wall.len / 2, top, H);
        let cursor = -wall.len / 2;
        wins.sort((a, b) => a.a - b.a).forEach((wn) => {
          box(cursor, wn.a - wn.w / 2, sill, top);
          cursor = wn.a + wn.w / 2;
          // marco de la ventana
          [[-1, 0], [1, 0]].forEach(([s]) => {
            const f = new THREE.Mesh(new THREE.BoxGeometry(wall.axis === 'z' ? T + 0.02 : 0.04, top - sill, wall.axis === 'z' ? 0.04 : T + 0.02), frameMat);
            const a = wn.a + (s * wn.w) / 2;
            const off = wall.at - wall.n[0] * T / 2 - wall.n[2] * T / 2;
            f.position.set(wall.axis === 'z' ? off : a, (sill + top) / 2, wall.axis === 'z' ? a : off);
            group.add(f);
          });
        });
        box(cursor, wall.len / 2, sill, top);
      });
      // Exterior: costales y escombros frente a las ventanas
      const r = mulberry(5);
      const bagMat = new THREE.MeshStandardMaterial({ color: '#8b7d5a', roughness: 1 });
      const rubbleMat = new THREE.MeshStandardMaterial({ color: '#5d5a52', roughness: 1 });
      data.windows.forEach((wn) => {
        for (let i = 0; i < 2; i++) {
          const out = 2.4 + r() * 2.5;
          const side = (r() - 0.5) * 2.5;
          const along = wn.n[0] !== 0 ? [0, 0, 1] : [1, 0, 0];
          const p = new THREE.Vector3(wn.c[0] - wn.n[0] * out + along[0] * side, 0, wn.c[2] - wn.n[2] * out + along[2] * side);
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.4 + r() * 0.8, 0.3 + r() * 0.7, 0.4 + r() * 0.6), r() < 0.5 ? bagMat : rubbleMat);
          m.position.copy(p).setY(0.2);
          m.rotation.y = r() * 3;
          group.add(m);
        }
      });
      // Lámparas del búnker
      const lamp = new THREE.PointLight('#ffd9a0', 1.2, 6);
      lamp.position.set(0, 2.2, 0);
      group.add(lamp);
    }

    function makeEnemy(e) {
      const role = e.s === 'aliado' ? ALLY : ENEMY;
      const h = makeHumanoid(e.sk, { band: role, seed: e.i });
      if (e.s === 'pesado') h.scale.setScalar(1.15);
      if (e.s === 'aliado' && h.userData.gun) h.userData.gun.rotation.x = 0.9; // arma abajo
      // contenedor en los pies; el humanoide (origen = cabeza) sube y baja adentro
      const c = new THREE.Group();
      c.rotation.y = Math.atan2(e.f[0], e.f[2]);
      h.position.y = e.hd;
      c.add(h);
      c.userData = { h, sensor: h.userData.sensor, sk: e.sk };
      return c;
    }

    const dying = [];
    const enemies = new EntitySync(group, {
      create(e) {
        if (e.k === 'en') return makeEnemy(e);
        if (e.k === 'bul') {
          const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.12, 4, 8), new THREE.MeshBasicMaterial({ color: '#ffb347' }));
          const glow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff6a00', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
          m.add(glow);
          return m;
        }
        if (e.k === 'gr') return new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshStandardMaterial({ color: '#3d4a2a', roughness: 0.6 }));
        if (e.k === 'bomb') {
          const g = new THREE.Group();
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 16), new THREE.MeshStandardMaterial({ color: '#333', metalness: 0.6, roughness: 0.4 }));
          const light = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff0000' }));
          light.position.y = 0.1;
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 40, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: ALLY, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = -0.07;
          const zone = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.4, 40), new THREE.MeshBasicMaterial({ color: '#ff3344', side: THREE.DoubleSide }));
          zone.rotation.x = -Math.PI / 2;
          zone.position.y = -0.075;
          g.add(body, light, ring, zone);
          g.userData = { light, ring };
          return g;
        }
        return null;
      },
      update(o, e, dt, time) {
        if (e.k === 'en') {
          // altura de la cabeza (agachado / asomado)
          o.userData.h.position.y += (e.hd - o.userData.h.position.y) * Math.min(1, dt * 10);
          return;
        }
        if (e.k === 'bul' && e.v) o.lookAt(o.position.x + e.v[0], o.position.y + e.v[1], o.position.z + e.v[2]), o.rotateX(Math.PI / 2);
        if (e.k === 'bomb') {
          const fast = e.tm < 6;
          o.userData.light.visible = Math.floor(time * (fast ? 8 : 2)) % 2 === 0;
          o.userData.ring.scale.setScalar(Math.max(0.01, e.pr));
          if (o.userData.lastTm !== e.tm && e.landed) {
            o.userData.lastTm = e.tm;
            audio.play('tick');
          }
        }
      },
      remove(o, e) {
        if (e.k === 'en') {
          dying.push({ o, t: 0 });
          return;
        }
        group.remove(o);
      },
    });

    const weaponOf = () => (me && me.w) || 'rifle';
    const send = (m) => ctx.net.send(m);

    return {
      targets: [],
      onInit(data) {
        buildBunker(data);
      },
      onAction(a) {
        if (!me) return;
        if (a.startsWith('weapon')) send({ type: 'weapon', w: ORDER[Number(a.slice(6)) - 1] });
        if (a === 'nextWeapon') send({ type: 'weapon', w: ORDER[(ORDER.indexOf(weaponOf()) + 1) % ORDER.length] });
        if (a === 'reload' && !me.rl && me.am < me.mg) {
          send({ type: 'reload' });
          audio.play('pickup');
          engine.haptic(0.4, 60);
        }
        if (a === 'grenade' && me.gr > 0 && !me.dn) {
          const r = engine.offRay();
          send({ type: 'grenade', o: r.o.toArray(), d: r.d.toArray() });
          audio.play('paintShot');
        }
        if (a === 'special' && me.sr) send({ type: 'streak' });
      },
      onSnapshot(s) {
        last = s;
        enemies.apply(s.ents);
        me = s.pl.find((p) => p.i === meId) || null;
        if (me) {
          const W = WEAPONS[me.w] || WEAPONS.rifle;
          engine.setBlasterStyle(W.style, W.color);
          engine.fireCooldown = W.cd;
          engine.canFire = !me.dn && !me.rl && me.am > 0;
          engine.downTint = !!me.dn;
        }
      },
      onFx(f) {
        if (f.k === 'enDown') {
          const dead = enemies.get(f.id);
          if (gore) {
            const sk = dead ? dead.userData.sk : 'h';
            const head = [f.p[0], f.head ? 1.6 : 1.25, f.p[2]];
            gore.spray(head, [-f.p[0] * 0.2, 0.4, -f.p[2] * 0.2], f.head ? 70 : 40, 2.6, fluid(sk));
            gore.decal([f.p[0], 0.003, f.p[2]], [0, 1, 0], 0.6, fluid(sk));
            if (sk === 'r') fx.burst(head, '#ffd27a', { count: 20, speed: 2, size: 0.03 });
            audio.play('splatter');
          }
          fx.burst(f.p.map((v, i) => (i === 1 ? 1.3 : v)), f.ally ? ALLY : '#ffffff', { count: 24, speed: 1.3, size: 0.035 });
          if (f.by === meId) {
            fx.popup([f.p[0], 1.9, f.p[2]], f.ally ? `${f.pts} ¡ALIADO!` : f.head ? `¡A LA CABEZA! +${f.pts}` : `+${f.pts}`, f.ally ? '#ff6b6b' : f.head ? '#ffd23f' : '#fff', f.head ? 60 : 52);
            audio.play(f.ally ? 'lose' : 'tag');
            engine.haptic(0.9, 100);
            if (f.ally) engine.flashScreen('#ff0000', 0.35);
          }
        } else if (f.k === 'enHit') {
          if (gore) {
            const o = enemies.get(f.id);
            gore.spray(f.p, null, 18, 1.8, fluid(o ? o.userData.sk : 'h'));
          }
          fx.burst(f.p, '#ffe9a0', { count: 8, speed: 1.2, size: 0.025, life: 0.3 });
          const o = enemies.get(f.id);
          if (o && o.userData.sensor) {
            o.userData.sensor.material.color.set('#ffffff');
            setTimeout(() => o.userData.sensor && o.userData.sensor.material.color.set(ENEMY), 120);
          }
          if (f.by === meId) audio.play('spark');
        } else if (f.k === 'enFire') {
          fx.burst(f.p, '#ffcc66', { count: 6, speed: 0.6, size: 0.05, life: 0.12, gravity: 0 });
          audio.play('blaster');
        } else if (f.k === 'spark') {
          fx.burst(f.p, '#ffd27a', { count: 8, speed: 1, size: 0.02, life: 0.25 });
        } else if (f.k === 'pHit' && f.id === meId) {
          engine.flashScreen('#ff0000', f.why === 'bomba' ? 0.7 : 0.4);
          engine.haptic(1, 150);
          if (engine.offCtrl) engine.haptic(1, 150, engine.offCtrl);
          audio.play('hurt');
        } else if (f.k === 'pDown' && f.id === meId) {
          engine.showBanner('¡Te derribaron! Vuelves en 5 s', '#ff7777', 4);
          audio.play('down');
        } else if (f.k === 'respawn') {
          engine.showBanner('¡De vuelta al combate!', ALLY, 1.5);
          audio.play('respawn');
        } else if (f.k === 'boom') {
          const s = f.s || 1;
          fx.burst(f.p, '#ffaa33', { count: Math.round(40 * s), speed: 2.2 * s, size: 0.06, gravity: -1, colors: ['#ffdd55', '#ff7722', '#ffffff', '#555555'] });
          fx.ring(f.p, '#ffcc66', { to: 0.8 * s, life: 0.5 });
          audio.play('boom', { s: Math.min(2, s) });
        } else if (f.k === 'streakReady') {
          engine.showBanner('¡DRON DE APOYO LISTO! Presiona B', '#ffd23f', 3, true);
          audio.play('streak');
          engine.haptic(0.8, 300);
        } else if (f.k === 'strike') {
          (f.ps || []).forEach((p, i) =>
            setTimeout(() => {
              fx.tracer([p[0], 6, p[2]], [p[0], 1.2, p[2]], '#ffd23f', 0.03, 0.3);
              fx.burst([p[0], 1.2, p[2]], '#ffaa33', { count: 50, speed: 2.5, size: 0.06, colors: ['#ffdd55', '#ff7722', '#fff'] });
              audio.play('boom', { s: 1.3 });
            }, i * 220)
          );
        } else if (f.k === 'defused') {
          fx.burst(f.p, ALLY, { count: 60, speed: 2, size: 0.04, gravity: 1 });
        }
      },
      localShot(r) {
        const W = WEAPONS[weaponOf()];
        audio.play(W.sfx, { s: 0.5 });
        fx.burst(r.muzzle.toArray(), '#ffe08a', { count: 4, speed: 0.4, size: 0.05, life: 0.06, gravity: 0 });
        const n = W.pellets || 1;
        for (let i = 0; i < n; i++) {
          const d = r.d.clone();
          if (n > 1) d.add(new THREE.Vector3((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.14)).normalize();
          fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(d, 5).toArray(), W.color, weaponOf() === 'precision' ? 0.012 : 0.006, 0.08);
        }
      },
      update(dt, time) {
        enemies.tick(dt, time);
        if (gore) gore.update(dt);
        for (let i = dying.length - 1; i >= 0; i--) {
          const d = dying[i];
          d.t += dt;
          d.o.rotation.x = -Math.min(1.4, d.t * 2.5);
          d.o.position.y -= dt * 0.8;
          if (d.t > 1) {
            group.remove(d.o);
            dying.splice(i, 1);
          }
        }
        const s = last;
        if (!s) return;
        const x = s.x || {};
        engine.hudTop.draw(`${s.tl}|${x.wave}|${x.team}|${x.bomb}|${me && [me.hp, me.w, me.am, me.rl, me.gr, me.sr, me.dn].join()}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(25,25,20,0.7)');
          const hp = me ? me.hp : 100;
          roundRect(c, 24, 22, 150, 26, 13, 'rgba(255,255,255,0.15)');
          roundRect(c, 24, 22, Math.max(26, 1.5 * hp), 26, 13, hp > 50 ? '#3ee07a' : hp > 25 ? '#ffb547' : '#ff3344');
          text(c, `${hp}`, 99, 35, 22, '#000');
          const W = me ? WEAPONS[me.w] : WEAPONS.rifle;
          if (me) text(c, me.rl ? 'RECARGANDO…' : `${W.name} ${me.am}/${me.mg}`, 24, 82, 28, me.am === 0 ? '#ff6b6b' : '#fff', 'left', 700, 240);
          text(c, x.bomb != null ? `¡BOMBA ${x.bomb}s!` : `Oleada ${x.wave || 1}`, w / 2, 40, 34, x.bomb != null ? '#ff4455' : '#fff');
          text(c, fmtTime(s.tl), w / 2, 86, 32, '#ddd');
          text(c, `${x.team || 0} pts`, w - 24, 40, 32, '#ffd23f', 'right');
          if (me) text(c, `${'● '.repeat(me.gr)}granadas${me.sr ? ' · DRON (B)' : ''}`, w - 24, 86, 24, me.sr ? '#ffd23f' : '#ccc', 'right', 600, 240);
        });
      },
      dispose() {
        enemies.clear();
        if (gore) gore.dispose();
        dying.forEach((d) => group.remove(d.o));
        arena.remove(group);
        engine.avatarFactory = null;
        engine.tvView = null;
        engine.clearAvatars();
        concrete.dispose();
        engine.canFire = true;
        engine.downTint = false;
      },
    };
  },
};

export function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h) % 1000;
}
