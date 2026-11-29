// Motor del cliente: render, WebXR (realidad mixta / VR), controles, calibración,
// blaster, avatares de los demás jugadores y HUD.
import * as THREE from 'three';
import { Panel, roundRect, text } from './hud.js';
import { FX } from './fx.js';
import { makeBlaster, makeLaser, makeAvatar, makeEnvironment, makeArenaBounds, setBlasterColor } from './models.js';

const CAL_KEY = 'arenaCalibration';
const SET_KEY = 'arenaSettings';

export class Engine {
  constructor({ audio, onShoot, onShield, onPose, onCalibrated }) {
    this.audio = audio;
    this.onShoot = onShoot;
    this.onShield = onShield;
    this.onPose = onPose;
    this.onCalibrated = onCalibrated;
    this.settings = { vr: false, leftHanded: false, aimPitch: 0, quality: 'auto', ...safeJSON(localStorage.getItem(SET_KEY)) };
    // Perfil del visor: el Quest 2 tiene menos GPU (y passthrough en blanco y negro).
    const ua = navigator.userAgent;
    this.device = /Quest 3S/i.test(ua) ? 'Quest 3S' : /Quest 3/i.test(ua) ? 'Quest 3' : /Quest 2/i.test(ua) ? 'Quest 2' : /Quest Pro/i.test(ua) ? 'Quest Pro' : /Quest/i.test(ua) ? 'Quest' : 'PC';
    this.lowSpec = this.settings.quality === 'low' || (this.settings.quality === 'auto' && (this.device === 'Quest 2' || this.device === 'Quest'));
    this.mode = null;
    this.fireCooldown = 0.3;
    this.canFire = true;
    this.lastFire = -1;
    this.triggerHeld = false;
    this.targets = []; // objetos para la mira láser
    this.time = 0;
    this.arenaSize = { w: 2.5, l: 5 };

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: /shot=1/.test(location.search) }));
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.setSize(window.innerWidth, window.innerHeight);
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    document.body.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.03, 100);
    this.camera.position.set(0, 1.6, 0);
    this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#445', 1.6);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#ffffff', 1.6));
    sun.position.set(2, 5, 3);
    this.scene.add(sun);

    // Todo el contenido del juego vive en coordenadas de la arena dentro de este grupo.
    this.arena = new THREE.Group();
    this.scene.add(this.arena);
    this.fx = new FX(this.arena);
    this.envGroup = new THREE.Group();
    this.arena.add(this.envGroup);
    this.bounds = makeArenaBounds(2.5, 5);
    this.arena.add(this.bounds);
    this.applyCalibration(safeJSON(localStorage.getItem(CAL_KEY)));

    // Blaster y mira
    this.blasterHolder = new THREE.Group();
    this.blaster = makeBlaster('duel');
    this.blasterHolder.add(this.blaster);
    this.laser = makeLaser();
    this.blasterHolder.add(this.laser);
    this.laserOn = true;
    this.shieldMesh = null;

    // Avatares
    this.avatars = new Map();

    // HUD pegado a la cámara
    this.hudTop = new Panel(0.9, 0.13, 900);
    this.hudTop.mesh.position.set(0, 0.33, -1.15);
    this.hudTop.mesh.rotation.x = 0.2;
    this.camera.add(this.hudTop.mesh);
    this.hudCenter = new Panel(1.3, 0.8, 800);
    this.hudCenter.mesh.position.set(0, -0.08, -1.6);
    this.hudCenter.visible = false;
    this.camera.add(this.hudCenter.mesh);
    this.banner = new Panel(1.3, 0.22, 800);
    this.banner.mesh.position.set(0, 0.17, -1.4);
    this.banner.visible = false;
    this.camera.add(this.banner.mesh);
    this.bannerT = 0;
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#ff0000', transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.flash.position.z = -0.2;
    this.flash.renderOrder = 1000;
    this.camera.add(this.flash);
    this.flashT = 0;
    this.downTint = false;

    // Escritorio
    this.keys = {};
    this.yaw = 0;
    this.pitch = 0;
    this.raycaster = new THREE.Raycaster();
    this.tmp = new THREE.Vector3();
    this.poseAcc = 0;
    this.calHold = 0;

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      r.setSize(window.innerWidth, window.innerHeight);
    });
    this.timer = new THREE.Timer();
    r.setAnimationLoop((t, frame) => this.frame(t, frame));
  }

  saveSettings() {
    localStorage.setItem(SET_KEY, JSON.stringify(this.settings));
  }

  // ---------- modos ----------
  async startXR() {
    const xr = navigator.xr;
    if (!xr) throw new Error('Este navegador no soporta WebXR');
    const ar = !this.settings.vr && (await xr.isSessionSupported('immersive-ar').catch(() => false));
    const session = await xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor', 'hand-tracking'],
    });
    this.passthrough = ar;
    this.renderer.xr.setFoveation(1);
    // Quest 2: menos resolución interna para mantener 72 fps estables
    this.renderer.xr.setFramebufferScaleFactor(this.lowSpec ? 0.8 : 1);
    await this.renderer.xr.setSession(session);
    this.mode = 'xr';
    if (!this.controllers) this.setupControllers();
    this.updateEnvVisibility();
    // El Quest cierra la sesión VR al quitarse el visor, entrar en reposo o pulsar el botón Meta
    // (muy común durante una pausa). No recargamos: el juego sigue cargado y main.js muestra
    // un botón para volver a entrar (WebXR exige un toque del usuario para iniciar la sesión).
    session.addEventListener('end', () => {
      this.triggerHeld = false;
      this.setShield?.(false);
      if (this.onXREnd) this.onXREnd();
      else location.reload();
    });
  }

  startDesktop() {
    this.mode = 'desktop';
    this.passthrough = false;
    this.arena.position.set(0, 0, 0);
    this.arena.rotation.set(0, 0, 0);
    this.blasterHolder.position.set(0.15, -0.15, -0.34);
    this.blasterHolder.scale.setScalar(0.85);
    this.camera.add(this.blasterHolder);
    this.laser.visible = false;
    const cross = new THREE.Mesh(new THREE.RingGeometry(0.004, 0.006, 20), new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false }));
    cross.position.z = -0.5;
    cross.renderOrder = 1001;
    this.camera.add(cross);
    const el = this.renderer.domElement;
    el.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== el) el.requestPointerLock?.();
      if (e.button === 0) this.triggerHeld = true;
      if (e.button === 2) this.setShield(true);
    });
    el.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.triggerHeld = false;
      if (e.button === 2) this.setShield(false);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== el) return;
      this.yaw -= e.movementX * 0.0025;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - e.movementY * 0.0025));
    });
    const KEY_ACTIONS = { Digit1: 'weapon1', Digit2: 'weapon2', Digit3: 'weapon3', KeyE: 'nextWeapon', KeyR: 'reload', KeyG: 'grenade', KeyQ: 'special' };
    window.addEventListener('keydown', (e) => {
      if (!this.keys[e.code] && KEY_ACTIONS[e.code]) this.action(KEY_ACTIONS[e.code]);
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => (this.keys[e.code] = false));
    this.updateEnvVisibility();
  }

  startSpectator() {
    this.mode = 'spectator';
    this.passthrough = false;
    this.hudTop.mesh.position.set(0, 0.36, -1.2);
    this.hudTop.mesh.rotation.x = 0;
    this.hudTop.mesh.scale.setScalar(1.1);
    // Marcador lateral con los jugadores (solo TV)
    this.scoreboard = new Panel(0.42, 0.62, 800);
    this.scoreboard.mesh.position.set(0.66, -0.05, -1.2);
    this.scoreboard.visible = false;
    this.camera.add(this.scoreboard.mesh);
    this.updateEnvVisibility();
  }

  // Posición de escritorio inicial (para no aparecer todos en el mismo punto).
  placeDesktop(x, z, yaw) {
    this.camera.position.set(x, 1.6, z);
    this.yaw = yaw;
  }

  setupControllers() {
    const r = this.renderer;
    this.controllers = [0, 1].map((i) => {
      const c = r.xr.getController(i);
      this.scene.add(c);
      c.addEventListener('connected', (e) => {
        c.userData.source = e.data;
        c.userData.hand = e.data.handedness;
        this.assignHands();
      });
      c.addEventListener('disconnected', () => {
        c.userData.source = null;
      });
      c.addEventListener('selectstart', () => {
        if (c === this.gunCtrl) this.triggerHeld = true;
      });
      c.addEventListener('selectend', () => {
        if (c === this.gunCtrl) this.triggerHeld = false;
      });
      c.addEventListener('squeezestart', () => {
        if (c === this.offCtrl) this.setShield(true);
      });
      c.addEventListener('squeezeend', () => {
        if (c === this.offCtrl) this.setShield(false);
      });
      return c;
    });
  }

  assignHands() {
    const want = this.settings.leftHanded ? 'left' : 'right';
    const gun = this.controllers.find((c) => c.userData.hand === want) || this.controllers.find((c) => c.userData.source);
    const off = this.controllers.find((c) => c !== gun && c.userData.source);
    this.gunCtrl = gun;
    this.offCtrl = off;
    if (gun) {
      gun.add(this.blasterHolder);
      this.blasterHolder.rotation.x = THREE.MathUtils.degToRad(this.settings.aimPitch);
    }
    if (off && this.shieldMesh) off.add(this.shieldMesh);
  }

  setShield(on) {
    if (this.shieldOn === on) return;
    this.shieldOn = on;
    this.onShield?.(on);
  }

  // ---------- estilo por juego ----------
  setStyle({ blaster = 'duel', color = '#22c7ff', env, laser = true, shield = false, fireCooldown = 0.3, virtual = false }) {
    // virtual: el juego dibuja un mundo completo (búnker, arena) aunque haya passthrough;
    // los compañeros se ven como avatares completos.
    this.forceVirtual = virtual;
    this.setBlasterStyle(blaster, color);
    this.laserOn = laser;
    this.laser.visible = laser && this.mode === 'xr';
    this.laser.userData.beam.material.color.set(color);
    this.laser.userData.dot.material.color.set(color);
    this.fireCooldown = fireCooldown;
    if (this.shieldMesh) this.shieldMesh.parent?.remove(this.shieldMesh);
    this.shieldMesh = null;
    if (shield) {
      const geo = new THREE.CircleGeometry(0.22, 6);
      this.shieldMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.shieldMesh.position.set(0, 0, -0.08);
      if (this.offCtrl) this.offCtrl.add(this.shieldMesh);
      else if (this.mode === 'desktop') {
        this.shieldMesh.position.set(-0.2, -0.1, -0.45);
        this.camera.add(this.shieldMesh);
      }
    }
    this.envGroup.clear();
    if (env) this.envGroup.add(makeEnvironment(env));
    this.updateEnvVisibility();
  }

  setBlasterStyle(style, color) {
    if (this.blasterKey === style + color && this.blaster) return;
    this.blasterKey = style + color;
    if (this.blaster) this.blasterHolder.remove(this.blaster);
    this.blaster = makeBlaster(style, color);
    this.blasterHolder.add(this.blaster);
  }

  // Rayo de la mano libre (granadas), en coordenadas de la arena.
  offRay() {
    if (this.mode === 'xr' && this.offCtrl) {
      const o = this.offCtrl.getWorldPosition(new THREE.Vector3());
      const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.offCtrl.getWorldQuaternion(new THREE.Quaternion()));
      return { o: this.toArena(o), d: this.dirToArena(d) };
    }
    const r = this.aimRay();
    return { o: this.toArena(this.camera.localToWorld(new THREE.Vector3(-0.2, -0.15, -0.3))), d: r.d };
  }

  // ¿Se ve la habitación real detrás del contenido?
  get seeReal() {
    return this.passthrough && !this.forceVirtual;
  }

  setMyColor(color) {
    setBlasterColor(this.blaster, color);
  }

  updateEnvVisibility() {
    this.envGroup.visible = !this.seeReal;
    this.scene.background = null;
    this.renderer.setClearColor(0x000000, this.seeReal ? 0 : 1);
  }

  setArenaSize(w, l) {
    if (w === this.arenaSize.w && l === this.arenaSize.l) return;
    this.arenaSize = { w, l };
    this.arena.remove(this.bounds);
    this.bounds = makeArenaBounds(w, l);
    this.arena.add(this.bounds);
  }

  // ---------- calibración ----------
  applyCalibration(cal) {
    if (!cal) return;
    this.cal = cal;
    this.arena.position.set(cal.x, 0, cal.z);
    this.arena.rotation.set(0, cal.yaw, 0);
  }

  // Calibración con 2 marcadores en el piso: el 1 en el centro de la arena y el 2 a 1 m
  // sobre el eje largo. Se toca cada uno con la punta del blaster y se presiona B / Y.
  calibrationPoint() {
    const p = this.blaster.localToWorld(this.blaster.userData.muzzle.clone());
    if (!this.calP1) {
      this.calP1 = p;
      this.audio.play('tick');
      this.haptic(0.6, 100);
      this.showBanner('Punto 1 ✓  Ahora toca el punto 2 y presiona B', '#7dffb0', 6);
      return;
    }
    const p1 = this.calP1;
    this.calP1 = null;
    const d = new THREE.Vector3(p.x - p1.x, 0, p.z - p1.z);
    const len = d.length();
    if (len < 0.5 || len > 1.6) {
      this.audio.play('lose');
      this.showBanner(`Distancia ${len.toFixed(2)} m: los marcadores deben estar a 1 m. Repite`, '#ff7777', 4);
      return;
    }
    d.normalize();
    const cal = { x: p1.x, z: p1.z, yaw: Math.atan2(d.x, d.z), at: Date.now() };
    localStorage.setItem(CAL_KEY, JSON.stringify(cal));
    this.applyCalibration(cal);
    this.audio.play('magic');
    this.haptic(0.8, 200);
    this.showBanner('¡Arena calibrada!', '#7dffb0', 3, true);
    this.onCalibrated?.(cal);
    return true;
  }

  // ---------- conversión de coordenadas ----------
  toArena(v) {
    return this.arena.worldToLocal(v.clone());
  }

  dirToArena(d) {
    const q = this.arena.getWorldQuaternion(new THREE.Quaternion()).invert();
    return d.clone().applyQuaternion(q).normalize();
  }

  headArena() {
    return this.toArena(this.camera.getWorldPosition(this.tmp));
  }

  // Rayo de disparo en coordenadas de la arena.
  aimRay() {
    if (this.mode === 'desktop') {
      const o = this.camera.getWorldPosition(new THREE.Vector3());
      const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()));
      return { o: this.toArena(o), d: this.dirToArena(d), muzzle: this.toArena(this.blaster.localToWorld(this.blaster.userData.muzzle.clone())) };
    }
    const m = this.blaster.localToWorld(this.blaster.userData.muzzle.clone());
    const o = this.blasterHolder.getWorldPosition(new THREE.Vector3());
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.blasterHolder.getWorldQuaternion(new THREE.Quaternion()));
    return { o: this.toArena(o), d: this.dirToArena(d), muzzle: this.toArena(m) };
  }

  haptic(intensity = 0.5, ms = 60, ctrl) {
    const c = ctrl || this.gunCtrl;
    const gp = c && c.userData.source && c.userData.source.gamepad;
    const h = gp && gp.hapticActuators && gp.hapticActuators[0];
    if (h && h.pulse) h.pulse(intensity, ms);
  }

  // ---------- avatares ----------
  updateAvatars(players, meId, colors, dt) {
    const seen = new Set();
    const myHead = this.mode === 'xr' || this.mode === 'desktop' ? this.headArena() : null;
    this.proxCd = Math.max(0, (this.proxCd || 0) - dt);
    for (const p of players) {
      if (p.i === meId && this.mode !== 'spectator') continue;
      seen.add(p.i);
      let a = this.avatars.get(p.i);
      const color = colors[p.t % colors.length];
      const look = color + (p.sk || '');
      if (!a || a.userData.look !== look || a.userData.name !== p.n) {
        if (a) this.arena.remove(a, a.userData.hand, a.userData.shield);
        a = this.avatarFactory ? this.avatarFactory(p, color) : makeAvatar(p.n, color, !!p.b);
        a.userData.look = look;
        a.userData.color = color;
        a.userData.name = p.n;
        a.position.fromArray(p.h);
        this.arena.add(a, a.userData.hand, a.userData.shield);
        this.avatars.set(p.i, a);
      }
      const av = a.userData.avatar;
      a.position.lerp(this.tmp.fromArray(p.h), 1 - Math.exp(-dt * 14));
      av.rotation.y = lerpAngle(av.rotation.y, p.y, 1 - Math.exp(-dt * 12));
      a.userData.hand.position.lerp(this.tmp.fromArray(p.r), 1 - Math.exp(-dt * 14));
      a.userData.hand.rotation.y = p.y + Math.PI;
      // En realidad mixta la persona real se ve: el cuerpo virtual es solo un halo.
      av.userData.body.visible = !this.seeReal || !!p.b;
      av.userData.shell.visible = !this.seeReal || !!p.b;
      const down = !!p.dn;
      const blink = p.iv && Math.floor(this.time * 10) % 2 === 0;
      av.visible = !blink;
      // Seguridad: si otra persona real está muy cerca, avisa (sobre todo en VR sin passthrough).
      const near = myHead && !p.b && Math.hypot(p.h[0] - myHead.x, p.h[2] - myHead.z) < 0.55;
      if (near && this.proxCd <= 0) {
        this.proxCd = 1.2;
        this.haptic(0.5, 120);
        if (!this.seeReal) this.showBanner(`¡Cuidado! ${p.n} está muy cerca`, '#ff7777', 1.2);
      }
      av.userData.visor.material.color.set(down ? '#555' : a.userData.visorColor || color);
      av.userData.ring.material.color.set(near ? '#ff2a2a' : down ? '#555' : a.userData.ringColor || color);
      if (av.userData.body.material) av.userData.body.material.opacity = near && !this.seeReal ? 0.6 : 0.22;
      const sh = a.userData.shield;
      sh.visible = !!p.sh && !!p.l;
      if (sh.visible) {
        sh.position.fromArray(p.l);
        sh.rotation.y = p.y;
      }
    }
    for (const [id, a] of this.avatars) {
      if (!seen.has(id)) {
        this.arena.remove(a, a.userData.hand, a.userData.shield);
        this.avatars.delete(id);
      }
    }
  }

  clearAvatars() {
    for (const a of this.avatars.values()) this.arena.remove(a, a.userData.hand, a.userData.shield);
    this.avatars.clear();
  }

  // ---------- HUD ----------
  showBanner(str, color = '#ffffff', sec = 2.2, big = false) {
    this.bannerT = sec;
    this.banner.visible = true;
    this.banner.last = '';
    this.banner.draw(str + color + big, (ctx, w, h) => {
      roundRect(ctx, 10, 10, w - 20, h - 20, 40, 'rgba(10,12,30,0.72)');
      text(ctx, str, w / 2, h / 2, big ? 96 : 64, color);
    });
  }

  flashScreen(color = '#ff0000', strength = 0.45) {
    this.flash.material.color.set(color);
    this.flash.material.opacity = strength;
    this.flashT = strength;
  }

  // ---------- bucle ----------
  frame(t, xrFrame) {
    this.timer.update(t);
    const dt = Math.min(0.05, this.timer.getDelta());
    this.time += dt;

    if (this.mode === 'desktop') this.desktopMove(dt);
    if (this.mode === 'spectator') {
      // Cámara de TV: gira despacio alrededor de la arena (o vista fija del juego).
      if (this.tvView) {
        const v = this.tvView;
        this.camera.position.set(v.pos[0] + Math.sin(this.time * 0.2) * 0.6, v.pos[1], v.pos[2]);
        this.camera.lookAt(v.look[0], v.look[1], v.look[2]);
      } else {
        const a = this.time * 0.07;
        const rad = 3.6 + Math.sin(this.time * 0.05) * 0.4;
        this.camera.position.set(Math.sin(a) * rad, 2.5, Math.cos(a) * rad * 1.25);
        this.camera.lookAt(0, 1.15, 0);
      }
    }

    if (this.mode === 'xr' || this.mode === 'desktop') {
      this.handleFire();
      this.updateLaser();
      this.xrButtons(dt);
      this.poseAcc += dt;
      if (this.poseAcc > 0.05) {
        this.poseAcc = 0;
        this.sendPose();
      }
      this.updateSafety();
    }
    if (this.shieldMesh) {
      const target = this.shieldOn ? 0.45 : 0;
      this.shieldMesh.material.opacity += (target - this.shieldMesh.material.opacity) * Math.min(1, dt * 15);
    }

    if (this.bannerT > 0) {
      // Si hay panel central (intro / resultados), el aviso va debajo para no taparlo.
      this.banner.mesh.position.y = this.hudCenter.visible ? -0.6 : 0.17;
      this.bannerT -= dt;
      const k = Math.min(1, this.bannerT * 3);
      this.banner.mesh.material.opacity = k;
      if (this.bannerT <= 0) this.banner.visible = false;
    }
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 1.2);
      this.flash.material.opacity = this.downTint ? Math.max(0.35, this.flashT) : this.flashT;
    } else if (this.downTint) {
      this.flash.material.color.set('#202030');
      this.flash.material.opacity = 0.45;
    } else {
      this.flash.material.opacity = 0;
    }

    this.onFrame?.(dt, this.time);
    this.fx.update(dt, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  desktopMove(dt) {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const sp = 1.6 * dt;
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rgt = new THREE.Vector3(-f.z, 0, f.x);
    const p = this.camera.position;
    if (this.keys.KeyW) p.addScaledVector(f, sp);
    if (this.keys.KeyS) p.addScaledVector(f, -sp);
    if (this.keys.KeyA) p.addScaledVector(rgt, -sp);
    if (this.keys.KeyD) p.addScaledVector(rgt, sp);
    p.x = Math.max(-this.arenaSize.w / 2 + 0.2, Math.min(this.arenaSize.w / 2 - 0.2, p.x));
    p.z = Math.max(-this.arenaSize.l / 2 + 0.2, Math.min(this.arenaSize.l / 2 - 0.2, p.z));
  }

  handleFire() {
    if (!this.triggerHeld) return;
    if (this.time - this.lastFire < this.fireCooldown) return;
    this.lastFire = this.time;
    if (!this.canFire) {
      this.audio.play('empty');
      return;
    }
    const ray = this.aimRay();
    // Retroceso visual
    this.blaster.position.z = 0.025;
    this.haptic(0.4, 40);
    this.onShoot?.(ray);
  }

  updateLaser() {
    this.blaster.position.z *= 0.8;
    if (this.mode !== 'xr' || !this.laserOn) return;
    const holder = this.blasterHolder;
    const o = holder.getWorldPosition(new THREE.Vector3());
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(holder.getWorldQuaternion(new THREE.Quaternion()));
    this.raycaster.set(o, d);
    this.raycaster.far = 8;
    const hits = this.targets.length ? this.raycaster.intersectObjects(this.targets, true) : [];
    const len = hits.length ? hits[0].distance : 2.5;
    this.laser.userData.beam.scale.z = len;
    this.laser.userData.dot.position.z = -len;
    this.laser.userData.dot.visible = hits.length > 0;
    this.laser.userData.beam.material.opacity = hits.length ? 0.5 : 0.18;
  }

  // Botones del control: B / Y = punto de calibración; stick = ajustar ángulo del blaster.
  xrButtons(dt) {
    if (this.mode !== 'xr' || !this.gunCtrl) return;
    const gp = this.gunCtrl.userData.source && this.gunCtrl.userData.source.gamepad;
    if (!gp) return;
    // Acciones de juego (flanco de subida de cada botón)
    const og = this.offCtrl && this.offCtrl.userData.source && this.offCtrl.userData.source.gamepad;
    const pressed = {
      a: !!(gp.buttons[4] && gp.buttons[4].pressed),
      grip: !!(gp.buttons[1] && gp.buttons[1].pressed),
      offTrig: !!(og && og.buttons[0] && og.buttons[0].pressed),
    };
    this.btnWas = this.btnWas || {};
    if (pressed.a && !this.btnWas.a) this.action('nextWeapon');
    if (pressed.grip && !this.btnWas.grip) this.action('reload');
    if (pressed.offTrig && !this.btnWas.offTrig) this.action('grenade');
    this.btnWas = pressed;
    // Recarga física: golpear el blaster con la otra mano
    if (this.offCtrl) {
      const d = this.offCtrl.getWorldPosition(new THREE.Vector3()).distanceTo(this.blasterHolder.getWorldPosition(new THREE.Vector3()));
      if (d < 0.13 && !this.clapWas) this.action('reload');
      this.clapWas = d < 0.2 ? (this.clapWas || d < 0.13) : false;
    }
    const bBtn = !!(gp.buttons[5] && gp.buttons[5].pressed);
    if (!this.allowCalibration && bBtn && !this.bWas) this.action('special');
    if (this.allowCalibration) {
      const b = bBtn;
      if (b && !this.bWas) this.calibrationPoint();
      const ax = gp.axes[3] || 0;
      if (Math.abs(ax) > 0.6) {
        this.settings.aimPitch = Math.max(-45, Math.min(45, this.settings.aimPitch - Math.sign(ax) * dt * 20));
        this.blasterHolder.rotation.x = THREE.MathUtils.degToRad(this.settings.aimPitch);
        this.aimDirty = true;
      } else if (this.aimDirty) {
        this.aimDirty = false;
        this.saveSettings();
      }
    }
    this.bWas = bBtn;
  }

  // Acciones semánticas: weapon1..3, nextWeapon, reload, grenade, special
  action(name) {
    this.onAction?.(name);
  }

  sendPose() {
    const h = this.headArena();
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()));
    const fa = this.dirToArena(f);
    const ray = this.aimRay();
    let l = null;
    if (this.mode === 'xr' && this.offCtrl) l = this.toArena(this.offCtrl.getWorldPosition(new THREE.Vector3()));
    if (this.mode === 'desktop') l = this.toArena(this.camera.localToWorld(new THREE.Vector3(-0.2, -0.1, -0.45)));
    this.onPose?.({
      h: [h.x, h.y, h.z].map(r3),
      y: Math.atan2(fa.x, fa.z),
      r: [ray.muzzle.x, ray.muzzle.y, ray.muzzle.z].map(r3),
      rd: [ray.d.x, ray.d.y, ray.d.z].map(r3),
      l: l ? [l.x, l.y, l.z].map(r3) : null,
    });
  }

  // Muestra las paredes virtuales cuando la cabeza o la mano se acerca al borde.
  updateSafety() {
    const h = this.headArena();
    const { w, l } = this.arenaSize;
    for (const wall of this.bounds.userData.walls) {
      const d = wall.axis === 'x' ? Math.abs(wall.at - h.x) : Math.abs(wall.at - h.z);
      const a = d < 0.6 ? (0.6 - d) / 0.6 : 0;
      wall.m.material.uniforms.alpha.value = a * 0.9;
    }
    const out = Math.abs(h.x) > w / 2 + 0.1 || Math.abs(h.z) > l / 2 + 0.1;
    if (out && !this.warnedOut) {
      this.warnedOut = true;
      this.showBanner('¡Regresa a la arena!', '#ff6a6a', 2);
    } else if (!out) this.warnedOut = false;
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

const r3 = (n) => Math.round(n * 1000) / 1000;

function safeJSON(s) {
  try {
    return JSON.parse(s) || undefined;
  } catch {
    return undefined;
  }
}
