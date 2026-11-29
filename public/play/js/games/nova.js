// ESCUDO NOVA — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';
import { makeHumanoidAvatar } from '../models.js';
import { hash } from './bastion.js';
import { Gore } from '../gore.js';

const WEAPONS = {
  plasma: { name: 'PLASMA', cd: 0.22, style: 'plasma', sfx: 'laser', color: '#5bf0ff' },
  carabina: { name: 'CARABINA', cd: 0.14, style: 'carabina', sfx: 'blaster', color: '#ffd23f' },
  fusion: { name: 'LANZA DE FUSIÓN', cd: 1.2, style: 'fusion', sfx: 'boom', color: '#b45cff' },
};
const TEAM_NAMES = ['Naranja', 'Celeste'];
const NEUTRAL_ARMOR = ['#8a8f99', '#6f7684', '#a3a8b3'];

export default {
  id: 'nova',
  title: 'Escudo Nova',
  age: '13+',
  instructions: [
    'Plasma rompe escudos · Carabina daña la vida (A = cambiar)',
    'El escudo se recarga si no recibes daño 3 segundos',
    'Lanza de Fusión en el centro: ¡un disparo, una baja!',
    'Camina, no corras: comparten el mismo espacio',
  ],
  music: 'duel',
  style: {
    blaster: 'plasma',
    color: '#5bf0ff',
    laser: false,
    fireCooldown: 0.22,
    virtual: true,
    env: { top: '#0a1a3a', bottom: '#2a0b3e', floor: '#0b0f1e', grid: '#3ef3ff', neon: ['#3ef3ff', '#ff8a1f'], stars: true },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId, colors } = ctx;
    const group = new THREE.Group();
    arena.add(group);
    let mode = 'eliminacion';
    let mixed = false;
    let me = null;
    let last = null;
    let flagMeshes = [];
    let zone = null;
    const gore = ctx.options && ctx.options.gore ? new Gore(arena) : null;
    const skinOf = (id) => (last && last.pl.find((p) => p.i === id)?.sk) || 'r';
    const fluid = (id) => (skinOf(id) === 'h' ? '#7a0a0a' : '#121212');

    engine.avatarFactory = (p, color) =>
      makeHumanoidAvatar(p.n, {
        skin: p.sk || 'r',
        band: color, // el brazalete SIEMPRE dice el equipo
        // En mixto la armadura es neutra y el nombre no tiene color: ¡fíjate en el brazalete!
        armor: mixed ? NEUTRAL_ARMOR[hash(p.i) % 3] : new THREE.Color(color).multiplyScalar(0.55).getStyle(),
        labelColor: mixed ? 'rgba(40,40,50,0.75)' : color,
        visor: mixed ? '#cfe6ff' : color,
        ring: mixed ? '#9aa3b5' : color,
        seed: hash(p.i),
      });

    function build(data) {
      mode = data.mode;
      mixed = data.mixed;
      engine.clearAvatars();
      // Bases de equipo en cada extremo
      data.bases.forEach((b, t) => {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.04, 6), new THREE.MeshStandardMaterial({ color: colors[t], emissive: colors[t], emissiveIntensity: 0.4 }));
        pad.position.set(b[0], 0.02, b[2]);
        group.add(pad);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 6, 1, true), new THREE.MeshBasicMaterial({ color: colors[t], transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
        beam.position.set(b[0], 1.2, b[2]);
        group.add(beam);
      });
      if (mode === 'colina') {
        zone = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
        zone.position.y = 1.1;
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.78, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -1.09;
        zone.add(ring);
        group.add(zone);
      }
      if (mode === 'bandera') {
        flagMeshes = [0, 1].map((t) => {
          const g = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), new THREE.MeshStandardMaterial({ color: '#ddd' }));
          const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), new THREE.MeshBasicMaterial({ color: colors[t], side: THREE.DoubleSide }));
          cloth.position.set(0.14, 0.16, 0);
          g.add(pole, cloth);
          g.userData.cloth = cloth;
          group.add(g);
          return g;
        });
      }
      // Coberturas virtuales decorativas en las orillas (no estorban el centro)
      const { w, l } = engine.arenaSize;
      const coverMat = new THREE.MeshStandardMaterial({ color: '#1c2238', emissive: '#0a3a4a', emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.4 });
      [[-w / 2 - 0.2, -1.2], [w / 2 + 0.2, 1.2], [-w / 2 - 0.2, 1.4], [w / 2 + 0.2, -1.4]].forEach(([x, z]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, 0.8), coverMat);
        m.position.set(x, 0.65, z);
        group.add(m);
      });
    }

    const sync = new EntitySync(group, {
      create() {
        const g = new THREE.Group();
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: '#b45cff' }));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.01, 6, 32), new THREE.MeshBasicMaterial({ color: '#e5c2ff' }));
        g.add(core, ring);
        g.userData = { core, ring };
        return g;
      },
      update(o, e, dt, time) {
        o.userData.core.rotation.y += dt * 3;
        o.userData.ring.rotation.x = time * 2;
      },
    });

    const send = (m) => ctx.net.send(m);
    const list = () => (me && me.w === 'fusion' ? ['plasma', 'carabina', 'fusion'] : ['plasma', 'carabina']);

    return {
      targets: [],
      onInit(data) {
        build(data);
      },
      onAction(a) {
        if (!me) return;
        const L = list();
        if (a.startsWith('weapon')) {
          const w = L[Number(a.slice(6)) - 1];
          if (w) send({ type: 'weapon', w });
        }
        if (a === 'nextWeapon') send({ type: 'weapon', w: L[(L.indexOf(me.w) + 1) % L.length] });
        if (a === 'reload' && !me.rl && me.am < me.mg) {
          send({ type: 'reload' });
          audio.play('pickup');
        }
      },
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
        me = s.pl.find((p) => p.i === meId) || null;
        if (me) {
          const W = WEAPONS[me.w] || WEAPONS.plasma;
          engine.setBlasterStyle(W.style, mixed ? '#cfd6e6' : colors[me.t]);
          engine.fireCooldown = W.cd;
          engine.canFire = !me.dn && !me.rl && me.am > 0;
          engine.downTint = !!me.dn;
        }
        const x = s.x || {};
        if (zone) zone.material.color.set(x.zone >= 0 ? colors[x.zone] : x.zone === -2 ? '#ff3344' : '#ffffff');
        if (x.flags) x.flags.forEach((f, t) => flagMeshes[t] && flagMeshes[t].position.set(f.p[0], f.p[1] - 0.25, f.p[2]));
      },
      onFx(f) {
        if (gore && (f.k === 'nHit' && !f.sh)) gore.spray([f.p[0], f.p[1] - 0.3, f.p[2]], null, 16, 1.8, fluid(f.id));
        if (gore && f.k === 'tag') {
          gore.spray([f.p[0], f.p[1] - 0.2, f.p[2]], null, f.head ? 70 : 45, 2.6, fluid(f.id));
          gore.decal([f.p[0], 0.003, f.p[2]], [0, 1, 0], 0.55, fluid(f.id));
          audio.play('splatter');
        }
        if (f.k === 'nHit') {
          fx.burst(f.p, f.sh ? '#5bf0ff' : '#ff7744', { count: 10, speed: 1.2, size: 0.03, life: 0.3 });
          if (f.id === meId) {
            engine.flashScreen(f.sh ? '#3ef3ff' : '#ff2020', f.sh ? 0.12 : 0.28);
            engine.haptic(f.sh ? 0.4 : 0.8, 80);
            audio.play(f.sh ? 'block' : 'hurt');
          } else if (f.by === meId) {
            audio.play('spark');
            if (f.ff) engine.showBanner('¡Es de tu equipo! Mira el brazalete', '#ff7777', 1.5);
          }
        } else if (f.k === 'shieldBreak') {
          fx.ring(f.p, '#5bf0ff', { to: 0.5, life: 0.3 });
          if (f.id === meId) engine.showBanner('¡Sin escudo!', '#5bf0ff', 1);
        } else if (f.k === 'tag') {
          fx.burst(f.p, '#ffffff', { count: 40, speed: 2, size: 0.04, colors: ['#ffffff', '#b45cff', '#5bf0ff'] });
          if (f.id === meId) {
            engine.showBanner(f.ff ? 'Te derribó tu propio equipo…' : 'Derribado · vuelves en 4 s', '#ff7799', 3);
            audio.play('down');
            engine.haptic(1, 300);
          } else if (f.by === meId) {
            audio.play(f.ff ? 'lose' : 'tag');
            fx.popup(f.p, f.ff ? '-1 ¡FUEGO AMIGO!' : f.head ? '¡CABEZA! +1' : '+1', f.ff ? '#ff6b6b' : '#ffd23f', 58);
            engine.haptic(0.9, 120);
          }
        } else if (f.k === 'pickup' && f.id === meId) {
          engine.showBanner('¡LANZA DE FUSIÓN!', '#b45cff', 2, true);
          audio.play('pickup');
        } else if (f.k === 'respawn') {
          audio.play('respawn');
        }
      },
      localShot(r) {
        const W = WEAPONS[(me && me.w) || 'plasma'];
        audio.play(W.sfx, { s: 0.6 });
        fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(r.d, 6).toArray(), W.color, me && me.w === 'fusion' ? 0.03 : 0.009, me && me.w === 'fusion' ? 0.35 : 0.12);
      },
      update(dt, time) {
        sync.tick(dt, time);
        if (gore) gore.update(dt);
        flagMeshes.forEach((m) => (m.userData.cloth.rotation.y = Math.sin(time * 3) * 0.3));
        const s = last;
        if (!s) return;
        const x = s.x || {};
        const ts = x.ts || [0, 0];
        engine.hudTop.draw(`${s.tl}|${ts}|${me && [me.sd, me.hp, me.w, me.am, me.rl, me.fl, me.t].join()}|${x.zone}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(10,15,35,0.72)');
          const sd = me ? me.sd : 100;
          const hp = me ? me.hp : 100;
          roundRect(c, 24, 18, 170, 22, 11, 'rgba(255,255,255,0.12)');
          if (sd > 0) roundRect(c, 24, 18, Math.max(22, 1.7 * sd), 22, 11, '#5bf0ff');
          roundRect(c, 24, 46, 170, 16, 8, 'rgba(255,255,255,0.12)');
          roundRect(c, 24, 46, Math.max(16, 1.7 * hp), 16, 8, hp > 40 ? '#3ee07a' : '#ff3344');
          const W = me ? WEAPONS[me.w] : WEAPONS.plasma;
          if (me) text(c, me.rl ? 'RECARGANDO…' : `${W.name} ${me.am}`, 24, 88, 26, '#fff', 'left', 700, 220);
          text(c, `${ts[0]}`, w / 2 - 70, 40, 42, colors[0]);
          text(c, fmtTime(s.tl), w / 2, 40, 30, '#ddd');
          text(c, `${ts[1]}`, w / 2 + 70, 40, 42, colors[1]);
          const goal = mode === 'colina' ? 'Rey de la Colina' : mode === 'bandera' ? 'Captura la Bandera' : 'Eliminación';
          text(c, me && me.fl ? '¡LLEVA LA BANDERA A TU BASE!' : goal, w / 2, 88, 26, me && me.fl ? '#ffd23f' : '#9fb3ff', 'center', 800, 260);
          if (me) text(c, `Equipo ${TEAM_NAMES[me.t]}`, w - 24, 40, 28, colors[me.t], 'right');
          if (mixed) text(c, 'MIXTO · fuego amigo', w - 24, 88, 22, '#ffb547', 'right', 700, 200);
        });
      },
      dispose() {
        sync.clear();
        if (gore) gore.dispose();
        arena.remove(group);
        engine.avatarFactory = null;
        engine.clearAvatars();
        engine.canFire = true;
        engine.downTint = false;
      },
    };
  },
};
