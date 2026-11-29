// Modelos procedurales (sin archivos 3D): blasters, avatares, entorno y arena.
import * as THREE from 'three';
import { makeLabel } from './hud.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, ...extra });
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });

// ---------- Blaster (apunta hacia -Z, origen = punto de mira del control) ----------
export function makeBlaster(style = 'duel', accent = '#22c7ff') {
  const g = new THREE.Group();
  const S = {
    bubble: { body: '#ff8fd0', body2: '#7ef0e0', glow: '#ffffff' },
    paint: { body: '#ffd166', body2: '#3a3f58', glow: accent },
    robot: { body: '#3b4257', body2: '#1c2030', glow: '#3ef3ff' },
    duel: { body: '#eef2ff', body2: '#1b1e2b', glow: accent },
  }[style] || { body: '#ccc', body2: '#333', glow: accent };

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.13, 6, 12), std(S.body));
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.03, -0.02);
  g.add(body);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.1, 14), std(S.body2));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.03, -0.13);
  g.add(barrel);

  const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.006, 8, 20), glow(S.glow));
  muzzle.position.set(0, 0.03, -0.18);
  g.add(muzzle);
  g.userData.muzzle = new THREE.Vector3(0, 0.03, -0.19);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.04), std(S.body2));
  grip.position.set(0, -0.03, 0.04);
  grip.rotation.x = -0.35;
  g.add(grip);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.12), glow(S.glow));
  strip.position.set(0, 0.06, -0.03);
  g.add(strip);
  g.userData.glowMats = [muzzle.material, strip.material];

  if (style === 'bubble') {
    const tank = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 20, 14),
      new THREE.MeshStandardMaterial({ color: '#bff6ff', transparent: true, opacity: 0.45, roughness: 0.05 })
    );
    tank.position.set(0, 0.075, 0.0);
    g.add(tank);
    const liquid = new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), glow('#7ef0e0', 0.8));
    liquid.position.copy(tank.position).y -= 0.008;
    g.add(liquid);
    muzzle.scale.setScalar(1.6);
  } else if (style === 'paint') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 16), std(accent));
    can.position.set(0, 0.075, 0.0);
    g.add(can);
    g.userData.canMat = can.material;
  } else if (style === 'robot') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 10), std('#222'));
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.07, -0.02);
    g.add(scope);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.05), std(S.body));
    fin.position.set(0, 0.03, -0.09);
    g.add(fin);
  } else if (style === 'duel') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 24), glow(S.glow));
    ring.position.set(0, 0.03, -0.1);
    g.add(ring);
    g.userData.glowMats.push(ring.material);
  }
  return g;
}

export function setBlasterColor(blaster, color) {
  (blaster.userData.glowMats || []).forEach((m) => m.color.set(color));
  if (blaster.userData.canMat) blaster.userData.canMat.color.set(color);
}

// ---------- Mira láser ----------
export function makeLaser(color = '#ffffff') {
  const geo = new THREE.CylinderGeometry(0.0015, 0.0015, 1, 4, 1, true);
  geo.translate(0, 0.5, 0);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  const g = new THREE.Group();
  g.add(m, dot);
  g.userData = { beam: m, dot };
  return g;
}

// ---------- Avatar de otro jugador (se ve sobre la persona real) ----------
export function makeAvatar(name, color, bot = false) {
  const g = new THREE.Group();
  const head = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), std(bot ? '#9aa3c7' : '#f2f4ff', { transparent: true, opacity: 0.55 }));
  shell.scale.set(1, 1.1, 1);
  head.add(shell);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.07, 0.08), glow(color, 0.9));
  visor.position.set(0, 0.01, 0.08);
  head.add(visor);
  g.add(head);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 6, 14), std(color, { transparent: true, opacity: 0.22, depthWrite: false }));
  body.position.y = -0.62;
  g.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 6, 36), glow(color, 0.8));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.3;
  g.add(ring);
  const label = makeLabel(name, '#fff', 72, colorAlpha(color, 0.75));
  label.position.y = 0.32;
  g.add(label);
  const hand = makeBlaster('duel', color);
  hand.scale.setScalar(1.2);
  const shield = makeShield(color);
  shield.visible = false;
  g.userData = { head, shell, visor, body, ring, label, mats: [shell.material, body.material], baseColor: color, shield };
  const root = new THREE.Group();
  root.add(g);
  root.userData = { avatar: g, hand, shield };
  return root;
}

export function makeShield(color) {
  const geo = new THREE.CircleGeometry(0.3, 6);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  const edge = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.3, 6), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  m.add(edge);
  return m;
}

function colorAlpha(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

// ---------- Entorno (solo en modo VR; en realidad mixta se ve la habitación real) ----------
export function makeEnvironment(env) {
  const g = new THREE.Group();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(env.top) }, bottom: { value: new THREE.Color(env.bottom) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = smoothstep(-0.2, 0.8, vP.y); gl_FragColor = vec4(mix(bottom, top, h), 1.0);
#include <colorspace_fragment>
}`,
    })
  );
  g.add(sky);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(18, 48),
    new THREE.ShaderMaterial({
      uniforms: { c1: { value: new THREE.Color(env.floor) }, c2: { value: new THREE.Color(env.grid) }, fade: { value: new THREE.Color(env.bottom) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 c1; uniform vec3 c2; uniform vec3 fade; varying vec3 vW;
        void main(){ vec2 p = vW.xy; vec2 g = abs(fract(p * 2.0) - 0.5); float l = 1.0 - smoothstep(0.0, 0.03, min(g.x, g.y));
          float d = length(p); vec3 col = mix(c1, c2, l * 0.6); col = mix(col, fade, smoothstep(4.0, 17.0, d)); gl_FragColor = vec4(col, 1.0);
#include <colorspace_fragment>
}`,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  g.add(floor);

  const rnd = mulberry(7);
  if (env.stars) {
    const n = 600;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = rnd() * 0.9 + 0.1;
      const th = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      pos.set([Math.cos(th) * r * 35, u * 35, Math.sin(th) * r * 35], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, sizeAttenuation: true })));
  }
  if (env.clouds) {
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.8 + rnd() * 0.8, 12, 8), mat);
        s.position.set(k * 0.9 - 2, rnd() * 0.5, rnd() * 0.6);
        c.add(s);
      }
      const a = (i / 14) * Math.PI * 2;
      c.position.set(Math.cos(a) * 20, 6 + rnd() * 6, Math.sin(a) * 20);
      c.lookAt(0, c.position.y, 0);
      g.add(c);
    }
  }
  if (env.pillars) {
    const cols = env.pillars;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rnd() * 0.2;
      const r = 9 + rnd() * 7;
      const h = 0.8 + rnd() * 2.5;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.8 + rnd(), h, 0.8 + rnd()), new THREE.MeshLambertMaterial({ color: cols[i % cols.length] }));
      m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      g.add(m);
    }
  }
  if (env.neon) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6, 0.08), glow(i % 2 ? env.neon[0] : env.neon[1]));
      m.position.set(Math.cos(a) * 9, 3, Math.sin(a) * 9);
      g.add(m);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.05, 6, 80), glow(env.neon[0]));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 6;
    g.add(ring);
  }
  return g;
}

// ---------- Límites de la arena (seguridad) ----------
export function makeArenaBounds(w, l) {
  const g = new THREE.Group();
  const pts = [
    [-w / 2, 0.005, -l / 2],
    [w / 2, 0.005, -l / 2],
    [w / 2, 0.005, l / 2],
    [-w / 2, 0.005, l / 2],
    [-w / 2, 0.005, -l / 2],
  ].map((p) => new THREE.Vector3(...p));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#5bf0ff', transparent: true, opacity: 0.6 }));
  g.add(line);
  // Paredes de advertencia que aparecen al acercarse al borde
  const walls = [];
  const wallMat = () =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { alpha: { value: 0 }, color: { value: new THREE.Color('#5bf0ff') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float alpha; uniform vec3 color; varying vec2 vUv;
        void main(){ vec2 g = abs(fract(vUv * vec2(12.0, 6.0)) - 0.5); float l = 1.0 - smoothstep(0.0, 0.06, min(g.x, g.y));
          gl_FragColor = vec4(color, alpha * (0.15 + 0.85 * l));
#include <colorspace_fragment>
}`,
    });
  const mk = (len, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.4), wallMat());
    m.position.set(x, 1.2, z);
    m.rotation.y = ry;
    g.add(m);
    walls.push({ m, axis: Math.abs(x) > 0 ? 'x' : 'z', at: Math.abs(x) > 0 ? x : z });
  };
  mk(l, -w / 2, 0, Math.PI / 2);
  mk(l, w / 2, 0, Math.PI / 2);
  mk(w, 0, -l / 2, 0);
  mk(w, 0, l / 2, 0);
  g.userData = { walls, line };
  return g;
}

export function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
