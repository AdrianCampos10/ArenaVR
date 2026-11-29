// Sincroniza entidades del servidor con objetos 3D, interpolando entre snapshots.
import * as THREE from 'three';

export class EntitySync {
  constructor(parent, { create, update, remove }) {
    this.parent = parent;
    this.create = create;
    this.updateFn = update;
    this.removeFn = remove;
    this.map = new Map();
    this.tmp = new THREE.Vector3();
  }

  apply(ents) {
    const seen = new Set();
    const now = performance.now() / 1000;
    for (const e of ents) {
      seen.add(e.i);
      let rec = this.map.get(e.i);
      if (!rec) {
        const obj = this.create(e);
        if (!obj) continue;
        obj.position.fromArray(e.p);
        this.parent.add(obj);
        rec = { obj, e, t: now, born: now };
        this.map.set(e.i, rec);
      }
      rec.e = e;
      rec.t = now;
    }
    for (const [id, rec] of this.map) {
      if (!seen.has(id)) {
        this.map.delete(id);
        if (this.removeFn) this.removeFn(rec.obj, rec.e, rec);
        else this.parent.remove(rec.obj);
      }
    }
  }

  tick(dt, time) {
    const now = performance.now() / 1000;
    for (const rec of this.map.values()) {
      const { obj, e } = rec;
      const age = Math.min(0.25, now - rec.t);
      this.tmp.fromArray(e.p);
      if (e.v) this.tmp.x += e.v[0] * age, this.tmp.y += e.v[1] * age, this.tmp.z += e.v[2] * age;
      obj.position.lerp(this.tmp, 1 - Math.exp(-dt * 18));
      this.updateFn?.(obj, e, dt, time, now - rec.born);
    }
  }

  get(id) {
    return this.map.get(id)?.obj;
  }

  objects() {
    return [...this.map.values()].map((r) => r.obj);
  }

  clear() {
    for (const rec of this.map.values()) this.parent.remove(rec.obj);
    this.map.clear();
  }
}
