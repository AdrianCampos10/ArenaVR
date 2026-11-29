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
    rifle: { body: '#4a4f3c', body2: '#1e2118', glow: '#ffb547' },
    escopeta: { body: '#3c3530', body2: '#1b1816', glow: '#ff8a1f' },
    precision: { body: '#3d4450', body2: '#14171c', glow: '#ff3344' },
    plasma: { body: '#d9e2ff', body2: '#2a2f45', glow: accent },
    carabina: { body: '#2e3340', body2: '#14171f', glow: accent },
    fusion: { body: '#1b1e2b', body2: '#000000', glow: '#b45cff' },
    pistola: { body: '#2a2b2e', body2: '#151517', glow: '#3a3a3a' },
    escopetaPesada: { body: '#24221f', body2: '#5a3a22', glow: '#3a3a3a' },
    asalto: { body: '#2b2d2a', body2: '#1a1b19', glow: '#3a3a3a' },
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
  } else if (style === 'rifle' || style === 'carabina') {
    // Rifle: cuerpo largo, cargador y culata
    body.scale.set(1, 1, 1.4);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.035), std('#222'));
    mag.position.set(0, -0.015, -0.05);
    mag.rotation.x = 0.25;
    g.add(mag);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.05, 0.1), std(S.body2));
    stock.position.set(0, 0.02, 0.1);
    g.add(stock);
  } else if (style === 'escopeta') {
    barrel.scale.set(1.7, 1.3, 1.7);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.06, 12), std('#7a4b2a'));
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.005, -0.12);
    g.add(pump);
  } else if (style === 'precision') {
    barrel.scale.set(0.8, 2.2, 0.8);
    barrel.position.z = -0.2;
    muzzle.position.z = -0.3;
    g.userData.muzzle = new THREE.Vector3(0, 0.03, -0.31);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 12), std('#111'));
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.075, -0.03);
    g.add(scope);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.014, 12), glow(S.glow));
    lens.position.set(0, 0.075, -0.086);
    lens.rotation.y = Math.PI;
    g.add(lens);
  } else if (style === 'plasma' || style === 'fusion') {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 20), glow(S.glow));
    coil.position.set(0, 0.03, -0.08);
    const coil2 = coil.clone();
    coil2.position.z = -0.12;
    g.add(coil, coil2);
    g.userData.glowMats.push(coil.material, coil2.material);
    if (style === 'fusion') {
      barrel.scale.set(2, 2.2, 2);
      barrel.position.z = -0.2;
      muzzle.position.z = -0.32;
      muzzle.scale.setScalar(2);
      g.userData.muzzle = new THREE.Vector3(0, 0.03, -0.33);
    }
  } else if (style === 'pistola' || style === 'escopetaPesada' || style === 'asalto') {
    // Armas realistas (modo +18): se reemplaza el cuerpo de juguete por piezas metálicas.
    g.clear();
    const steel = new THREE.MeshStandardMaterial({ color: S.body, roughness: 0.35, metalness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.6, metalness: 0.5 });
    const wood = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.7 });
    const polymer = new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.85 });
    const box = (w, h, d, m, x, y, z, rx = 0) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.rotation.x = rx;
      g.add(b);
      return b;
    };
    const tube = (r, len, m, x, y, z) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), m);
      t.rotation.x = Math.PI / 2;
      t.position.set(x, y, z);
      g.add(t);
      return t;
    };
    let muzzleZ;
    if (style === 'pistola') {
      box(0.03, 0.032, 0.19, steel, 0, 0.035, -0.05); // corredera
      for (let i = 0; i < 6; i++) box(0.031, 0.026, 0.003, dark, 0, 0.037, 0.02 + i * 0.006); // estrías
      box(0.028, 0.022, 0.16, polymer, 0, 0.012, -0.04); // armazón
      box(0.027, 0.1, 0.042, polymer, 0, -0.04, 0.035, -0.28); // empuñadura
      box(0.006, 0.008, 0.006, dark, 0, 0.055, -0.135); // mira delantera
      box(0.02, 0.008, 0.006, dark, 0, 0.055, 0.035); // mira trasera
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 6, 16, Math.PI), polymer);
      guard.position.set(0, -0.005, -0.01);
      guard.rotation.set(0, Math.PI / 2, Math.PI);
      g.add(guard);
      tube(0.006, 0.01, dark, 0, 0.033, -0.146);
      muzzleZ = -0.15;
    } else if (style === 'escopetaPesada') {
      tube(0.011, 0.42, steel, 0, 0.04, -0.17); // cañón
      tube(0.009, 0.36, dark, 0, 0.018, -0.14); // tubo de cartuchos
      const pump = tube(0.019, 0.1, wood, 0, 0.022, -0.17); // corredera de bombeo
      pump.userData.pump = true;
      g.userData.pump = pump;
      box(0.034, 0.05, 0.14, steel, 0, 0.03, 0.04); // cajón de mecanismos
      box(0.03, 0.09, 0.04, wood, 0, -0.03, 0.09, -0.35); // empuñadura
      box(0.034, 0.06, 0.2, wood, 0, 0.0, 0.2, 0.12); // culata
      box(0.004, 0.01, 0.004, dark, 0, 0.055, -0.375);
      muzzleZ = -0.385;
    } else {
      tube(0.008, 0.2, steel, 0, 0.045, -0.24); // cañón
      box(0.016, 0.016, 0.03, dark, 0, 0.045, -0.35); // supresor de flama
      box(0.036, 0.04, 0.17, polymer, 0, 0.045, -0.12); // guardamanos
      for (let i = 0; i < 8; i++) box(0.02, 0.006, 0.01, dark, 0, 0.068, -0.19 + i * 0.022); // riel
      box(0.034, 0.055, 0.16, steel, 0, 0.035, 0.03); // receptor
      box(0.022, 0.09, 0.035, polymer, 0, -0.03, -0.035, 0.22); // cargador curvo
      box(0.026, 0.085, 0.035, polymer, 0, -0.035, 0.08, -0.3); // empuñadura
      box(0.03, 0.05, 0.16, polymer, 0, 0.03, 0.2); // culata
      box(0.018, 0.022, 0.05, dark, 0, 0.085, 0.0); // mira
      muzzleZ = -0.37;
    }
    g.userData.muzzle = new THREE.Vector3(0, style === 'escopetaPesada' ? 0.04 : style === 'pistola' ? 0.035 : 0.045, muzzleZ);
    g.userData.ejector = new THREE.Vector3(0.02, 0.05, style === 'pistola' ? -0.02 : 0.03);
    g.userData.glowMats = [];
    g.userData.realistic = true;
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
// Texturas generadas por código (materiales estándar: funcionan igual en escritorio,
// en el visor y con multiview, a diferencia de los shaders propios).
function skyTexture(top, bottom) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.45, top);
  grad.addColorStop(0.62, bottom);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function floorTexture(floor, grid, fade, size) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = floor;
  g.fillRect(0, 0, 1024, 1024);
  const cells = size * 2; // rejilla de 50 cm
  const step = 1024 / cells;
  g.strokeStyle = grid;
  g.globalAlpha = 0.7;
  g.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    g.beginPath();
    g.moveTo(i * step, 0);
    g.lineTo(i * step, 1024);
    g.moveTo(0, i * step);
    g.lineTo(1024, i * step);
    g.stroke();
  }
  // se desvanece hacia el horizonte
  g.globalAlpha = 1;
  const rg = g.createRadialGradient(512, 512, (4 / size) * 512, 512, 512, 512);
  const fc = new THREE.Color(fade);
  const rgba = (a) => `rgba(${Math.round(fc.r * 255)},${Math.round(fc.g * 255)},${Math.round(fc.b * 255)},${a})`;
  rg.addColorStop(0, rgba(0));
  rg.addColorStop(1, rgba(1));
  g.fillStyle = rg;
  g.fillRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeEnvironment(env) {
  const g = new THREE.Group();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(env.top, env.bottom), side: THREE.BackSide, depthWrite: false, fog: false })
  );
  sky.renderOrder = -2;
  g.add(sky);
  const R = 18;
  // subdividido: triángulos pequeños evitan errores de profundidad cerca de la cámara
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2, R * 2, R * 2), new THREE.MeshBasicMaterial({ map: floorTexture(env.floor, env.grid, env.bottom, R * 2) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  floor.renderOrder = -1;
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

// ---------- Humanoides: soldado humano o robot (Operación Bastión / Escudo Nova) ----------
const SKIN_TONES = ['#f1c7a5', '#d9a47a', '#b9805a', '#8d5a3b', '#5e3a26'];
const CAMO = ['#5b6b4a', '#6d6a55', '#4e5a63', '#3f4a3a'];

// role: color de la señal (visor + brazalete). armor: color de la armadura/uniforme.
export function makeHumanoid(skin, { band = '#ff3344', armor, seed = 1, weapon = true } = {}) {
  const rnd = mulberry(seed * 9973 + 17);
  const g = new THREE.Group(); // origen = cabeza
  const parts = {};
  const metal = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.7 });
  const cloth = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0 });
  const bodyCol = armor || (skin === 'h' ? CAMO[Math.floor(rnd() * CAMO.length)] : ['#9aa3b5', '#6c7488', '#b7bcc8'][Math.floor(rnd() * 3)]);
  const body = new THREE.Group();
  g.add(body);

  if (skin === 'h') {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), cloth(SKIN_TONES[Math.floor(rnd() * SKIN_TONES.length)]));
    head.scale.set(0.95, 1.1, 1);
    g.add(head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.9), cloth(bodyCol));
    helmet.position.y = 0.025;
    g.add(helmet);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.04), new THREE.MeshBasicMaterial({ color: band }));
    visor.position.set(0, 0.02, 0.095);
    g.add(visor);
    parts.visor = visor;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.2), cloth(bodyCol));
    torso.position.y = -0.42;
    body.add(torso);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.23), cloth('#2d3328'));
    vest.position.y = -0.36;
    body.add(vest);
    // Chaleco de entrenamiento: sensores que se encienden al recibir un impacto
    const sensor = new THREE.Mesh(new THREE.CircleGeometry(0.035, 12), new THREE.MeshBasicMaterial({ color: band }));
    sensor.position.set(0, -0.32, 0.12);
    body.add(sensor);
    parts.sensor = sensor;
    [-1, 1].forEach((s) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.78, 0.15), cloth(bodyCol));
      leg.position.set(s * 0.09, -1.08, 0);
      body.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.22), cloth('#1d1d1d'));
      boot.position.set(s * 0.09, -1.5, 0.03);
      body.add(boot);
    });
  } else {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), metal(bodyCol));
    g.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: band }));
    visor.position.set(0, 0.01, 0.105);
    g.add(visor);
    parts.visor = visor;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 6), metal('#333'));
    ant.position.set(0.06, 0.13, 0);
    g.add(ant);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.22), metal(bodyCol));
    torso.position.y = -0.42;
    body.add(torso);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.05, 6), new THREE.MeshBasicMaterial({ color: band }));
    core.position.set(0, -0.36, 0.115);
    body.add(core);
    parts.sensor = core;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8), metal('#444'));
    neck.position.y = -0.14;
    body.add(neck);
    [-1, 1].forEach((s) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.8, 8), metal('#555c6b'));
      leg.position.set(s * 0.1, -1.08, 0);
      body.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.2), metal('#2a2d35'));
      foot.position.set(s * 0.1, -1.5, 0.03);
      body.add(foot);
    });
  }
  // Brazos (el derecho sostiene el arma)
  const armMat = skin === 'h' ? cloth(bodyCol) : metal('#555c6b');
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.55, 8), armMat);
  armL.position.set(-0.23, -0.45, 0.08);
  armL.rotation.x = -0.9;
  body.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.23;
  body.add(armR);
  // Brazalete: la señal para distinguir aliado / enemigo / equipo
  const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.07, 12), new THREE.MeshBasicMaterial({ color: band }));
  bandMesh.position.set(-0.23, -0.3, 0.0);
  g.add(bandMesh);
  parts.band = bandMesh;
  if (weapon) {
    const gun = new THREE.Group();
    const bodyG = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.42), metal('#222'));
    gun.add(bodyG);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), metal('#111'));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.3;
    gun.add(barrel);
    gun.position.set(0.1, -0.5, 0.32);
    body.add(gun);
    parts.gun = gun;
  }
  parts.body = body;
  g.userData = parts;
  return g;
}

// Avatar de jugador humanoide compatible con Engine.updateAvatars
export function makeHumanoidAvatar(name, { skin = 'r', band, armor, labelColor = 'rgba(0,0,0,0.6)', seed = 1, visor, ring: ringCol } = {}) {
  const h = makeHumanoid(skin, { band, armor, seed, weapon: false });
  const g = new THREE.Group();
  g.add(h);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.01, 6, 36), new THREE.MeshBasicMaterial({ color: band, transparent: true, opacity: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.3;
  g.add(ring);
  const label = makeLabel(name, '#fff', 72, labelColor);
  label.position.y = 0.32;
  g.add(label);
  // shell = partes que se ocultan en realidad mixta (la persona real ya se ve)
  const shell = new THREE.Group();
  g.userData = { visor: h.userData.visor, body: h.userData.body, ring, label, shell, band: h.userData.band, sensor: h.userData.sensor, humanoid: h };
  const hand = makeBlaster('robot', band);
  hand.scale.setScalar(1.2);
  const shield = makeShield(band);
  shield.visible = false;
  const root = new THREE.Group();
  root.add(g);
  root.userData = { avatar: g, hand, shield, ringColor: ringCol || band, visorColor: visor || band };
  return root;
}
