// Audio 100% sintetizado (sin archivos): efectos y música por juego.
const PENTA = [0, 2, 4, 7, 9]; // escala pentatónica mayor: todo suena bonito junto

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.track = null;
    this.nextNote = 0;
    this.step = 0;
  }

  // Debe llamarse desde un gesto del usuario (clic / botón).
  unlock() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.musicGain.connect(this.master);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setInterval(() => this.schedule(), 50);
  }

  get t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  osc(type, freq, start, dur, vol, { to, dest, attack = 0.005, curve = 'exp' } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    else g.gain.linearRampToValueAtTime(0, start + dur);
    o.connect(g).connect(dest || this.master);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  noise(start, dur, vol, { freq = 1200, q = 1, type = 'lowpass', to, dest } = {}) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, start);
    if (to) f.frequency.exponentialRampToValueAtTime(to, start + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    s.connect(f).connect(g).connect(dest || this.master);
    s.start(start, Math.random() * 0.5);
    s.stop(start + dur + 0.05);
  }

  note(semi, base = 523.25) {
    return base * Math.pow(2, semi / 12);
  }

  play(name, opt = {}) {
    if (!this.ctx) return;
    const t = this.t;
    switch (name) {
      case 'bubbleShot':
        this.osc('sine', 300, t, 0.15, 0.25, { to: 700 });
        break;
      case 'pop': {
        const i = opt.note || 0;
        const semi = PENTA[i % 5] + 12 * Math.floor(i / 5);
        const f = this.note(semi, 392);
        this.osc('sine', f, t, 0.5, 0.35);
        this.osc('triangle', f * 2, t, 0.25, 0.12);
        this.osc('sine', 1400, t, 0.05, 0.15, { to: 300 });
        break;
      }
      case 'paintShot':
        this.noise(t, 0.12, 0.35, { freq: 2500, to: 600 });
        this.osc('sine', 220, t, 0.08, 0.2, { to: 120 });
        break;
      case 'splat':
        this.noise(t, 0.25, 0.5, { freq: 900, to: 200, q: 3 });
        this.osc('sine', 130, t, 0.18, 0.4, { to: 60 });
        break;
      case 'laser':
        this.osc('sawtooth', 1600, t, 0.14, 0.16, { to: 180 });
        this.osc('square', 800, t, 0.08, 0.06, { to: 100 });
        break;
      case 'blaster':
        this.osc('square', 900, t, 0.12, 0.12, { to: 120 });
        this.noise(t, 0.08, 0.2, { freq: 4000, type: 'highpass' });
        break;
      case 'empty':
        this.osc('square', 200, t, 0.04, 0.08);
        break;
      case 'boom': {
        const s = opt.s || 1;
        this.noise(t, 0.5 * s, 0.6, { freq: 1500, to: 80 });
        this.osc('sine', 110, t, 0.4 * s, 0.6, { to: 35 });
        break;
      }
      case 'spark':
        this.osc('square', 2400, t, 0.05, 0.08, { to: 1200 });
        this.noise(t, 0.05, 0.15, { freq: 5000, type: 'highpass' });
        break;
      case 'hurt':
        this.osc('sawtooth', 220, t, 0.35, 0.3, { to: 70 });
        this.noise(t, 0.2, 0.3, { freq: 800 });
        break;
      case 'tag':
        [0, 4, 7].forEach((s, i) => this.osc('square', this.note(s + 12), t + i * 0.05, 0.12, 0.12));
        break;
      case 'block':
        this.osc('triangle', 1800, t, 0.25, 0.2, { to: 900 });
        this.osc('sine', 600, t, 0.2, 0.15);
        break;
      case 'down':
        this.osc('sawtooth', 600, t, 0.8, 0.25, { to: 60 });
        break;
      case 'respawn':
        this.osc('sine', 300, t, 0.4, 0.2, { to: 1200 });
        break;
      case 'pickup':
        [0, 4, 7, 12].forEach((s, i) => this.osc('triangle', this.note(s), t + i * 0.06, 0.15, 0.2));
        break;
      case 'tick':
        this.osc('sine', 880, t, 0.1, 0.25);
        break;
      case 'go':
        this.osc('square', 1320, t, 0.35, 0.18);
        this.osc('sine', 660, t, 0.35, 0.25);
        break;
      case 'wave':
        [0, 7, 12].forEach((s, i) => this.osc('sawtooth', this.note(s - 12), t + i * 0.1, 0.25, 0.12));
        break;
      case 'alarm':
        for (let i = 0; i < 4; i++) this.osc('square', i % 2 ? 660 : 880, t + i * 0.2, 0.18, 0.12, { curve: 'lin' });
        break;
      case 'magic':
        for (let i = 0; i < 8; i++) this.osc('sine', this.note(PENTA[i % 5] + 12 * Math.floor(i / 5)), t + i * 0.04, 0.3, 0.12);
        break;
      case 'streak':
        [0, 3, 7, 10, 12].forEach((s, i) => this.osc('square', this.note(s), t + i * 0.05, 0.1, 0.1));
        break;
      case 'win':
        [0, 4, 7, 12, 7, 12].forEach((s, i) => this.osc('triangle', this.note(s), t + i * 0.12, 0.3, 0.22));
        break;
      case 'lose':
        [7, 6, 5, 0].forEach((s, i) => this.osc('triangle', this.note(s - 12), t + i * 0.2, 0.35, 0.2));
        break;
      case 'coreHit':
        this.osc('sawtooth', 150, t, 0.3, 0.3, { to: 60 });
        break;
      case 'orb':
        this.osc('sine', 500, t, 0.3, 0.12, { to: 250 });
        break;
      case 'gun': {
        // disparo realista: chasquido + golpe grave + cola
        this.noise(t, 0.09, 0.9, { freq: 6000, to: 900, type: 'bandpass', q: 0.6 });
        this.noise(t, 0.35, 0.5, { freq: 1800, to: 120 });
        this.osc('sine', 140, t, 0.18, 0.7, { to: 40 });
        break;
      }
      case 'shotgun':
        this.noise(t, 0.12, 1, { freq: 4000, to: 600, type: 'bandpass', q: 0.5 });
        this.noise(t, 0.6, 0.7, { freq: 1200, to: 70 });
        this.osc('sine', 90, t, 0.35, 0.9, { to: 30 });
        this.noise(t + 0.35, 0.08, 0.2, { freq: 2500, type: 'highpass' });
        this.noise(t + 0.48, 0.06, 0.2, { freq: 2000, type: 'highpass' });
        break;
      case 'shell':
        this.osc('triangle', 3200 + Math.random() * 800, t, 0.06, 0.06);
        this.osc('triangle', 2600 + Math.random() * 600, t + 0.07, 0.05, 0.04);
        break;
      case 'gore':
        this.noise(t, 0.18, 0.5, { freq: 500, to: 150, q: 4 });
        this.osc('sine', 80, t, 0.12, 0.3, { to: 50 });
        break;
      case 'splatter':
        this.noise(t, 0.4, 0.6, { freq: 700, to: 120, q: 3 });
        this.noise(t + 0.05, 0.25, 0.4, { freq: 300, q: 6 });
        break;
      case 'groan': {
        const f = 70 + Math.random() * 40;
        this.osc('sawtooth', f, t, 1.2, 0.12, { to: f * 0.7, attack: 0.2 });
        this.noise(t, 1.0, 0.15, { freq: 400, to: 200, q: 8 });
        break;
      }
      case 'screech':
        this.osc('sawtooth', 900, t, 0.5, 0.15, { to: 1800 });
        this.noise(t, 0.5, 0.25, { freq: 3000, q: 5 });
        break;
      case 'roar':
        this.osc('sawtooth', 55, t, 1.6, 0.35, { to: 40, attack: 0.15 });
        this.noise(t, 1.5, 0.5, { freq: 300, to: 90, q: 2 });
        break;
      case 'heartbeat':
        this.osc('sine', 55, t, 0.15, 0.6, { to: 40 });
        this.osc('sine', 50, t + 0.22, 0.15, 0.45, { to: 38 });
        break;
      case 'gob':
        this.osc('square', 300, t, 0.08, 0.1, { to: 500 });
        break;
    }
  }

  // ---------- música por pasos ----------
  setMusic(name) {
    if (this.track === name) return;
    this.track = name;
    this.step = 0;
    if (this.ctx) this.nextNote = this.t + 0.1;
  }

  schedule() {
    if (!this.ctx || !this.track || this.ctx.state !== 'running') return;
    const tr = TRACKS[this.track];
    if (!tr) return;
    const stepDur = 60 / tr.bpm / 4; // semicorcheas
    while (this.nextNote < this.t + 0.2) {
      tr.play(this, this.step, this.nextNote, stepDur);
      this.step++;
      this.nextNote += stepDur;
    }
  }
}

const g = (a) => a.musicGain;
const TRACKS = {
  horror: {
    bpm: 60,
    play(a, s, t, d) {
      // Dron grave, golpes lejanos y notas disonantes
      if (s % 32 === 0) a.osc('sawtooth', 41.2, t, d * 32, 0.1, { dest: g(a), attack: 2, curve: 'lin' });
      if (s % 32 === 16) a.osc('sine', 43.6, t, d * 16, 0.12, { dest: g(a), attack: 1, curve: 'lin' });
      if (s % 16 === 8 && Math.random() < 0.5) a.noise(t, 1.5, 0.12, { freq: 200, to: 60, dest: g(a) });
      if (s % 8 === 3 && Math.random() < 0.3) a.osc('sine', a.note([1, 6, 11][Math.floor(Math.random() * 3)], 440), t, 2.5, 0.025, { dest: g(a), attack: 0.4 });
    },
  },
  lobby: {
    bpm: 84,
    play(a, s, t, d) {
      const chords = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
      const ch = chords[Math.floor(s / 16) % 4];
      if (s % 16 === 0) ch.forEach((n) => a.osc('sine', a.note(n, 261.6), t, d * 15, 0.08, { dest: g(a), attack: 0.3, curve: 'lin' }));
      if (s % 4 === 2) a.osc('triangle', a.note(ch[(s / 4) % 3 | 0] + 12, 261.6), t, d * 3, 0.05, { dest: g(a) });
    },
  },
  bubbles: {
    bpm: 96,
    play(a, s, t, d) {
      const prog = [0, 5, -3, 7];
      const root = prog[Math.floor(s / 16) % 4];
      if (s % 8 === 0) a.osc('sine', a.note(root - 12, 261.6), t, d * 6, 0.18, { dest: g(a) });
      if (s % 2 === 0) {
        const pat = [0, 4, 7, 12, 9, 7, 4, 2];
        a.osc('triangle', a.note(root + pat[(s / 2) % 8], 523.25), t, d * 1.5, 0.05, { dest: g(a) });
      }
      if (s % 16 === 12) a.osc('sine', 2093, t, 0.3, 0.03, { dest: g(a) });
    },
  },
  paint: {
    bpm: 118,
    play(a, s, t, d) {
      const prog = [0, 0, 5, 7];
      const root = prog[Math.floor(s / 16) % 4];
      if (s % 4 === 0) a.osc('square', a.note(root - 24, 261.6), t, d * 1.5, 0.12, { dest: g(a) });
      if (s % 4 === 2) a.osc('square', a.note(root - 12, 261.6), t, d * 1, 0.06, { dest: g(a) });
      if (s % 8 === 4) a.noise(t, 0.08, 0.18, { freq: 3000, type: 'highpass', dest: g(a) });
      if (s % 8 === 0) a.osc('sine', 120, t, 0.15, 0.4, { to: 50, dest: g(a) });
      const mel = [0, -1, 4, -1, 7, -1, 4, 2, 0, -1, 9, 7, 4, -1, 2, -1];
      if (mel[s % 16] >= 0 && Math.floor(s / 32) % 2 === 1) a.osc('triangle', a.note(root + mel[s % 16], 523.25), t, d * 1.2, 0.06, { dest: g(a) });
    },
  },
  robots: {
    bpm: 126,
    play(a, s, t, d) {
      const prog = [0, 0, -4, -2];
      const root = prog[Math.floor(s / 16) % 4];
      if (s % 2 === 0) a.osc('sawtooth', a.note(root - 24 + (s % 4 === 2 ? 12 : 0), 220), t, d * 0.9, 0.07, { dest: g(a) });
      if (s % 4 === 0) a.osc('sine', 110, t, 0.18, 0.45, { to: 45, dest: g(a) });
      if (s % 8 === 4) a.noise(t, 0.12, 0.22, { freq: 1800, q: 0.8, dest: g(a) });
      if (s % 2 === 1) a.noise(t, 0.03, 0.06, { freq: 7000, type: 'highpass', dest: g(a) });
    },
  },
  duel: {
    bpm: 108,
    play(a, s, t, d) {
      const prog = [0, -4, -7, -2];
      const root = prog[Math.floor(s / 16) % 4];
      if (s % 2 === 0) a.osc('sawtooth', a.note(root - 24, 220), t, d * 1.8, 0.06, { dest: g(a) });
      if (s % 8 === 0) a.osc('sine', 100, t, 0.2, 0.45, { to: 40, dest: g(a) });
      if (s % 8 === 4) a.noise(t, 0.15, 0.2, { freq: 2200, q: 0.7, dest: g(a) });
      const arp = [0, 3, 7, 10, 12, 10, 7, 3];
      if (s % 2 === 1) a.osc('square', a.note(root + arp[(s >> 1) % 8], 440), t, d, 0.025, { dest: g(a) });
    },
  },
};
