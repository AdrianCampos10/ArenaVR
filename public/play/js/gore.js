// Sangre para el modo +18: partículas con mezcla normal (no brillan), charcos y
// salpicaduras que se quedan en el piso y las paredes, trozos que caen con física.
import * as THREE from 'three';

const MAX_P = 1500;
const MAX_DECALS = 140;

function splatTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const blob = (x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  g.fillStyle = '#fff';
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * 36;
    blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 10 + Math.random() * 18);
  }
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 40 + Math.random() * 20;
    blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + Math.random() * 5);
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

export class Gore {
  constructor(parent) {
    this.parent = parent;
    this.group = new THREE.Group();
    parent.add(this.group);
    // Partículas
    this.pos = new Float32Array(MAX_P * 3);
    this.vel = new Float32Array(MAX_P * 3);
    this.life = new Float32Array(MAX_P);
    this.size = new Float32Array(MAX_P);
    this.col = new Float32Array(MAX_P * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.025, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.cursor = 0;
    // Manchas (decals) instanciadas
    this.tex = splatTexture();
    this.decals = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.tex, color: '#ffffff', transparent: true, alphaTest: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      MAX_DECALS
    );
    this.decals.count = 0;
    this.decals.frustumCulled = false;
    this.group.add(this.decals);
    this.decalCursor = 0;
    this.decalAnim = [];
    this.chunks = [];
    this.tmpM = new THREE.Matrix4();
    this.tmpQ = new THREE.Quaternion();
    this.tmpC = new THREE.Color();
    this.walls = null; // {w, l} para pegar sangre en las paredes
    this.color = '#7a0a0a';
  }

  // Chorro de sangre en una dirección (dir puede ser null = explosión)
  spray(p, dir, amount = 30, speed = 2.2, color = this.color) {
    const c = this.tmpC.set(color);
    for (let n = 0; n < amount; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_P;
      this.pos.set([p[0], p[1], p[2]], i * 3);
      const r = () => (Math.random() - 0.5) * 2;
      const d = dir ? [dir[0] + r() * 0.5, dir[1] + r() * 0.5 + 0.3, dir[2] + r() * 0.5] : [r(), Math.random() * 0.8 + 0.2, r()];
      const s = speed * (0.3 + Math.random() * 0.9);
      this.vel.set([d[0] * s, d[1] * s, d[2] * s], i * 3);
      this.life[i] = 0.6 + Math.random() * 0.9;
      const k = 0.6 + Math.random() * 0.5;
      this.col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
  }

  // Mancha plana en el piso o pared (normal = [nx, ny, nz])
  decal(p, normal = [0, 1, 0], size = 0.3, color = this.color, grow = true) {
    const i = this.decalCursor;
    this.decalCursor = (this.decalCursor + 1) % MAX_DECALS;
    this.decals.count = Math.max(this.decals.count, i + 1);
    const n = new THREE.Vector3(...normal).normalize();
    this.tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    this.tmpQ.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * Math.PI * 2));
    const pos = new THREE.Vector3(p[0], p[1], p[2]).addScaledVector(n, 0.004 + Math.random() * 0.003);
    this.decals.setColorAt(i, this.tmpC.set(color).multiplyScalar(0.7 + Math.random() * 0.3));
    this.decalAnim = this.decalAnim.filter((d) => d.i !== i);
    this.decalAnim.push({ i, pos, q: this.tmpQ.clone(), size, t: grow ? 0 : 1 });
    this.setDecal(i, pos, this.tmpQ, grow ? size * 0.2 : size);
    if (this.decals.instanceColor) this.decals.instanceColor.needsUpdate = true;
  }

  setDecal(i, pos, q, s) {
    this.tmpM.compose(pos, q, new THREE.Vector3(s, s, s));
    this.decals.setMatrixAt(i, this.tmpM);
    this.decals.instanceMatrix.needsUpdate = true;
  }

  // Trozo que sale volando (cabeza, brazo...) y cae al piso dejando rastro
  chunk(mesh, p, v) {
    mesh.position.set(p[0], p[1], p[2]);
    this.group.add(mesh);
    this.chunks.push({ mesh, v: new THREE.Vector3(...v), spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8), t: 0, landed: false });
  }

  update(dt) {
    for (let i = 0; i < MAX_P; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= 9.8 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      // Al tocar el piso deja una gotita (a veces)
      if (this.pos[j + 1] <= 0.01) {
        if (Math.random() < 0.12) this.decal([this.pos[j], 0.002, this.pos[j + 2]], [0, 1, 0], 0.04 + Math.random() * 0.08, this.color, false);
        this.life[i] = 0;
      } else if (this.walls) {
        const hw = this.walls.w / 2;
        const hl = this.walls.l / 2;
        if (Math.abs(this.pos[j]) > hw + 0.02 && Math.abs(this.pos[j]) < hw + 0.2 && Math.random() < 0.3) {
          this.decal([Math.sign(this.pos[j]) * (hw + 0.005), this.pos[j + 1], this.pos[j + 2]], [-Math.sign(this.pos[j]), 0, 0], 0.06 + Math.random() * 0.1, this.color, false);
          this.life[i] = 0;
        } else if (Math.abs(this.pos[j + 2]) > hl + 0.02 && Math.abs(this.pos[j + 2]) < hl + 0.2 && Math.random() < 0.3) {
          this.decal([this.pos[j], this.pos[j + 1], Math.sign(this.pos[j + 2]) * (hl + 0.005)], [0, 0, -Math.sign(this.pos[j + 2])], 0.06 + Math.random() * 0.1, this.color, false);
          this.life[i] = 0;
        }
      }
      if (this.life[i] <= 0) this.pos[j + 1] = -100;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;

    // Los charcos crecen
    this.decalAnim = this.decalAnim.filter((d) => {
      d.t = Math.min(1, d.t + dt * 0.8);
      this.setDecal(d.i, d.pos, d.q, d.size * (0.2 + 0.8 * Math.sqrt(d.t)));
      return d.t < 1;
    });

    this.chunks = this.chunks.filter((c) => {
      c.t += dt;
      if (!c.landed) {
        c.v.y -= 9.8 * dt;
        c.mesh.position.addScaledVector(c.v, dt);
        c.mesh.rotation.x += c.spin.x * dt;
        c.mesh.rotation.y += c.spin.y * dt;
        if (Math.random() < 0.5) this.spray(c.mesh.position.toArray(), null, 1, 0.3);
        if (c.mesh.position.y <= 0.06) {
          c.mesh.position.y = 0.06;
          c.landed = true;
          this.decal([c.mesh.position.x, 0.002, c.mesh.position.z], [0, 1, 0], 0.25);
        }
      }
      if (c.t > 25) {
        this.group.remove(c.mesh);
        return false;
      }
      return true;
    });
  }

  dispose() {
    this.parent.remove(this.group);
    this.tex.dispose();
  }
}
