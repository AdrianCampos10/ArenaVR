// Geometría del búnker: paredes en el borde de la arena con ventanas.
// Los disparos solo pasan por las ventanas (las paredes bloquean).
const V = require('./vec');

const SILL = 0.85; // altura del alféizar
const TOP = 1.8; // altura superior de la ventana
const WALL_H = 2.3;

function buildBunker(arena) {
  const hw = arena.w / 2;
  const hl = arena.l / 2;
  const walls = [
    // n = normal hacia adentro; axis = eje a lo largo de la pared
    { id: 0, plane: 'x', at: -hw, n: [1, 0, 0], len: arena.l },
    { id: 1, plane: 'x', at: hw, n: [-1, 0, 0], len: arena.l },
    { id: 2, plane: 'z', at: -hl, n: [0, 0, 1], len: arena.w },
    { id: 3, plane: 'z', at: hl, n: [0, 0, -1], len: arena.w },
  ];
  const windows = [];
  for (const w of walls) {
    const count = Math.max(1, Math.floor(w.len / 1.6));
    const width = w.plane === 'x' ? 0.95 : 1.0;
    for (let i = 0; i < count; i++) {
      const along = -w.len / 2 + (w.len * (i + 0.5)) / count;
      const c = w.plane === 'x' ? [w.at, (SILL + TOP) / 2, along] : [along, (SILL + TOP) / 2, w.at];
      windows.push({ id: windows.length, wall: w.id, c, n: w.n, along, w: width, y0: SILL, y1: TOP });
    }
  }
  return { walls, windows, sill: SILL, top: TOP, wallH: WALL_H };
}

// Primer cruce del rayo con una pared. Devuelve { t, through, win } o null si no cruza.
function wallHit(b, o, d) {
  let best = null;
  for (const w of b.walls) {
    const axis = w.plane === 'x' ? 0 : 2;
    const denom = d[axis];
    if (Math.abs(denom) < 1e-6) continue;
    const t = (w.at - o[axis]) / denom;
    if (t <= 1e-4) continue;
    // solo cuenta si el rayo va hacia afuera de esa pared
    if (V.dot(d, w.n) >= 0) continue;
    if (best && t >= best.t) continue;
    best = { t, wall: w };
  }
  if (!best) return null;
  const p = V.add(o, V.mul(d, best.t));
  if (p[1] > b.wallH) return { t: best.t, through: true }; // por encima de la pared
  const along = best.wall.plane === 'x' ? p[2] : p[0];
  const win = b.windows.find((wn) => wn.wall === best.wall.id && Math.abs(along - wn.along) <= wn.w / 2 && p[1] >= wn.y0 && p[1] <= wn.y1);
  return { t: best.t, through: !!win, win, p };
}

// Punto afuera de una ventana, a cierta profundidad y desplazamiento lateral.
function outsidePoint(win, depth, lateral) {
  const out = V.mul(win.n, -depth);
  const side = win.n[0] !== 0 ? [0, 0, 1] : [1, 0, 0];
  return V.add(V.add([win.c[0], 0, win.c[2]], out), V.mul(side, lateral));
}

module.exports = { buildBunker, wallHit, outsidePoint };
