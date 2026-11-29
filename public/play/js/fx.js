// Efectos visuales: partículas, trazos de disparo, anillos y puntos flotantes.
// Todo vive dentro del grupo de la arena (coordenadas de la arena).
import * as THREE from 'three';
import { makeLabel } from './hud.js';

const MAX = 2500;

export class FX {
  constructor(parent) {
    this.parent = parent;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 900 } },
      vertexShader: `
        attribute float size; attribute float alpha; attribute vec3 color;
        varying vec3 vColor; varying float vAlpha;
        uniform float scale;
        void main() {
          vColor = color; vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(size * scale / max(0.1, -mv.z), 48.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.1, d) * vAlpha;
          gl_FragColor = vec4(vColor * (1.0 + (0.5 - d)), a);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    parent.add(this.points);
    this.cursor = 0;
    this.tracers = [];
    this.rings = [];
    this.labels = [];
    this.tmpColor = new THREE.Color();
  }

  burst(p, color, { count = 20, speed = 1.5, size = 0.04, life = 0.7, gravity = -1.5, spread = 1, up = 0, drag = 1.5, colors } = {}) {
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      this.pos[i * 3] = p[0] ?? p.x;
      this.pos[i * 3 + 1] = p[1] ?? p.y;
      this.pos[i * 3 + 2] = p[2] ?? p.z;
      // Dirección aleatoria en una esfera
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const s = speed * (0.3 + Math.random() * 0.7);
      this.vel[i * 3] = r * Math.cos(th) * s * spread;
      this.vel[i * 3 + 1] = u * s + up;
      this.vel[i * 3 + 2] = r * Math.sin(th) * s * spread;
      this.tmpColor.set(colors ? colors[n % colors.length] : color);
      this.col[i * 3] = this.tmpColor.r;
      this.col[i * 3 + 1] = this.tmpColor.g;
      this.col[i * 3 + 2] = this.tmpColor.b;
      this.size[i] = size * (0.6 + Math.random() * 0.8);
      this.maxLife[i] = this.life[i] = life * (0.6 + Math.random() * 0.6);
      this.alpha[i] = 1;
      this.grav[i] = gravity;
      this.drag[i] = drag;
    }
  }

  tracer(from, to, color, width = 0.012, life = 0.18) {
    const a = new THREE.Vector3().fromArray(from);
    const b = new THREE.Vector3().fromArray(to);
    const len = a.distanceTo(b);
    if (len < 0.01) return;
    const geo = new THREE.CylinderGeometry(width, width * 0.4, len, 6, 1, true);
    geo.translate(0, len / 2, 0);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a);
    m.lookAt(b);
    this.parent.add(m);
    this.tracers.push({ m, life, max: life });
  }

  ring(p, color, { from = 0.05, to = 0.6, life = 0.45, normal } = {}) {
    const geo = new THREE.RingGeometry(0.85, 1, 40);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(p[0], p[1], p[2]);
    if (normal) m.lookAt(m.position.clone().add(new THREE.Vector3().fromArray(normal)));
    this.parent.add(m);
    this.rings.push({ m, life, max: life, from, to, billboard: !normal });
  }

  popup(p, str, color = '#fff', size = 56) {
    const sp = makeLabel(str, color, size, null);
    sp.position.set(p[0], p[1] + 0.1, p[2]);
    this.parent.add(sp);
    this.labels.push({ sp, life: 1.1, max: 1.1 });
  }

  update(dt, camera) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k + this.grav[i] * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = Math.max(0, this.life[i] / this.maxLife[i]);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;

    this.tracers = this.tracers.filter((t) => {
      t.life -= dt;
      t.m.material.opacity = Math.max(0, t.life / t.max);
      if (t.life <= 0) {
        this.parent.remove(t.m);
        t.m.geometry.dispose();
        t.m.material.dispose();
        return false;
      }
      return true;
    });
    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      const k = 1 - r.life / r.max;
      const s = r.from + (r.to - r.from) * (1 - Math.pow(1 - k, 3));
      r.m.scale.setScalar(s);
      r.m.material.opacity = Math.max(0, 1 - k);
      if (r.billboard && camera) r.m.quaternion.copy(camera.quaternion);
      if (r.life <= 0) {
        this.parent.remove(r.m);
        r.m.geometry.dispose();
        r.m.material.dispose();
        return false;
      }
      return true;
    });
    this.labels = this.labels.filter((l) => {
      l.life -= dt;
      l.sp.position.y += dt * 0.35;
      l.sp.material.opacity = Math.min(1, l.life * 2);
      if (l.life <= 0) {
        this.parent.remove(l.sp);
        l.sp.material.map.dispose();
        l.sp.material.dispose();
        return false;
      }
      return true;
    });
  }

  clear() {
    this.life.fill(0);
    [...this.tracers, ...this.rings].forEach((t) => this.parent.remove(t.m));
    this.labels.forEach((l) => this.parent.remove(l.sp));
    this.tracers = [];
    this.rings = [];
    this.labels = [];
  }
}
