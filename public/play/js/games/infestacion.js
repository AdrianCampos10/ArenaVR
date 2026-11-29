// INFESTACIÓN (+18) — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';
import { Gore } from '../gore.js';
import { makeMonster, animateMonster, detachPart, loadCustomModels } from '../monsters.js';
import { makeHumanoidAvatar, mulberry } from '../models.js';
import { hash } from './bastion.js';

const WEAPONS = {
  pistola: { name: 'PISTOLA', cd: 0.25, sfx: 'gun' },
  escopetaPesada: { name: 'ESCOPETA', cd: 0.85, sfx: 'shotgun', pellets: 9 },
  asalto: { name: 'RIFLE DE ASALTO', cd: 0.095, sfx: 'gun' },
};
const ORDER = ['pistola', 'escopetaPesada', 'asalto'];

function wallTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = mulberry(13);
  g.fillStyle = '#3a3936';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const v = 40 + r() * 40;
    g.fillStyle = `rgba(${v},${v},${v - 5},0.3)`;
    g.fillRect(r() * 256, r() * 256, 2, 2);
  }
  // manchas de humedad y sangre seca, marcas de manos
  for (let i = 0; i < 10; i++) {
    g.fillStyle = 'rgba(20,18,15,0.35)';
    g.fillRect(r() * 256, 0, 8 + r() * 20, 256);
  }
  for (let i = 0; i < 5; i++) {
    const x = r() * 220;
    const y = r() * 200;
    g.fillStyle = 'rgba(90,5,5,0.75)';
    for (let f = 0; f < 4; f++) g.fillRect(x + f * 7, y, 5, 22 + r() * 60);
    g.beginPath();
    g.ellipse(x + 12, y + 4, 14, 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default {
  id: 'infestacion',
  title: 'Infestación',
  age: '18+',
  instructions: [
    'Los monstruos entran por las brechas de las paredes',
    'Tu arma tiene linterna: ilumina antes de disparar',
    'A = cambiar arma · golpe con la otra mano = recargar',
    'CONTENIDO +18: violencia gráfica, sangre y terror',
  ],
  music: 'horror',
  style: {
    blaster: 'pistola',
    color: '#ffffff',
    laser: false,
    fireCooldown: 0.25,
    virtual: true,
    env: { top: '#040406', bottom: '#0c0b0b', floor: '#1c1b19', grid: '#242320', stars: false },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId } = ctx;
    const group = new THREE.Group();
    arena.add(group);
    const gore = new Gore(arena);
    gore.walls = engine.arenaSize;
    let me = null;
    let last = null;
    let hb = 0;
    let groanT = 2;

    // Oscuridad + niebla
    const saved = { hemi: engine.hemi.intensity, sun: engine.sun.intensity, fog: engine.scene.fog };
    engine.hemi.intensity = 0.25;
    engine.sun.intensity = 0.04;
    engine.scene.fog = new THREE.Fog('#050505', 1.5, 8);
    // Tono cinematográfico (evita que la linterna "queme" los colores de cerca)
    saved.tone = engine.renderer.toneMapping;
    saved.exposure = engine.renderer.toneMappingExposure;
    engine.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    engine.renderer.toneMappingExposure = 0.9;

    // Linterna en el arma
    const flashlight = new THREE.SpotLight('#ffe9c8', 12, 9, 0.42, 0.6, 2);
    flashlight.position.set(0, 0.02, -0.1);
    const flTarget = new THREE.Object3D();
    flTarget.position.set(0, 0, -2);
    engine.blasterHolder.add(flashlight, flTarget);
    flashlight.target = flTarget;
    const muzzleLight = new THREE.PointLight('#ffb35a', 0, 4, 2);
    engine.blasterHolder.add(muzzleLight);
    const flashSprite = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    engine.blasterHolder.add(flashSprite);
    let muzzleT = 0;

    // Sangre en la pantalla al recibir daño
    const bloodCanvas = document.createElement('canvas');
    bloodCanvas.width = bloodCanvas.height = 256;
    const bg = bloodCanvas.getContext('2d');
    const r = mulberry(9);
    // viñeta oscura en los bordes + gotas que escurren
    const vig = bg.createRadialGradient(128, 128, 60, 128, 128, 180);
    vig.addColorStop(0, 'rgba(60,0,0,0)');
    vig.addColorStop(1, 'rgba(70,0,0,0.85)');
    bg.fillStyle = vig;
    bg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) {
      const side = Math.floor(r() * 4);
      const x = side === 0 ? r() * 40 : side === 1 ? 216 + r() * 40 : r() * 256;
      const y = side === 2 ? r() * 40 : side === 3 ? 216 + r() * 40 : r() * 256;
      const rad = 2 + r() * 9;
      const gr = bg.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(110,4,4,0.9)');
      gr.addColorStop(0.7, 'rgba(80,0,0,0.75)');
      gr.addColorStop(1, 'rgba(60,0,0,0)');
      bg.fillStyle = gr;
      bg.beginPath();
      bg.arc(x, y, rad, 0, Math.PI * 2);
      bg.fill();
      if (r() < 0.6) {
        bg.fillStyle = 'rgba(85,0,0,0.7)';
        bg.fillRect(x - rad * 0.25, y, rad * 0.5, 10 + r() * 40); // escurrimiento
      }
    }
    const bloodTex = new THREE.CanvasTexture(bloodCanvas);
    const bloodScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: bloodTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    bloodScreen.position.z = -0.21;
    bloodScreen.renderOrder = 1001;
    engine.camera.add(bloodScreen);

    // Compañeros: sobrevivientes humanos con linterna
    engine.avatarFactory = (p, color) => makeHumanoidAvatar(p.n, { skin: 'h', band: '#d8c27a', armor: '#3b3d35', labelColor: 'rgba(60,50,30,0.8)', seed: hash(p.i) });

    // Casquillos
    const shells = [];
    const shellGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.02, 6);
    const shellMat = new THREE.MeshStandardMaterial({ color: '#c9a043', metalness: 0.9, roughness: 0.3 });
    function ejectShell() {
      const b = engine.blaster;
      if (!b.userData.ejector) return;
      const p = arena.worldToLocal(b.localToWorld(b.userData.ejector.clone()));
      const right = new THREE.Vector3(1, 0.6, 0.2).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(arena.getWorldQuaternion(new THREE.Quaternion()).invert());
      const m = new THREE.Mesh(shellGeo, weaponOf() === 'escopetaPesada' ? new THREE.MeshStandardMaterial({ color: '#a8231c', roughness: 0.6 }) : shellMat);
      if (weaponOf() === 'escopetaPesada') m.scale.set(2.2, 2.6, 2.2);
      m.position.copy(p);
      group.add(m);
      shells.push({ m, v: right.multiplyScalar(1.5 + Math.random()), t: 0, bounced: false });
      if (shells.length > 40) group.remove(shells.shift().m);
    }

    function buildWorld(data) {
      const { w, l } = engine.arenaSize;
      const H = 2.6;
      const T = 0.15;
      const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95 });
      const holeMat = new THREE.MeshBasicMaterial({ color: '#000000' });
      const debrisMat = new THREE.MeshStandardMaterial({ color: '#2d2b28', roughness: 1 });
      const walls = [
        { axis: 'z', at: -w / 2, len: l, n: 1 },
        { axis: 'z', at: w / 2, len: l, n: -1 },
        { axis: 'x', at: -l / 2, len: w, n: 1 },
        { axis: 'x', at: l / 2, len: w, n: -1 },
      ];
      walls.forEach((wall) => {
        // Brechas de esta pared
        const holes = data.breaches
          .filter((b) => (wall.axis === 'z' ? Math.sign(b[0]) === Math.sign(wall.at) && Math.abs(b[0]) > w / 2 : Math.sign(b[2]) === Math.sign(wall.at) && Math.abs(b[2]) > l / 2))
          .map((b) => (wall.axis === 'z' ? b[2] : b[0]))
          .sort((a, b) => a - b);
        let cursor = -wall.len / 2;
        const seg = (a0, a1, y0, y1) => {
          if (a1 - a0 < 0.02) return;
          const m = new THREE.Mesh(new THREE.BoxGeometry(wall.axis === 'z' ? T : a1 - a0, y1 - y0, wall.axis === 'z' ? a1 - a0 : T), wallMat);
          const mid = (a0 + a1) / 2;
          const off = wall.at - (wall.n * T) / 2;
          m.position.set(wall.axis === 'z' ? off : mid, (y0 + y1) / 2, wall.axis === 'z' ? mid : off);
          group.add(m);
        };
        holes.forEach((hc) => {
          const hw = 0.5;
          seg(cursor, hc - hw, 0, H);
          seg(hc - hw, hc + hw, 2.0, H); // dintel roto
          cursor = hc + hw;
          // escombros y fondo oscuro de la brecha
          const off = wall.at - wall.n * 0.6;
          const back = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), holeMat);
          back.position.set(wall.axis === 'z' ? wall.at - wall.n * 1.6 : hc, 1.0, wall.axis === 'z' ? hc : wall.at - wall.n * 1.6);
          back.lookAt(0, 1, 0);
          group.add(back);
          for (let i = 0; i < 6; i++) {
            const d = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05 + Math.random() * 0.12, 0), debrisMat);
            const a = hc + (Math.random() - 0.5) * 1.2;
            d.position.set(wall.axis === 'z' ? off + (Math.random() - 0.5) * 0.6 : a, 0.05, wall.axis === 'z' ? a : off + (Math.random() - 0.5) * 0.6);
            group.add(d);
          }
          // luz de emergencia roja parpadeante en cada brecha
          // En Quest 2 solo 2 luces reales; el resto es un foco rojo pintado (más barato).
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2010' }));
          lamp.position.set(wall.axis === 'z' ? wall.at - wall.n * 0.05 : hc, 2.15, wall.axis === 'z' ? hc : wall.at - wall.n * 0.05);
          group.add(lamp);
          if (engine.lowSpec && emergency.length >= 2) return;
          const red = new THREE.PointLight('#ff2010', 2.5, 3.5, 2);
          red.position.set(wall.axis === 'z' ? wall.at - wall.n * 0.4 : hc, 2.1, wall.axis === 'z' ? hc : wall.at - wall.n * 0.4);
          red.userData.flicker = Math.random() * 10;
          group.add(red);
          emergency.push(red);
        });
        seg(cursor, wall.len / 2, 0, H);
      });
      // charcos viejos de sangre en el piso
      for (let i = 0; i < 6; i++) gore.decal([(Math.random() - 0.5) * w * 0.8, 0.002, (Math.random() - 0.5) * l * 0.8], [0, 1, 0], 0.4 + Math.random() * 0.5, '#3a0505', false);
    }
    const emergency = [];

    const corpses = [];
    const sync = new EntitySync(group, {
      create(e) {
        if (e.k === 'acid') {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: '#9cff3a' }));
          return m;
        }
        const m = makeMonster(e.s, e.sd);
        m.userData.lostApplied = new Set();
        audio.play(e.s === 'bruto' ? 'roar' : e.s === 'corredor' ? 'screech' : 'groan');
        return m;
      },
      update(o, e, dt, time) {
        if (e.k === 'acid') return;
        o.rotation.y = e.y;
        animateMonster(o, e.st, time, dt);
        // Partes ya perdidas (al conectarse tarde)
        (e.l || []).forEach((part) => {
          if (!o.userData.lostApplied.has(part)) {
            o.userData.lostApplied.add(part);
            detachPart(o, part);
          }
        });
      },
      remove(o, e) {
        if (o.userData.dying) {
          corpses.push({ o, t: 0, dir: o.userData.dying });
          return;
        }
        group.remove(o);
      },
    });

    const weaponOf = () => (me && me.w) || 'pistola';
    const send = (m) => ctx.net.send(m);

    function throwPart(o, part, dir) {
      if (o.userData.lostApplied && o.userData.lostApplied.has(part)) return;
      o.userData.lostApplied && o.userData.lostApplied.add(part);
      const obj = o.userData.parts[part];
      if (!obj) return;
      const wp = arena.worldToLocal(obj.getWorldPosition(new THREE.Vector3()));
      const copy = detachPart(o, part);
      if (!copy) return;
      const d = dir || [0, 0, 1];
      gore.chunk(copy, wp.toArray(), [d[0] * 2.5 + (Math.random() - 0.5), 2 + Math.random() * 1.5, d[2] * 2.5 + (Math.random() - 0.5)]);
      gore.spray(wp.toArray(), [d[0], 0.6, d[2]], 60, 3);
      // chorro desde el muñón durante un momento
      const stump = wp.toArray();
      for (let i = 1; i <= 6; i++) setTimeout(() => gore.spray([stump[0], stump[1], stump[2]], [0, 1, 0], 12, 1.6), i * 120);
      audio.play('splatter');
    }

    return {
      targets: [],
      onInit(data) {
        buildWorld(data);
        loadCustomModels(['caminante', 'corredor', 'bruto', 'escupidor']);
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
      },
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
        me = s.pl.find((p) => p.i === meId) || null;
        if (me) {
          engine.setBlasterStyle(me.w, '#ffffff');
          engine.fireCooldown = WEAPONS[me.w].cd;
          engine.canFire = !me.dn && !me.rl && me.am > 0;
          engine.downTint = !!me.dn;
          // la linterna se mueve con el arma (setBlasterStyle cambia el modelo, no el soporte)
        }
      },
      onFx(f) {
        if (f.k === 'gore') {
          const d = f.dir || [0, 0, 1];
          gore.spray(f.p, d, f.big ? 45 : 20, f.big ? 3 : 2.2);
          gore.spray(f.p, [-d[0], -d[1], -d[2]], 6, 1);
          if (f.by === meId) {
            engine.haptic(0.5, 40);
            audio.play('gore');
          }
        } else if (f.k === 'sever') {
          const o = sync.get(f.id);
          if (o) throwPart(o, f.part, f.dir);
        } else if (f.k === 'moDie') {
          const o = sync.get(f.id);
          if (o) {
            o.userData.dying = f.dir || [0, 0, 1];
            if (f.part === 'head') throwPart(o, 'head', f.dir);
          }
          const base = [f.p[0], f.kind === 'corredor' ? 0.5 : 1.2, f.p[2]];
          gore.spray(base, f.dir, f.kind === 'bruto' ? 120 : 60, 3);
          gore.decal([f.p[0], 0.002, f.p[2]], [0, 1, 0], f.kind === 'bruto' ? 1.2 : 0.7);
          audio.play('splatter');
          if (f.by === meId) {
            fx.popup([f.p[0], 1.9, f.p[2]], f.part === 'head' ? `¡CABEZA! +${f.pts}` : `+${f.pts}`, f.part === 'head' ? '#ff4444' : '#ddd', f.part === 'head' ? 60 : 50);
            engine.haptic(0.9, 120);
          }
        } else if (f.k === 'acidSplash') {
          fx.burst(f.p, '#9cff3a', { count: 20, speed: 1, size: 0.04 });
          gore.decal([f.p[0], 0.003, f.p[2]], [0, 1, 0], 0.3, '#3a7a10');
        } else if (f.k === 'spit') {
          audio.play('orb');
        } else if (f.k === 'pHit' && f.id === meId) {
          bloodScreen.material.opacity = Math.min(0.8, bloodScreen.material.opacity + 0.35);
          engine.flashScreen('#600000', 0.35);
          engine.haptic(1, 220);
          if (engine.offCtrl) engine.haptic(1, 220, engine.offCtrl);
          audio.play('hurt');
        } else if (f.k === 'swipe') {
          audio.play(Math.random() < 0.5 ? 'groan' : 'screech');
        } else if (f.k === 'pDown' && f.id === meId) {
          engine.showBanner('Te derribaron… vuelves en 6 s', '#ff5555', 5);
          audio.play('down');
        } else if (f.k === 'respawn') {
          bloodScreen.material.opacity = 0;
          audio.play('respawn');
        }
      },
      localShot(r) {
        const W = WEAPONS[weaponOf()];
        audio.play(W.sfx);
        muzzleT = 0.06;
        const b = engine.blaster;
        const mz = b.userData.muzzle;
        muzzleLight.position.copy(mz);
        flashSprite.position.copy(mz).add(new THREE.Vector3(0, 0, -0.04));
        flashSprite.rotation.z = Math.random() * Math.PI;
        ejectShell();
        const n = W.pellets || 1;
        for (let i = 0; i < n; i++) {
          const d = r.d.clone();
          if (n > 1) d.add(new THREE.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12)).normalize();
          fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(d, 6).toArray(), '#ffdc9a', 0.003, 0.05);
        }
        fx.burst(r.muzzle.toArray(), '#888888', { count: 4, speed: 0.3, size: 0.05, life: 0.5, gravity: 0.4 });
        if (b.userData.pump) {
          const p = b.userData.pump;
          setTimeout(() => (p.position.z += 0.05), 250);
          setTimeout(() => (p.position.z -= 0.05), 450);
        }
      },
      update(dt, time) {
        sync.tick(dt, time);
        gore.update(dt);
        // destello del disparo
        muzzleT = Math.max(0, muzzleT - dt);
        muzzleLight.intensity = muzzleT > 0 ? 6 : 0;
        flashSprite.material.opacity = muzzleT > 0 ? 1 : 0;
        // luces de emergencia parpadeantes
        emergency.forEach((l) => {
          l.userData.flicker += dt;
          l.intensity = Math.sin(l.userData.flicker * 3) > 0.2 || Math.random() < 0.02 ? 2.5 : 0.3;
        });
        // casquillos
        for (const s of shells) {
          if (s.t > 3) continue;
          s.t += dt;
          s.v.y -= 9.8 * dt;
          s.m.position.addScaledVector(s.v, dt);
          s.m.rotation.x += dt * 20;
          if (s.m.position.y < 0.01) {
            s.m.position.y = 0.01;
            if (!s.bounced) audio.play('shell');
            s.bounced = true;
            s.v.multiplyScalar(0.3);
            s.v.y = Math.abs(s.v.y) * 0.3;
          }
        }
        // cadáveres caen y se quedan un rato
        for (let i = corpses.length - 1; i >= 0; i--) {
          const c = corpses[i];
          c.t += dt;
          c.o.rotation.x = -Math.min(Math.PI / 2, c.t * 3);
          c.o.position.y = Math.max(-0.1, -c.t * 0.05);
          if (c.t > 10) {
            c.o.position.y -= dt * 0.2;
            if (c.t > 13) {
              group.remove(c.o);
              corpses.splice(i, 1);
            }
          }
        }
        bloodScreen.material.opacity = Math.max(0, bloodScreen.material.opacity - dt * 0.12);
        // latido con poca vida
        if (me && me.hp < 35 && !me.dn) {
          hb -= dt;
          if (hb <= 0) {
            hb = 0.9;
            audio.play('heartbeat');
          }
        }
        // gruñidos de ambiente
        groanT -= dt;
        if (groanT <= 0 && sync.map.size) {
          groanT = 2 + Math.random() * 4;
          audio.play('groan');
        }
        const s = last;
        if (!s) return;
        const x = s.x || {};
        engine.hudTop.draw(`${s.tl}|${x.wave}|${x.team}|${me && [me.hp, me.w, me.am, me.rl, me.dn].join()}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(20,4,4,0.72)');
          const hp = me ? me.hp : 100;
          roundRect(c, 24, 22, 150, 26, 13, 'rgba(255,255,255,0.12)');
          roundRect(c, 24, 22, Math.max(26, 1.5 * hp), 26, 13, hp > 50 ? '#c8c8c8' : hp > 25 ? '#d07020' : '#c01010');
          text(c, `${hp}`, 99, 35, 22, '#000');
          if (me) text(c, me.rl ? 'RECARGANDO…' : `${WEAPONS[me.w].name} ${me.am}/${me.mg}`, 24, 82, 26, me.am === 0 ? '#ff5555' : '#ddd', 'left', 700, 260);
          text(c, `NOCHE ${x.wave || 1}`, w / 2, 40, 36, '#ff3b3b');
          text(c, fmtTime(s.tl), w / 2, 86, 30, '#bbb');
          text(c, `${x.team || 0} pts`, w - 24, 40, 32, '#e0c070', 'right');
          text(c, `${x.kills || 0} abatidos`, w - 24, 86, 24, '#aaa', 'right', 600);
        });
      },
      dispose() {
        sync.clear();
        corpses.forEach((c) => group.remove(c.o));
        arena.remove(group);
        gore.dispose();
        engine.blasterHolder.remove(flashlight, flTarget, muzzleLight, flashSprite);
        engine.camera.remove(bloodScreen);
        engine.hemi.intensity = saved.hemi;
        engine.sun.intensity = saved.sun;
        engine.scene.fog = saved.fog;
        engine.renderer.toneMapping = saved.tone;
        engine.renderer.toneMappingExposure = saved.exposure;
        engine.avatarFactory = null;
        engine.clearAvatars();
        engine.canFire = true;
        engine.downTint = false;
      },
    };
  },
};
