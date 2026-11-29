// DUELO DE LUZ — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';

const POWER = {
  rapid: { name: 'RÁFAGA', color: '#ffd23f' },
  triple: { name: 'TRIPLE', color: '#ff3df2' },
  shield: { name: 'ESCUDO MÁX', color: '#3ef3ff' },
};

function makePower(kind) {
  const g = new THREE.Group();
  const col = POWER[kind].color;
  const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.3 });
  if (kind === 'rapid') {
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 10), mat);
      c.position.y = -0.06 + i * 0.06;
      c.rotation.z = i % 2 ? 0.4 : -0.4;
      g.add(c);
    }
  } else if (kind === 'triple') {
    [-0.06, 0, 0.06].forEach((x) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), mat);
      s.position.x = x;
      g.add(s);
    });
  } else {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 6), mat);
    h.rotation.x = Math.PI / 2;
    g.add(h);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.008, 6, 36), new THREE.MeshBasicMaterial({ color: col }));
  g.add(ring);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 4), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.4 }));
  pillar.position.y = -0.6;
  g.add(pillar);
  g.userData.ring = ring;
  return g;
}

export default {
  id: 'duelo',
  title: 'Duelo de Luz',
  age: '13+',
  instructions: ['Gatillo: disparar · Grip izquierdo: escudo', 'Cabeza = 2 puntos, cuerpo = 1 punto', 'Camina hacia los potenciadores para tomarlos', 'Camina, no corras: comparten el mismo espacio'],
  music: 'duel',
  style: {
    blaster: 'duel',
    color: '#ff3df2',
    laser: false, // en PvP no hay mira láser: puntería real
    shield: true,
    fireCooldown: 0.32,
    env: { top: '#14052e', bottom: '#3a0b4a', floor: '#0d0618', grid: '#ff3df2', neon: ['#ff3df2', '#3ef3ff'] },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId, colors } = ctx;
    const group = new THREE.Group();
    arena.add(group);
    const sync = new EntitySync(group, {
      create: (e) => makePower(e.s),
      update(o, e, dt, time) {
        o.rotation.y += dt * 2;
        o.userData.ring.rotation.x = time * 2;
        o.children[0].position.y = Math.sin(time * 3) * 0.02;
      },
    });
    let last = null;
    let me = null;
    let wasDown = false;
    const name = (id) => (last && last.pl.find((p) => p.i === id)?.n) || id;

    return {
      targets: [],
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
        me = s.pl.find((p) => p.i === meId) || null;
        if (me) {
          const down = !!me.dn;
          engine.canFire = !down;
          engine.downTint = down;
          if (down && engine.shieldOn) engine.setShield(false);
          if (!down && wasDown) engine.showBanner('¡De vuelta al juego!', '#7dffb0', 1.2);
          wasDown = down;
          engine.fireCooldown = me.pw === 'rapid' ? 0.12 : 0.32;
          engine.setMyColor(colors[me.t % colors.length]);
        }
      },
      onFx(f) {
        if (f.k === 'tag') {
          fx.burst(f.p, '#ffffff', { count: 30, speed: 2, size: 0.04, colors: ['#ffffff', '#ff3df2', '#3ef3ff'] });
          fx.ring(f.p, '#ffffff', { to: 0.4 });
          if (f.id === meId) {
            engine.flashScreen('#ff2050', 0.6);
            engine.haptic(1, 300);
            audio.play('down');
            engine.showBanner(`Te dio ${name(f.by)}${f.head ? ' (¡a la cabeza!)' : ''}`, '#ff7799', 2.5);
          } else if (f.by === meId) {
            audio.play('tag');
            engine.haptic(0.9, 120);
            fx.popup(f.p, f.head ? `¡CABEZA! +${f.pts}` : `+${f.pts}`, f.head ? '#ffd23f' : '#ffffff', f.head ? 64 : 56);
          } else audio.play('spark');
        } else if (f.k === 'block') {
          fx.ring(f.p, '#3ef3ff', { to: 0.35, life: 0.3 });
          fx.burst(f.p, '#3ef3ff', { count: 12, speed: 1.5, size: 0.03 });
          audio.play('block');
          if (f.id === meId && engine.offCtrl) engine.haptic(0.7, 80, engine.offCtrl);
        } else if (f.k === 'pickup') {
          fx.burst(f.p, POWER[f.s].color, { count: 40, speed: 1.2, size: 0.04, gravity: 1 });
          if (f.id === meId) {
            audio.play('pickup');
            engine.showBanner(`¡${POWER[f.s].name}!`, POWER[f.s].color, 1.8, true);
            engine.haptic(0.8, 150);
          }
        } else if (f.k === 'respawn') {
          audio.play('respawn');
        }
      },
      localShot(r) {
        const c = me ? colors[me.t % colors.length] : '#ff3df2';
        audio.play('laser');
        const rays = [r.d];
        if (me && me.pw === 'triple') {
          const up = new THREE.Vector3(0, 1, 0);
          rays.push(r.d.clone().applyAxisAngle(up, 0.07), r.d.clone().applyAxisAngle(up, -0.07));
        }
        rays.forEach((d) => fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(d, 6).toArray(), c, 0.008, 0.15));
      },
      update(dt, time) {
        sync.tick(dt, time);
        const s = last;
        if (!s) return;
        const sorted = [...s.pl].sort((a, b) => b.s - a.s);
        const pos = me ? sorted.findIndex((p) => p.i === meId) + 1 : 0;
        const ts = s.x && s.x.ts;
        engine.hudTop.draw(`${s.tl}|${me && me.s}|${pos}|${me && me.en}|${me && me.pw}|${ts}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(25,5,40,0.65)');
          if (ts) text(c, `${ts[0]} - ${ts[1]}`, 30, h / 2, 44, '#fff', 'left');
          else text(c, me ? `${pos}º · ${me.s} pts` : '', 30, h / 2, 44, '#fff', 'left');
          text(c, fmtTime(s.tl), w / 2 - 20, h / 2, 50, '#fff');
          const en = me ? me.en : 1;
          const bx = w - 260;
          roundRect(c, bx, h / 2 - 16, 220, 32, 16, 'rgba(255,255,255,0.15)');
          roundRect(c, bx, h / 2 - 16, Math.max(32, 220 * en), 32, 16, me && me.pw === 'shield' ? '#7dffff' : '#3ef3ff');
          text(c, me && me.pw ? POWER[me.pw].name : 'ESCUDO', bx + 110, h / 2, 24, '#001');
        });
      },
      dispose() {
        sync.clear();
        arena.remove(group);
        engine.canFire = true;
        engine.downTint = false;
      },
    };
  },
};
