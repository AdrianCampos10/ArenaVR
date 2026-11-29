// Paneles de texto dibujados en canvas (se ven bien dentro del visor).
import * as THREE from 'three';

export class Panel {
  constructor(widthM, heightM, pxPerM = 700) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(widthM * pxPerM);
    this.canvas.height = Math.round(heightM * pxPerM);
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), mat);
    this.mesh.renderOrder = 999;
    this.w = this.canvas.width;
    this.h = this.canvas.height;
    this.last = '';
  }

  // Redibuja solo si cambió la "clave" del contenido.
  draw(key, fn) {
    if (key === this.last) return;
    this.last = key;
    this.ctx.clearRect(0, 0, this.w, this.h);
    fn(this.ctx, this.w, this.h);
    this.tex.needsUpdate = true;
  }

  set visible(v) {
    this.mesh.visible = v;
  }

  get visible() {
    return this.mesh.visible;
  }
}

export function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

export function star(ctx, cx, cy, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#ffd23f' : 'rgba(255,255,255,0.15)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#fff3b0' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function text(ctx, str, x, y, size, color = '#fff', align = 'center', weight = 800, maxWidth) {
  // Ajusta el tamaño para que el texto nunca se salga del panel.
  const limit = maxWidth || (align === 'center' ? ctx.canvas.width - 40 : align === 'right' ? x - 20 : ctx.canvas.width - x - 20);
  ctx.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const wpx = ctx.measureText(str).width;
  if (wpx > limit && limit > 0) {
    size = Math.max(10, Math.floor((size * limit) / wpx));
    ctx.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

// Etiqueta de texto (sprite) para nombres y puntos flotantes.
export function makeLabel(str, color = '#fff', size = 64, bg = 'rgba(0,0,0,0.45)') {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(str).width) + size;
  c.width = w;
  c.height = size * 1.5;
  if (bg) roundRect(ctx, 0, 0, w, c.height, size * 0.4, bg);
  text(ctx, str, w / 2, c.height / 2, size, color);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const hM = 0.09 * (size / 64);
  sp.scale.set((hM * w) / c.height, hM, 1);
  sp.renderOrder = 50;
  return sp;
}
