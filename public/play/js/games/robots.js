// INVASIÓN ROBÓTICA — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, fmtTime } from '../hud.js';

const metal = (c, e = '#000') => new THREE.MeshStandardMaterial({ color: c, emissive: e, roughness: 0.35, metalness: 0.6 });
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });

function makeDrone(kind) {
  const g = new THREE.Group();
  const parts = { rotors: [] };
  if (kind === 'scout') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), metal('#c8ccd8'));
    body.scale.set(1.3, 0.7, 1.3);
    g.add(body);
    [-1, 1].forEach((s) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.03), metal('#555a66'));
      arm.position.x = s * 0.12;
      g.add(arm);
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.005, 16), new THREE.MeshBasicMaterial({ color: '#aef', transparent: true, opacity: 0.35 }));
      rotor.position.set(s * 0.22, 0.02, 0);
      g.add(rotor);
      parts.rotors.push(rotor);
    });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), glow('#ff3344'));
    eye.position.z = 0.11;
    g.add(eye);
  } else if (kind === 'tank') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), metal('#4a4f5e'));
    g.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.04, 0.31), glow('#ff8a1f'));
    g.add(stripe);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.02), glow('#ff3344'));
    eye.position.set(0, 0.04, 0.16);
    g.add(eye);
    [-1, 1].forEach((s) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), metal('#2c303b'));
      pod.position.set(s * 0.2, -0.05, 0);
      g.add(pod);
    });
  } else if (kind === 'gunner') {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), metal('#7a3cff', '#22004a'));
    g.add(body);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.18, 10), metal('#222'));
    cannon.rotation.x = Math.PI / 2;
    cannon.position.z = 0.15;
    g.add(cannon);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 30), glow('#d18cff'));
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    parts.rotors.push(ring);
  } else {
    // JEFE
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), metal('#2a2d38', '#300000'));
    g.add(core);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), glow('#ff2030'));
    eye.position.z = 0.25;
    g.add(eye);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 40), metal('#888', '#300'));
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    parts.rotors.push(ring);
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 8), metal('#ff5533', '#400'));
      const a = (i / 8) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
      sp.rotation.z = -Math.PI / 2;
      sp.rotation.y = -a;
      ring.add(sp);
    }
  }
  // Barra de vida (solo si tiene más de 1)
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.03), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.5, depthWrite: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.03), new THREE.MeshBasicMaterial({ color: '#ff4455', depthWrite: false }));
  fg.position.z = 0.001;
  bar.add(bg, fg);
  bar.position.y = kind === 'boss' ? 0.6 : 0.25;
  bar.visible = false;
  g.add(bar);
  parts.bar = bar;
  parts.fg = fg;
  g.userData = parts;
  return g;
}

export default {
  id: 'robots',
  title: 'Invasión Robótica',
  age: '10+',
  instructions: ['Los drones van por el Núcleo de energía del centro', 'Derríbalos antes de que lo alcancen', 'Los orbes rojos te persiguen: ¡dispárales o esquívalos!'],
  music: 'robots',
  style: {
    blaster: 'robot',
    color: '#3ef3ff',
    laser: true,
    fireCooldown: 0.2,
    env: { top: '#0b1030', bottom: '#1d0f2e', floor: '#111528', grid: '#3ef3ff', stars: true },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId } = ctx;
    const group = new THREE.Group();
    arena.add(group);

    // Núcleo
    const core = new THREE.Group();
    const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), new THREE.MeshStandardMaterial({ color: '#3ef3ff', emissive: '#0aa6c0', roughness: 0.1, metalness: 0.3, flatShading: true }));
    core.add(crystal);
    const rings = [0, 1].map((i) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.22 + i * 0.05, 0.008, 6, 48), glow('#3ef3ff'));
      core.add(r);
      return r;
    });
    const shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshBasicMaterial({ color: '#3ef3ff', transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }));
    core.add(shieldBubble);
    group.add(core);
    // Rayo de energía al piso: ayuda a ubicar el núcleo y evita que se camine "a ciegas" bajo él
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 2, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#3ef3ff', transparent: true, opacity: 0.25, depthWrite: false }));
    group.add(beam);

    let portals = [];
    const portalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float time; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard;
          float a = atan(p.y, p.x); float s = sin(a * 5.0 + r * 12.0 - time * 4.0) * 0.5 + 0.5;
          vec3 c = mix(vec3(0.5, 0.1, 0.9), vec3(1.0, 0.2, 0.6), s);
          gl_FragColor = vec4(c, (1.0 - r) * 0.85 + 0.1);
          #include <colorspace_fragment>
        }`,
    });

    const sync = new EntitySync(group, {
      create(e) {
        if (e.k === 'orb') {
          const o = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), glow('#ff2244'));
          const halo = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: '#ff6677', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
          o.add(halo);
          return o;
        }
        const d = makeDrone(e.s);
        d.userData.kind = e.s;
        audio.play('orb');
        return d;
      },
      update(o, e, dt, time, age) {
        if (e.k === 'orb') {
          o.scale.setScalar(1 + Math.sin(time * 14) * 0.15);
          if (Math.random() < dt * 20) fx.burst(o.position.toArray(), '#ff3355', { count: 1, speed: 0.05, size: 0.04, life: 0.4, gravity: 0 });
          return;
        }
        o.lookAt(core.position);
        o.userData.rotors.forEach((r) => (r.rotation.y += dt * 25));
        if (age < 0.4) o.scale.setScalar(Math.max(0.05, age / 0.4));
        if (e.m > 1) {
          o.userData.bar.visible = true;
          o.userData.fg.scale.x = Math.max(0.01, e.hp / e.m);
          o.userData.fg.position.x = -0.15 * (1 - e.hp / e.m);
          o.userData.bar.quaternion.copy(o.quaternion).invert().multiply(engine.camera.quaternion);
        }
      },
      remove(o) {
        group.remove(o);
      },
    });

    let last = null;
    return {
      targets: [group],
      onInit(data) {
        core.position.fromArray(data.core);
        beam.position.set(data.core[0], data.core[1] / 2, data.core[2]);
        beam.scale.y = data.core[1] / 2;
        portals = data.portals.map((p) => {
          const g = new THREE.Group();
          const disc = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), portalMat);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 40), glow('#c56bff'));
          g.add(disc, ring);
          g.position.fromArray(p);
          g.lookAt(0, p[1], 0);
          group.add(g);
          return g;
        });
      },
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
      },
      onFx(f) {
        if (f.k === 'boom') {
          const s = f.s || 1;
          fx.burst(f.p, '#ffaa33', { count: Math.round(30 * s), speed: 2 * s, size: 0.05 * Math.sqrt(s), gravity: -1, colors: ['#ffdd55', '#ff7722', '#ffffff', '#ff3344'] });
          fx.ring(f.p, '#ffcc66', { to: 0.5 * s, life: 0.4 });
          audio.play('boom', { s: Math.min(2, s) });
          if (f.by === meId) {
            if (f.pts) fx.popup(f.p, `+${f.pts}`, '#ffe066');
            engine.haptic(0.8, 90);
          }
        } else if (f.k === 'spark') {
          fx.burst(f.p, '#9ff', { count: 10, speed: 1.6, size: 0.025, life: 0.3 });
          audio.play('spark');
        } else if (f.k === 'coreHit') {
          fx.burst(f.p, '#3ef3ff', { count: 40, speed: 1.5, size: 0.04 });
          crystal.material.emissive.set('#ff2040');
          setTimeout(() => crystal.material.emissive.set('#0aa6c0'), 180);
          audio.play('coreHit');
        } else if (f.k === 'playerHit' && f.id === meId) {
          engine.flashScreen('#ff0000', 0.5);
          engine.haptic(1, 250);
          if (engine.offCtrl) engine.haptic(1, 250, engine.offCtrl);
          audio.play('hurt');
          engine.showBanner('¡Te alcanzó un orbe! -10', '#ff7777', 1.5);
        } else if (f.k === 'orbFire') {
          fx.burst(f.p, '#ff2244', { count: 8, speed: 0.6, size: 0.04, life: 0.3 });
        }
      },
      localShot(r) {
        audio.play('blaster');
        fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(r.d, 4).toArray(), '#3ef3ff', 0.01, 0.12);
      },
      update(dt, time) {
        sync.tick(dt, time);
        portalMat.uniforms.time.value = time;
        crystal.rotation.y += dt * 0.8;
        crystal.rotation.x += dt * 0.3;
        rings[0].rotation.x = time * 1.1;
        rings[1].rotation.y = time * 0.9;
        const s = last;
        if (!s || !s.x) return;
        const hp = s.x.core ?? 100;
        const col = new THREE.Color().setHSL((hp / 100) * 0.5, 1, 0.55);
        rings.forEach((r) => r.material.color.copy(col));
        shieldBubble.material.color.copy(col);
        const me = s.pl.find((p) => p.i === meId);
        engine.hudTop.draw(`${s.tl}|${hp}|${s.x.wave}|${me && me.s}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(10,15,40,0.65)');
          text(c, `Oleada ${s.x.wave || 1}`, 30, h / 2, 40, '#e9d6ff', 'left');
          const bx = 225;
          const bw = 220;
          roundRect(c, bx, h / 2 - 18, bw, 36, 18, 'rgba(255,255,255,0.15)');
          roundRect(c, bx, h / 2 - 18, Math.max(36, (bw * hp) / 100), 36, 18, `#${col.getHexString()}`);
          text(c, `NÚCLEO ${hp}%`, bx + bw / 2, h / 2, 26, '#fff');
          text(c, fmtTime(s.tl), w - 245, h / 2, 46, '#fff');
          text(c, `${me ? me.s : 0} pts`, w - 30, h / 2, 42, '#ffe066', 'right');
        });
      },
      dispose() {
        sync.clear();
        arena.remove(group);
      },
    };
  },
};
