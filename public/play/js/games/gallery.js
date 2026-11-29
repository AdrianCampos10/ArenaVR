// FERIA DE TIRO — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';

function faceTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  // Tablero redondo de feria
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = kind === 'friend' ? '#e8eef8' : '#ff4d6d';
  g.beginPath();
  g.arc(128, 128, 112, 0, Math.PI * 2);
  g.fill();
  if (kind === 'alien') {
    g.fillStyle = '#7dff6a';
    g.beginPath();
    g.ellipse(128, 136, 74, 86, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    [[-30, 0.5], [30, -0.5]].forEach(([x, r]) => {
      g.beginPath();
      g.ellipse(128 + x, 120, 22, 34, r, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(120, 108, 6, 0, Math.PI * 2);
    g.arc(180, 108, 6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#111';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(128, 175, 18, 0.2, Math.PI - 0.2);
    g.stroke();
    // antenas
    g.strokeStyle = '#7dff6a';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(100, 60);
    g.lineTo(80, 24);
    g.moveTo(156, 60);
    g.lineTo(176, 24);
    g.stroke();
  } else {
    // Astronauta amigo: casco con visor y señal de "NO"
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(128, 128, 84, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2b6cff';
    g.beginPath();
    g.ellipse(128, 124, 56, 42, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    g.ellipse(106, 108, 14, 8, -0.5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ff2a2a';
    g.lineWidth = 14;
    g.beginPath();
    g.arc(128, 128, 104, 0, Math.PI * 2);
    g.moveTo(54, 54);
    g.lineTo(202, 202);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default {
  id: 'feria',
  title: 'Feria de Tiro',
  age: '8+',
  instructions: ['Dispara a los aliens que aparecen en las paredes', '¡NO le des a los astronautas! (-20)', 'Aciertos seguidos = combo x2, x3, x4 · Platillo dorado = 50'],
  music: 'paint',
  style: {
    blaster: 'robot',
    color: '#ffcf6b',
    laser: false,
    fireCooldown: 0.28,
    env: { top: '#2b1055', bottom: '#ff8a5f', floor: '#2a1c2e', grid: '#6b4a7a', neon: ['#ffcf6b', '#ff4d6d'] },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId, colors } = ctx;
    const group = new THREE.Group();
    arena.add(group);
    const texAlien = faceTexture('alien');
    const texFriend = faceTexture('friend');
    const boardGeo = new THREE.CircleGeometry(0.17, 32);
    const matAlien = new THREE.MeshBasicMaterial({ map: texAlien, side: THREE.DoubleSide, transparent: true });
    const matFriend = new THREE.MeshBasicMaterial({ map: texFriend, side: THREE.DoubleSide, transparent: true });
    const stickMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.8 });

    // Rieles de feria en las paredes (decorativos)
    const { w, l } = engine.arenaSize;
    const railMat = new THREE.MeshBasicMaterial({ color: '#ffcf6b', transparent: true, opacity: 0.5 });
    for (const y of [0.95, 1.4, 1.85]) {
      [
        [-w / 2, y, 0, l, Math.PI / 2],
        [w / 2, y, 0, l, Math.PI / 2],
        [0, y, -l / 2, w, 0],
        [0, y, l / 2, w, 0],
      ].forEach(([x, yy, z, len, ry]) => {
        const r = new THREE.Mesh(new THREE.BoxGeometry(len - 0.4, 0.015, 0.015), railMat);
        r.position.set(x, yy - 0.2, z);
        r.rotation.y = ry;
        group.add(r);
      });
    }

    function makeTarget(e) {
      const g = new THREE.Group();
      if (e.s === 'gold') {
        const saucer = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 12), new THREE.MeshStandardMaterial({ color: '#ffd23f', metalness: 0.8, roughness: 0.2, emissive: '#553300' }));
        saucer.scale.set(1, 0.3, 1);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#9ff', transparent: true, opacity: 0.7 }));
        dome.position.y = 0.04;
        const lights = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 24), new THREE.MeshBasicMaterial({ color: '#fff7a8' }));
        lights.rotation.x = Math.PI / 2;
        g.add(saucer, dome, lights);
        g.userData.spin = saucer;
        return g;
      }
      const pivot = new THREE.Group(); // gira desde abajo al aparecer
      const board = new THREE.Mesh(boardGeo, e.s === 'friend' ? matFriend : matAlien);
      board.position.y = 0.2;
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.012), stickMat);
      stick.position.y = 0.0;
      pivot.add(board, stick);
      pivot.position.y = -0.2;
      g.add(pivot);
      g.userData.pivot = pivot;
      // Orienta el tablero hacia el centro de la arena (el grupo aún está en el origen)
      g.lookAt(e.n[0], 0, e.n[2]);
      return g;
    }

    const sync = new EntitySync(group, {
      create: makeTarget,
      update(o, e, dt, time, age) {
        if (o.userData.spin) {
          o.userData.spin.rotation.y += dt * 6;
          o.position.y += Math.sin(time * 5) * 0.002;
          return;
        }
        // Se levanta al inicio y se acuesta al final de su vida
        const up = Math.min(1, age / 0.25) * Math.min(1, Math.max(0, (e.l - e.a) / 0.25));
        o.userData.pivot.rotation.x = (1 - up) * -Math.PI / 2;
      },
      remove(o) {
        group.remove(o);
      },
    });

    let last = null;
    return {
      targets: [],
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
      },
      onFx(f) {
        if (f.k === 'tgHit') {
          const mine = f.by === meId;
          if (f.kind === 'friend') {
            fx.burst(f.p, '#ff2a2a', { count: 30, speed: 1.5, size: 0.04 });
            if (mine) {
              audio.play('hurt');
              engine.flashScreen('#ff0000', 0.3);
              fx.popup(f.p, '-20 ¡Era un astronauta!', '#ff6b6b', 48);
              engine.haptic(1, 200);
            }
            return;
          }
          const gold = f.kind === 'gold';
          fx.burst(f.p, gold ? '#ffd23f' : '#7dff6a', { count: gold ? 70 : 30, speed: gold ? 2.5 : 1.6, size: 0.04, colors: gold ? ['#ffd23f', '#fff7a8', '#ffffff'] : ['#7dff6a', '#ff4d6d', '#ffffff'] });
          fx.ring(f.p, '#ffffff', { to: 0.35, life: 0.3 });
          audio.play(gold ? 'win' : 'tag');
          if (mine) {
            fx.popup(f.p, f.mult > 1 ? `+${f.pts} x${f.mult}` : `+${f.pts}`, f.mult > 1 ? '#ffd23f' : '#ffffff', f.mult > 1 ? 64 : 56);
            engine.haptic(0.7, 70);
          }
        } else if (f.k === 'comboLost') {
          engine.showBanner('Combo perdido', '#ffb547', 1);
          audio.play('empty');
        }
      },
      localShot(r) {
        audio.play('blaster');
        fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(r.d, 4).toArray(), '#ffcf6b', 0.008, 0.12);
      },
      update(dt, time) {
        sync.tick(dt, time);
        const s = last;
        if (!s) return;
        const me = s.pl.find((p) => p.i === meId);
        const sorted = [...s.pl].sort((a, b) => b.s - a.s);
        const pos = me ? sorted.findIndex((p) => p.i === meId) + 1 : 0;
        engine.hudTop.draw(`${s.tl}|${me && me.s}|${me && me.mx}|${pos}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(40,10,40,0.65)');
          text(c, me ? `${pos}º · ${me.s} pts` : '', 30, h / 2, 42, '#fff', 'left');
          text(c, fmtTime(s.tl), w / 2 + 20, h / 2, 50, '#fff');
          if (me && me.mx > 1) text(c, `COMBO x${me.mx}`, w - 30, h / 2, 42, '#ffd23f', 'right');
        });
      },
      dispose() {
        sync.clear();
        arena.remove(group);
        texAlien.dispose();
        texFriend.dispose();
      },
    };
  },
};
