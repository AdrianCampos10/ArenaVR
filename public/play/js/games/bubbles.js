// BURBUJAS MÁGICAS — cliente
import * as THREE from 'three';
import { EntitySync } from '../sync.js';
import { text, roundRect, star, fmtTime } from '../hud.js';

const COLORS = ['#ff5fa2', '#ffb13d', '#ffe74a', '#5dff9b', '#4cc9ff', '#b07cff', '#ffd700'];

function bubbleMaterial(color, gold) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, gold: { value: gold ? 1 : 0 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 color; uniform float time; uniform float gold;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
      void main() {
        float f = 1.0 - abs(dot(vN, vV));
        float rim = pow(f, 2.2);
        vec3 irid = hue(f * 1.3 + vP.y * 2.0 + time * 0.15);
        vec3 c = mix(color, irid, 0.45 * (1.0 - gold)) + rim * 0.6;
        c = mix(c, vec3(1.0, 0.85, 0.3) * (1.2 + 0.3 * sin(time * 6.0)), gold * 0.7);
        float hl = smoothstep(0.92, 0.99, dot(vN, normalize(vec3(-0.4, 0.6, 0.7))));
        float a = 0.18 + rim * 0.75 + hl + gold * 0.35;
        gl_FragColor = vec4(c + hl, clamp(a, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
}

export default {
  id: 'burbujas',
  title: 'Burbujas Mágicas',
  age: '4+',
  instructions: ['Revienta las burbujas con tu lanzaburbujas', 'Cada burbuja toca una nota: ¡hagan música juntos!', 'La burbuja DORADA activa el arcoíris: ¡puntos dobles!'],
  music: 'bubbles',
  style: {
    blaster: 'bubble',
    color: '#7ef0e0',
    laser: true,
    fireCooldown: 0.22,
    env: { top: '#8fd3ff', bottom: '#ffe1f1', floor: '#c6efce', grid: '#ffffff', clouds: true },
  },
  create(ctx) {
    const { engine, arena, fx, audio, meId } = ctx;
    const geo = new THREE.SphereGeometry(1, 28, 20);
    const mats = COLORS.map((c, i) => bubbleMaterial(c, i === 6));
    const group = new THREE.Group();
    arena.add(group);
    const sync = new EntitySync(group, {
      create(e) {
        const m = new THREE.Mesh(geo, mats[e.c] || mats[0]);
        m.scale.setScalar(0.01);
        m.userData.r = e.r;
        if (e.s === 'gold') {
          const halo = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.35, 32), new THREE.MeshBasicMaterial({ color: '#ffd700', transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
          m.add(halo);
          m.userData.halo = halo;
        }
        return m;
      },
      update(m, e, dt, time, age) {
        const target = e.r * (1 + Math.sin(time * 4 + e.i) * 0.04);
        m.scale.setScalar(THREE.MathUtils.lerp(m.scale.x, target, 1 - Math.exp(-dt * 8)));
        if (m.userData.halo) {
          m.userData.halo.quaternion.copy(engine.camera.quaternion);
          m.userData.halo.rotation.z = time;
          if (Math.random() < dt * 8) fx.burst(m.position.toArray(), '#ffd700', { count: 1, speed: 0.3, size: 0.03, life: 0.8, gravity: 0.2 });
        }
      },
      remove(m, e) {
        // Se fue por el techo (los reventados se quitan con su efecto).
        group.remove(m);
      },
    });

    let last = null;
    return {
      targets: [group],
      onSnapshot(s) {
        last = s;
        sync.apply(s.ents);
      },
      onFx(f) {
        if (f.k === 'pop') {
          const c = COLORS[f.c] || '#fff';
          const mine = f.by === meId;
          const obj = [...sync.map.entries()].find(([, r]) => r.obj.position.distanceTo(new THREE.Vector3().fromArray(f.p)) < 0.3);
          if (obj) {
            group.remove(obj[1].obj);
            sync.map.delete(obj[0]);
          }
          fx.burst(f.p, c, { count: 26, speed: 1.4, size: 0.035, gravity: -0.6, colors: [c, '#ffffff', c] });
          fx.ring(f.p, c, { to: f.r * 2 + 0.08, life: 0.3 });
          if (mine) {
            fx.popup(f.p, `+${f.pts}`, '#ffffff', 60);
            engine.haptic(0.6, 50);
          }
          audio.play('pop', { note: f.note });
        }
      },
      localShot(r) {
        audio.play('bubbleShot');
        // Chorro de burbujitas desde el lanzaburbujas
        for (let i = 0; i < 6; i++) {
          const p = r.muzzle.clone().addScaledVector(r.d, 0.1 + i * 0.25);
          fx.burst(p.toArray(), '#bff6ff', { count: 1, speed: 0.2, size: 0.05 - i * 0.005, life: 0.4 + i * 0.05, gravity: 0.3 });
        }
        fx.tracer(r.muzzle.toArray(), r.muzzle.clone().addScaledVector(r.d, 2.5).toArray(), '#bff6ff', 0.01, 0.2);
      },
      update(dt, time) {
        mats.forEach((m) => (m.uniforms.time.value = time));
        sync.tick(dt, time);
        const s = last;
        if (!s) return;
        const x = s.x || {};
        engine.hudTop.draw(`${s.tl}|${x.team}|${x.stars}|${x.rainbow}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, x.rainbow ? 'rgba(120,40,140,0.7)' : 'rgba(20,40,80,0.55)');
          text(c, `${x.team || 0}`, 40, h / 2, 50, '#fff', 'left');
          text(c, 'burbujas', 40 + String(x.team || 0).length * 30 + 12, h / 2 + 4, 30, '#cfe', 'left', 600);
          text(c, fmtTime(s.tl), w / 2 - 10, h / 2, 52, '#fff');
          for (let i = 0; i < 3; i++) star(c, w - 190 + i * 70, h / 2, 26, i < (x.stars || 0));
        });
      },
      dispose() {
        sync.clear();
        arena.remove(group);
        mats.forEach((m) => m.dispose());
      },
    };
  },
};
