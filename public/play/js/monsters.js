// Monstruos para Infestación (+18). Modelos procedurales con texturas generadas
// (piel podrida, músculo expuesto, hueso) y partes separables para el desmembramiento.
// Si existen modelos realistas en /models/monstruos/<tipo>.glb se usan en su lugar.
import * as THREE from 'three';
import { mulberry } from './models.js';

// ---------- texturas ----------
function canvasTex(draw, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const TEX = {};
function textures() {
  if (TEX.skin) return TEX;
  const r = mulberry(42);
  TEX.skin = canvasTex((g, s) => {
    g.fillStyle = '#4f5548';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = ['rgba(40,48,34,0.55)', 'rgba(70,52,70,0.4)', 'rgba(110,108,88,0.3)', 'rgba(60,28,28,0.5)'][i % 4];
      g.beginPath();
      g.ellipse(r() * s, r() * s, 6 + r() * 30, 4 + r() * 20, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(40,30,50,0.55)';
    for (let i = 0; i < 25; i++) {
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath();
      let x = r() * s;
      let y = r() * s;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 30), (y += (r() - 0.5) * 30));
      g.stroke();
    }
    // heridas y sangre seca
    for (let i = 0; i < 9; i++) {
      const x = r() * s;
      const y = r() * s;
      g.fillStyle = '#3a0505';
      g.beginPath();
      g.ellipse(x, y, 8 + r() * 16, 3 + r() * 7, r() * 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(120,10,10,0.6)';
      g.fillRect(x - 2, y, 3 + r() * 3, 10 + r() * 40);
    }
  });
  TEX.muscle = canvasTex((g, s) => {
    g.fillStyle = '#7a1c1c';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      g.strokeStyle = i % 3 ? 'rgba(170,50,50,0.5)' : 'rgba(60,10,10,0.6)';
      g.lineWidth = 1 + r() * 2;
      const x = r() * s;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + (r() - 0.5) * 40, s * 0.3, x + (r() - 0.5) * 40, s * 0.6, x + (r() - 0.5) * 20, s);
      g.stroke();
    }
    g.fillStyle = 'rgba(230,220,190,0.6)';
    for (let i = 0; i < 6; i++) g.fillRect(r() * s, r() * s, 4, 30 + r() * 40);
  });
  TEX.cloth = canvasTex((g, s) => {
    g.fillStyle = '#4b4a40';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2000; i++) {
      g.fillStyle = `rgba(${30 + r() * 40},${30 + r() * 30},${20 + r() * 20},0.25)`;
      g.fillRect(r() * s, r() * s, 2, 2);
    }
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(70,5,5,0.7)';
      g.beginPath();
      g.ellipse(r() * s, r() * s, 10 + r() * 30, 8 + r() * 20, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
  TEX.bone = new THREE.MeshStandardMaterial({ color: '#9c8f72', roughness: 0.7 });
  return TEX;
}

const mat = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, color: '#b8b4a8', roughness: 0.75, metalness: 0, ...extra });

// ---------- piezas ----------
function limb(len, r0, r1, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 8), material);
  m.position.y = -len / 2;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

function makeHead(T, s, { jaw = 1, eyes = '#e8f0a0', skull = T.skin } = {}) {
  const head = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 14, 12), mat(skull));
  cranium.scale.set(0.9, 1.15, 1);
  head.add(cranium);
  [-1, 1].forEach((side) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.019 * s, 8, 6), new THREE.MeshBasicMaterial({ color: '#0a0505' }));
    socket.position.set(side * 0.037 * s, 0.022 * s, 0.093 * s);
    head.add(socket);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.006 * s, 8, 6), new THREE.MeshBasicMaterial({ color: eyes }));
    eye.position.set(side * 0.037 * s, 0.022 * s, 0.108 * s);
    head.add(eye);
  });
  const jawM = new THREE.Group();
  const jawB = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.03 * s, 0.08 * s), mat(skull));
  jawB.position.set(0, -0.015 * s, 0.04 * s);
  jawM.add(jawB);
  for (let i = 0; i < 6; i++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.006 * s, 0.022 * s, 4), T.bone);
    tooth.position.set((i - 2.5) * 0.015 * s, 0.008 * s, 0.075 * s);
    jawM.add(tooth);
  }
  jawM.position.set(0, -0.07 * s, 0.01 * s);
  jawM.rotation.x = 0.35 * jaw;
  head.add(jawM);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.04 * s, 0.02 * s), new THREE.MeshBasicMaterial({ color: '#2a0404' }));
  mouth.position.set(0, -0.065 * s, 0.085 * s);
  head.add(mouth);
  head.userData.jaw = jawM;
  return head;
}

function ribs(T, s) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.13 * s, 0.008 * s, 4, 12, Math.PI * 0.7), T.bone);
    rib.position.set(0.02 * s, -0.08 * s - i * 0.06 * s, 0.03 * s);
    rib.rotation.set(Math.PI / 2, 0, -0.2);
    g.add(rib);
  }
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.09 * s, 10), new THREE.MeshBasicMaterial({ color: '#1e0202' }));
  hole.position.set(0.05 * s, -0.17 * s, 0.125 * s);
  g.add(hole);
  return g;
}

// Humanoide: caminante, bruto, escupidor
function humanoid(kind, seed) {
  const T = textures();
  const r = mulberry(seed + 1);
  const s = kind === 'bruto' ? 1.45 : 1;
  const skin = kind === 'bruto' ? T.muscle : T.skin;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const parts = {};

  // Piernas
  const legs = new THREE.Group();
  legs.position.y = 0.95 * s;
  [-1, 1].forEach((side) => {
    const thigh = limb(0.46 * s, 0.075 * s, 0.065 * s, mat(kind === 'bruto' ? T.muscle : T.cloth));
    thigh.position.x = side * 0.1 * s;
    const shin = limb(0.46 * s, 0.06 * s, 0.045 * s, mat(skin));
    shin.position.y = -0.46 * s;
    thigh.add(shin);
    legs.add(thigh);
    legs.userData[side < 0 ? 'l' : 'r'] = thigh;
  });
  body.add(legs);
  parts.legs = legs;

  // Torso (encorvado)
  const torso = new THREE.Group();
  torso.position.y = 0.95 * s;
  torso.rotation.x = 0.28;
  const chestGeo = kind === 'escupidor' ? new THREE.SphereGeometry(0.26, 16, 12) : new THREE.CapsuleGeometry(0.16 * s, 0.32 * s, 4, 10);
  const chest = new THREE.Mesh(chestGeo, mat(kind === 'caminante' && r() < 0.7 ? T.cloth : skin));
  chest.position.y = 0.3 * s;
  if (kind === 'escupidor') chest.scale.set(1.1, 1.25, 1.05);
  torso.add(chest);
  if (kind !== 'escupidor') {
    const rb = ribs(T, s);
    rb.position.y = 0.48 * s;
    torso.add(rb);
  } else {
    // Sacos de ácido brillantes
    for (let i = 0; i < 7; i++) {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.035 + r() * 0.04, 10, 8), new THREE.MeshStandardMaterial({ color: '#9cff3a', emissive: '#4c9a10', emissiveIntensity: 1.2, roughness: 0.3 }));
      const a = r() * Math.PI * 2;
      sac.position.set(Math.cos(a) * 0.24, 0.2 + r() * 0.3, Math.abs(Math.sin(a)) * 0.24);
      torso.add(sac);
    }
  }
  if (kind === 'bruto') {
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 6), T.bone);
      spike.position.set((i - 2) * 0.09, 0.62 * s, -0.12);
      spike.rotation.x = -0.6;
      torso.add(spike);
    }
  }
  body.add(torso);

  // Cabeza
  const neck = new THREE.Group();
  neck.position.set(0, 0.68 * s, 0.08 * s);
  const head = makeHead(T, s * (kind === 'bruto' ? 0.75 : 1), { jaw: kind === 'escupidor' ? 2 : 1, eyes: kind === 'escupidor' ? '#c8ff5a' : '#f0f0b0' });
  head.position.y = 0.11 * s;
  neck.add(head);
  torso.add(neck);
  parts.head = head;

  // Brazos que se estiran hacia adelante
  ['armL', 'armR'].forEach((name, i) => {
    const side = i === 0 ? -1 : 1;
    const arm = new THREE.Group();
    arm.position.set(side * 0.22 * s, 0.56 * s, 0);
    const upper = limb(0.32 * s * (kind === 'bruto' ? 1.3 : 1), 0.055 * s * (kind === 'bruto' ? 1.6 : 1), 0.045 * s, mat(skin));
    const fore = limb(0.3 * s * (kind === 'bruto' ? 1.3 : 1), 0.045 * s * (kind === 'bruto' ? 1.6 : 1), 0.035 * s, mat(skin));
    fore.position.y = -0.32 * s * (kind === 'bruto' ? 1.3 : 1);
    fore.rotation.x = -0.5;
    upper.add(fore);
    // garras
    for (let f = 0; f < 4; f++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.008 * s, 0.07 * s, 4), T.bone);
      claw.position.set((f - 1.5) * 0.015 * s, -0.33 * s, 0.01);
      claw.rotation.x = Math.PI;
      fore.add(claw);
    }
    arm.add(upper);
    arm.rotation.x = -1.25;
    arm.userData.upper = upper;
    torso.add(arm);
    parts[name] = arm;
  });
  root.userData = { parts, torso, legs, kind, s };
  return root;
}

// Corredor: cuadrúpedo flaco y rápido
function crawler(seed) {
  const T = textures();
  const root = new THREE.Group();
  const parts = {};
  const torso = new THREE.Group();
  torso.position.y = 0.45;
  const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.55, 4, 10), mat(T.skin));
  spine.rotation.x = Math.PI / 2;
  torso.add(spine);
  for (let i = 0; i < 7; i++) {
    const v = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 4), T.bone);
    v.position.set(0, 0.11, -0.3 + i * 0.09);
    torso.add(v);
  }
  const legs = [];
  [[-1, 0.25], [1, 0.25], [-1, -0.25], [1, -0.25]].forEach(([side, z]) => {
    const l = limb(0.5, 0.04, 0.025, mat(T.skin));
    l.position.set(side * 0.12, 0, z);
    l.rotation.z = side * 0.4;
    torso.add(l);
    legs.push(l);
  });
  const head = makeHead(T, 1.05, { jaw: 2.2 });
  head.position.set(0, 0.06, 0.4);
  torso.add(head);
  parts.head = head;
  root.add(torso);
  root.userData = { parts, torso, crawlLegs: legs, kind: 'corredor', s: 1 };
  return root;
}

// ---------- modelos realistas opcionales (.glb) ----------
const custom = {};
let customTried = false;
export async function loadCustomModels(kinds) {
  if (customTried) return custom;
  customTried = true;
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const SkeletonUtils = await import('three/addons/utils/SkeletonUtils.js');
    const available = await fetch('/models/lista.json').then((r) => r.json()).catch(() => []);
    const wanted = kinds.filter((k) => available.includes(k));
    if (!wanted.length) return custom;
    const loader = new GLTFLoader();
    await Promise.all(
      wanted.map(async (k) => {
        const url = `/models/monstruos/${k}.glb`;
        const gltf = await loader.loadAsync(url);
        custom[k] = { gltf, clone: () => SkeletonUtils.clone(gltf.scene) };
      })
    );
  } catch (e) {
    console.warn('Modelos personalizados no disponibles', e);
  }
  return custom;
}

export function makeMonster(kind, seed) {
  if (custom[kind]) {
    const scene = custom[kind].clone();
    const mixer = new THREE.AnimationMixer(scene);
    const clips = custom[kind].gltf.animations;
    const find = (name) => clips.find((c) => c.name.toLowerCase().includes(name));
    const walk = find('walk') || find('run') || clips[0];
    const attack = find('attack') || find('punch') || walk;
    const actions = {};
    if (walk) actions.walk = mixer.clipAction(walk);
    if (attack) actions.attack = mixer.clipAction(attack);
    actions.walk && actions.walk.play();
    const root = new THREE.Group();
    root.add(scene);
    root.userData = { parts: {}, custom: true, mixer, actions, kind, s: 1 };
    return root;
  }
  return kind === 'corredor' ? crawler(seed) : humanoid(kind, seed);
}

// Animación procedural (caminar / atacar)
export function animateMonster(m, state, t, dt) {
  const u = m.userData;
  if (u.custom) {
    const want = state === 'attack' ? u.actions.attack : u.actions.walk;
    if (want && u.current !== want) {
      if (u.current) u.current.fadeOut(0.2);
      want.reset().fadeIn(0.2).play();
      u.current = want;
    }
    u.mixer.update(dt);
    return;
  }
  const speed = u.kind === 'corredor' ? 14 : u.kind === 'bruto' ? 4 : 6;
  const ph = t * speed + (u.phase || (u.phase = Math.random() * 6));
  if (u.kind === 'corredor') {
    u.crawlLegs.forEach((l, i) => (l.rotation.x = Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.7));
    u.torso.position.y = 0.45 + Math.abs(Math.sin(ph)) * 0.04;
    u.parts.head.rotation.z = Math.sin(ph * 0.5) * 0.15;
    if (state === 'attack') u.parts.head.position.z = 0.4 + Math.max(0, Math.sin(t * 12)) * 0.12;
    return;
  }
  const walking = state !== 'attack';
  if (u.legs && u.legs.visible) {
    u.legs.userData.l.rotation.x = walking ? Math.sin(ph) * 0.45 : 0;
    u.legs.userData.r.rotation.x = walking ? -Math.sin(ph) * 0.45 : 0;
  }
  u.torso.rotation.z = Math.sin(ph) * 0.06;
  ['armL', 'armR'].forEach((name, i) => {
    const arm = u.parts[name];
    if (!arm) return;
    arm.rotation.x = state === 'attack' ? -1.6 + Math.sin(t * 9 + i * Math.PI) * 0.9 : -1.25 + Math.sin(ph + i) * 0.15;
  });
  const head = u.parts.head;
  if (head) {
    head.rotation.y = Math.sin(t * 1.7 + ph) * 0.2;
    head.rotation.z = Math.sin(t * 7.1) * 0.05;
    if (head.userData.jaw) head.userData.jaw.rotation.x = 0.35 + Math.abs(Math.sin(t * (state === 'attack' ? 10 : 3))) * 0.25;
  }
}

// Arranca una parte: la oculta y devuelve una copia para lanzarla con física.
export function detachPart(m, part) {
  const u = m.userData;
  const obj = u.parts[part];
  if (!obj || !obj.visible) return null;
  obj.visible = false;
  const copy = obj.clone(true);
  copy.visible = true;
  copy.scale.multiplyScalar(u.s || 1);
  // muñón sangrante
  const stump = new THREE.Mesh(new THREE.SphereGeometry(0.05 * (u.s || 1), 8, 6), new THREE.MeshStandardMaterial({ color: '#5a0606', roughness: 0.4 }));
  obj.parent.add(stump);
  stump.position.copy(obj.position);
  u.stumps = u.stumps || [];
  u.stumps.push(stump);
  return copy;
}
