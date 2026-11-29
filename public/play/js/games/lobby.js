// LOBBY: sala de espera entre juegos. Práctica de tiro con dianas, calibración
// de la arena y ajuste del ángulo del blaster. Corre solo en el cliente.
import * as THREE from 'three';
import { text, roundRect, fmtTime } from '../hud.js';

export default {
  id: 'lobby',
  title: 'Sala de espera',
  music: 'lobby',
  style: {
    blaster: 'duel',
    color: '#5bf0ff',
    laser: true,
    fireCooldown: 0.25,
    env: { top: '#1b2a5a', bottom: '#0a0d1f', floor: '#10152c', grid: '#5bf0ff', stars: true },
  },
  create(ctx) {
    const { engine, arena, fx, audio } = ctx;
    const group = new THREE.Group();
    arena.add(group);

    // Marca de calibración en el centro del piso (coincide con la base impresa en 3D).
    const marker = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40), new THREE.MeshBasicMaterial({ color: '#5bf0ff', side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2;
    marker.add(disc);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 3), new THREE.MeshBasicMaterial({ color: '#5bf0ff' }));
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.01, 0.25);
    marker.add(arrow);
    marker.position.y = 0.01;
    group.add(marker);
    // Marcador 2: a 1 m del centro sobre el eje largo
    const disc2 = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.09, 40), new THREE.MeshBasicMaterial({ color: '#ffd23f', side: THREE.DoubleSide }));
    disc2.rotation.x = -Math.PI / 2;
    disc2.position.set(0, 0.012, 1);
    group.add(disc2);

    // Dianas de práctica
    const targets = [];
    const targetMat = new THREE.MeshStandardMaterial({ color: '#ff3d81', emissive: '#551030', roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
    function makeTarget(i) {
      const t = new THREE.Group();
      [0.16, 0.11, 0.06].forEach((r, k) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02 + k * 0.006, 28), k % 2 ? whiteMat : targetMat);
        m.rotation.x = Math.PI / 2;
        t.add(m);
      });
      t.userData = { i, phase: i * 2.1, alive: true, respawn: 0 };
      return t;
    }
    const spots = [
      [-0.8, 1.5, 1.8],
      [0.8, 1.2, 1.9],
      [0, 1.9, 2.1],
      [-0.7, 1.3, -1.9],
      [0.7, 1.7, -2.0],
    ];
    spots.forEach((p, i) => {
      const t = makeTarget(i);
      t.position.fromArray(p);
      t.userData.base = p;
      group.add(t);
      targets.push(t);
    });
    let hits = 0;

    const ray = new THREE.Raycaster();
    let state = { status: 'Esperando que el operador inicie la sesión…', next: null, seconds: null, leaderboard: null, queue: [], active: null };
    engine.allowCalibration = true;

    return {
      targets,
      setState(s) {
        state = { ...state, ...s };
      },
      localShot(r) {
        audio.play('blaster');
        // Detección local contra las dianas (solo práctica, no cuenta puntos).
        const o = arena.localToWorld(r.o.clone());
        const d = r.d.clone().transformDirection(arena.matrixWorld);
        ray.set(o, d);
        const hit = ray.intersectObjects(targets.filter((t) => t.userData.alive), true)[0];
        const end = hit ? arena.worldToLocal(hit.point.clone()) : r.o.clone().addScaledVector(r.d, 5);
        fx.tracer(r.muzzle.toArray(), end.toArray(), '#5bf0ff');
        if (hit) {
          let t = hit.object;
          while (t.parent && !targets.includes(t)) t = t.parent;
          t.userData.alive = false;
          t.userData.respawn = 2.5;
          t.visible = false;
          hits++;
          fx.burst(end.toArray(), '#ff3d81', { count: 30, speed: 2, colors: ['#ff3d81', '#ffffff', '#ffd23f'] });
          fx.ring(end.toArray(), '#ffffff');
          fx.popup(end.toArray(), `${hits}`, '#ffd23f');
          audio.play('tag');
          engine.haptic(0.7, 80);
        }
      },
      update(dt, time) {
        targets.forEach((t) => {
          const b = t.userData.base;
          t.position.set(b[0] + Math.sin(time * 0.7 + t.userData.phase) * 0.25, b[1] + Math.sin(time * 1.1 + t.userData.phase) * 0.1, b[2]);
          t.lookAt(arena.worldToLocal(engine.camera.getWorldPosition(new THREE.Vector3())));
          if (!t.userData.alive) {
            t.userData.respawn -= dt;
            if (t.userData.respawn <= 0) {
              t.userData.alive = true;
              t.visible = true;
              t.scale.setScalar(0.01);
            }
          }
          t.scale.lerp(new THREE.Vector3(1, 1, 1), 1 - Math.exp(-dt * 8));
        });
        arrow.position.z = 0.25 + Math.sin(time * 3) * 0.03;
        this.drawHud();
      },
      drawHud() {
        const s = state;
        engine.hudTop.draw(`${s.status}|${s.seconds}`, (c, w, h) => {
          roundRect(c, 4, 4, w - 8, h - 8, 40, 'rgba(10,12,30,0.65)');
          text(c, s.seconds != null ? `${s.status}  ${fmtTime(s.seconds)}` : s.status, w / 2, h / 2, 46, '#e8f3ff', 'center', 700);
        });
        const lb = s.leaderboard;
        const key = JSON.stringify([engine.mode, s.next, lb, s.queue, s.active, s.hideGame, engine.cal && engine.cal.at, engine.settings.aimPitch | 0]);
        engine.hudCenter.visible = true;
        engine.hudCenter.draw(key, (c, w, h) => {
          roundRect(c, 6, 6, w - 12, h - 12, 46, 'rgba(10,12,30,0.62)');
          if (engine.mode === 'spectator') {
            text(c, 'RANKING DE HOY', w / 2, 70, 56, '#5bf0ff');
            const games = Object.entries(lb || {});
            if (!games.length) text(c, '¡Juega y aparece aquí!', w / 2, h / 2, 48, '#ccd');
            games.slice(0, 4).forEach(([g, list], gi) => {
              const x = gi % 2 ? w * 0.74 : w * 0.26;
              const y = 150 + Math.floor(gi / 2) * 230;
              text(c, NAMES[g] || g, x, y, 40, '#ffd23f');
              list.slice(0, 3).forEach((r, i) => text(c, `${i + 1}. ${r.name}  ${r.score}`, x, y + 50 + i * 46, 36, '#fff', 'center', 600));
            });
            if (s.active) text(c, s.hideGame ? `Partida +18 en curso (no se transmite) · ${fmtTime(s.active.remaining)}` : `Jugando: ${s.active.customer} · ${fmtTime(s.active.remaining)}`, w / 2, h - 90, 36, s.hideGame ? '#ff8888' : '#9fe');
            if (s.queue && s.queue.length) text(c, `Siguen: ${s.queue.slice(0, 3).join(', ')}`, w / 2, h - 45, 32, '#ccd', 'center', 600);
            return;
          }
          text(c, s.next ? `Siguiente: ${NAMES[s.next] || s.next}` : 'ARENA VR', w / 2, 80, 64, '#5bf0ff');
          const lines = [
            'Practica: dispara a las dianas con el gatillo',
            engine.mode === 'xr' ? 'Calibrar: toca el marcador 1 con la punta y presiona B,' : 'Escritorio: clic = disparar, WASD = moverse',
            engine.mode === 'xr' ? 'luego el marcador 2 y presiona B otra vez' : 'clic derecho = escudo (en Duelo de Luz)',
            engine.mode === 'xr' ? `Ángulo del blaster: ${engine.settings.aimPitch | 0}° (stick arriba/abajo)` : '',
          ];
          lines.forEach((l, i) => text(c, l, w / 2, 190 + i * 64, 40, '#e8f3ff', 'center', 600));
          const cal = engine.cal ? `Arena calibrada ✓` : engine.mode === 'xr' ? '⚠ Arena sin calibrar' : '';
          text(c, cal, w / 2, h - 70, 40, engine.cal ? '#7dffb0' : '#ffb547');
        });
      },
      dispose() {
        engine.allowCalibration = false;
        arena.remove(group);
        engine.hudCenter.visible = false;
      },
    };
  },
};

const NAMES = { infestacion: 'Infestación (+18)', bastion: 'Operación Bastión', nova: 'Escudo Nova', burbujas: 'Burbujas Mágicas', pintura: 'Guerra de Pintura', feria: 'Feria de Tiro', robots: 'Invasión Robótica', duelo: 'Duelo de Luz' };
