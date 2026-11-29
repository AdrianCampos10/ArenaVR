// GUERRA DE PINTURA — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';

const GRAY = '#8b90a0';

// Textura de mancha de pintura generada por código.
function splatTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 44 + Math.sin(i * 2.7) * 8 + (i % 3 === 0 ? 14 : 0);
    g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  g.fill();
  for (let i = 0; i < 8; i++) {
    const a = i * 0.8;
    g.beginPath();
    g.arc(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54, 6 + (i % 3) * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

export default {
  id: 'pintura',
  title: 'Guerra de Pintura',
  age: '6+',
  instructions: ['Pinta las paredes con el color de tu equipo', 'Revienta los globos: ¡pintan un área grande!', 'Dispárale a Gotín, el duende gris que limpia la pintura'],
  music: 'paint',
  style: {
    blaster: 'paint',
    color: '#ff8a1f',
    laser: true,
    fireCooldown: 0.18,
    env: { top: '#7fd3ff', bottom: '#fff1d6', floor: '#f2dfbd', grid: '#ffffff', pillars: ['#ff5fa2', '#ffd23f', '#4cc9ff', '#5dff9b', '#b07cff'] },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId } = ctx;
    const group = new THREE.Group();
    arena.add(group);
    let tiles = [];
    let size = 0.42;
    let frames = null;
    let paint = null;
    let owner = '';
    const anim = new Map(); // idx -> t
    const colors = ctx.colors;
    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpS = new THREE.Vector3();
    const tmpP = new THREE.Vector3();
    const tmpC = new THREE.Color();
    const tex = splatTexture();

    function tileMatrix(i, scale) {
      const t = tiles[i];
      tmpP.set(t[0] + t[3] * 0.01, t[1], t[2] + t[4] * 0.01);
      const n = new THREE.Vector3(t[3], 0, t[4]);
      tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      tmpS.set(scale, scale, scale);
      return tmpM.compose(tmpP, tmpQ, tmpS);
    }

    function buildTiles(data) {
      tiles = data.tiles;
      size = data.size;
      const fgeo = new THREE.PlaneGeometry(size * 0.94, size * 0.94);
      frames = new THREE.InstancedMesh(fgeo, new THREE.MeshBasicMaterial({ color: '#dfe8ff', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }), tiles.length);
      // Pared de fondo (solo en VR; en realidad mixta se ve la pared real)
      if (!engine.passthrough) {
        const walls = new Map();
        tiles.forEach((t) => {
          const k = `${t[3]},${t[4]}`;
          const w = walls.get(k) || { n: [t[3], t[4]], min: [Infinity, Infinity], max: [-Infinity, -Infinity], p: t };
          const along = t[3] !== 0 ? t[2] : t[0];
          w.min = [Math.min(w.min[0], along), Math.min(w.min[1], t[1])];
          w.max = [Math.max(w.max[0], along), Math.max(w.max[1], t[1])];
          walls.set(k, w);
        });
        for (const w of walls.values()) {
          const len = w.max[0] - w.min[0] + size + 0.3;
          const hh = w.max[1] - w.min[1] + size + 0.3;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(len, hh), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
          const mid = (w.min[0] + w.max[0]) / 2;
          const y = (w.min[1] + w.max[1]) / 2;
          m.position.set(w.n[0] !== 0 ? w.p[0] - w.n[0] * 0.01 : mid, y, w.n[0] !== 0 ? mid : w.p[2] - w.n[1] * 0.01);
          m.lookAt(m.position.x + w.n[0], y, m.position.z + w.n[1]);
          group.add(m);
        }
      }
      const pgeo = new THREE.PlaneGeometry(size * 1.15, size * 1.15);
      paint = new THREE.InstancedMesh(pgeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }), tiles.length);
      for (let i = 0; i < tiles.length; i++) {
        frames.setMatrixAt(i, tileMatrix(i, 1));
        paint.setMatrixAt(i, tileMatrix(i, 0));
        paint.setColorAt(i, tmpC.set('#ffffff'));
      }
      group.add(frames, paint);
    }

    // Gotín, el duende gris
    function makeGoblin() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 16), new THREE.MeshStandardMaterial({ color: '#9aa0ad', roughness: 0.8 }));
      body.scale.set(1, 0.85, 0.7);
      g.add(body);
      [-0.065, 0.065].forEach((x) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
        eye.position.set(x, 0.04, 0.11);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), new THREE.MeshBasicMaterial({ color: '#111' }));
        pupil.position.set(0, 0, 0.035);
        eye.add(pupil);
        g.add(eye);
      });
      const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: '#333' }));
      mouth.position.set(0, -0.04, 0.12);
      mouth.rotation.z = Math.PI;
      g.add(mouth);
      const brush = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: '#c9b28a' }));
      brush.position.set(0.17, -0.08, 0.04);
      brush.rotation.z = 0.5;
      g.add(brush);
      g.userData.body = body;
      return g;
    }

    const sync = new EntitySync(group, {
      create(e) {
        if (e.k === 'gob') return makeGoblin();
        const g = new THREE.Group();
        const col = ['#ff5fa2', '#5dff9b', '#ffd23f'][e.c % 3];
        const b = new THREE.Mesh(new THREE.SphereGeometry(e.r, 20, 16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.05 }));
        b.scale.set(1, 1.18, 1);
        g.add(b);
        const knot = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.04, 8), b.material);
        knot.position.y = -e.r * 1.18;
        knot.rotation.x = Math.PI;
        g.add(knot);
        const str = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.35, 4), new THREE.MeshBasicMaterial({ color: '#eee' }));
        str.position.y = -e.r * 1.18 - 0.19;
        g.add(str);
        return g;
      },
      update(o, e, dt, time) {
        if (e.k === 'gob') {
          const cam = arena.worldToLocal(engine.camera.getWorldPosition(new THREE.Vector3()));
          o.lookAt(cam.x, o.position.y, cam.z);
          const stun = e.s === 1;
          o.userData.body.material.color.set(stun ? '#d7dbe6' : '#9aa0ad');
          o.rotation.z = stun ? Math.sin(time * 20) * 0.4 : Math.sin(time * 6) * 0.15;
          o.scale.setScalar(stun ? 0.7 : 1 + Math.sin(time * 9) * 0.05);
        } else {
          o.rotation.y = Math.sin(time + e.i) * 0.3;
        }
      },
    });

    let last = null;
    function applyOwner(o) {
      if (!paint || o === owner) return;
      for (let i = 0; i < o.length; i++) {
        if (o[i] === owner[i]) continue;
        if (o[i] === '.') {
          paint.setMatrixAt(i, tileMatrix(i, 0));
        } else {
          const col = o[i] === 'g' ? GRAY : colors[Number(o[i])];
          paint.setColorAt(i, tmpC.set(col));
          anim.set(i, 0);
        }
      }
      owner = o;
      paint.instanceMatrix.needsUpdate = true;
      if (paint.instanceColor) paint.instanceColor.needsUpdate = true;
    }

    return {
      targets: [group],
      onInit(data) {
        buildTiles(data);
      },
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
        if (s.x && s.x.o) applyOwner(s.x.o);
      },
      onFx(f) {
        if (f.k === 'splat') {
          const c = colors[f.c] || '#fff';
          fx.burst(f.p, c, { count: f.big ? 50 : 14, speed: f.big ? 2.4 : 1.2, size: f.big ? 0.05 : 0.035, gravity: -3, colors: [c, c, '#ffffff'] });
          if (f.n) fx.ring(f.p, c, { to: 0.3, life: 0.3, normal: f.n });
          audio.play('splat');
          if (f.by === meId) engine.haptic(f.big ? 0.9 : 0.3, f.big ? 120 : 30);
          if (f.big) audio.play('gob');
        }
      },
      localShot(r, me) {
        const c = colors[me ? me.t : 0];
        audio.play('paintShot');
        fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(r.d, 1.2).toArray(), c, 0.018, 0.12);
        fx.burst(r.muzzle.clone().addScaledVector(r.d, 0.05).toArray(), c, { count: 5, speed: 0.6, size: 0.025, gravity: -2, life: 0.3 });
      },
      update(dt, time) {
        sync.tick(dt, time);
        if (paint && anim.size) {
          for (const [i, t] of anim) {
            const nt = t + dt * 5;
            const k = Math.min(1, nt);
            const s = k < 1 ? 0.3 + 0.9 * Math.sin(k * Math.PI * 0.75) : 1;
            paint.setMatrixAt(i, tileMatrix(i, s));
            if (k >= 1) anim.delete(i);
            else anim.set(i, nt);
          }
          paint.instanceMatrix.needsUpdate = true;
        }
        const s = last;
        if (!s || !s.x || !s.x.counts) return;
        const [a, b, g] = s.x.counts;
        const total = s.x.total || 1;
        engine.hudTop.draw(`${s.tl}|${a}|${b}|${g}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(20,20,40,0.6)');
          const bw = w - 320;
          const x0 = 40;
          const y = h / 2 - 22;
          roundRect(c, x0, y, bw, 44, 22, 'rgba(255,255,255,0.15)');
          let x = x0;
          const seg = (n, col) => {
            const ww = (bw * n) / total;
            if (ww > 1) {
              c.fillStyle = col;
              c.fillRect(x, y + 4, ww, 36);
            }
            x += ww;
          };
          seg(a, colors[0]);
          if (!s.x.solo) seg(b, colors[1]);
          seg(g, GRAY);
          text(c, s.x.solo ? `${Math.round((100 * a) / total)}% vs Gotín ${Math.round((100 * g) / total)}%` : `${a}  vs  ${b}`, x0 + bw / 2, h / 2, 38, '#fff');
          text(c, fmtTime(s.tl), w - 140, h / 2, 52, '#fff');
        });
      },
      dispose() {
        sync.clear();
        arena.remove(group);
        tex.dispose();
      },
    };
  },
};
