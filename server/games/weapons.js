// Armas compartidas por los juegos de estilo militar / sci-fi.
const WEAPONS = {
  rifle: { name: 'Rifle', cd: 0.13, mag: 30, dmg: 1, pellets: 1, spread: 0.012 },
  escopeta: { name: 'Escopeta', cd: 0.75, mag: 6, dmg: 1, pellets: 6, spread: 0.07 },
  precision: { name: 'Precisión', cd: 1.1, mag: 5, dmg: 5, pellets: 1, spread: 0 },
  pistola: { name: 'Pistola', cd: 0.25, mag: 15, dmg: 2, pellets: 1, spread: 0.006 },
  escopetaPesada: { name: 'Escopeta', cd: 0.85, mag: 8, dmg: 1.2, pellets: 9, spread: 0.06 },
  asalto: { name: 'Rifle de asalto', cd: 0.095, mag: 32, dmg: 1.4, pellets: 1, spread: 0.014 },
  // Escudo Nova
  plasma: { name: 'Plasma', cd: 0.22, mag: 40, dmg: 1, pellets: 1, spread: 0.01, shieldMult: 2.2, hpMult: 0.5 },
  carabina: { name: 'Carabina', cd: 0.14, mag: 32, dmg: 1, pellets: 1, spread: 0.012, shieldMult: 0.7, hpMult: 1.6 },
  fusion: { name: 'Lanza de Fusión', cd: 1.2, mag: 3, dmg: 99, pellets: 1, spread: 0, shieldMult: 10, hpMult: 10 },
};
const RELOAD_SEC = 1.4;

// Lógica de munición y recarga para un jugador (vive en el servidor).
function initArms(p, list) {
  p.arms = { list, w: list[0], ammo: Object.fromEntries(list.map((w) => [w, WEAPONS[w].mag])), reloadT: 0 };
}

function armsTick(p, dt) {
  const a = p.arms;
  if (a.reloadT > 0) {
    a.reloadT -= dt;
    if (a.reloadT <= 0) a.ammo[a.w] = WEAPONS[a.w].mag;
  }
}

function armsMessage(p, msg) {
  const a = p.arms;
  if (msg.type === 'weapon' && a.list.includes(msg.w) && a.w !== msg.w) {
    a.w = msg.w;
    a.reloadT = 0;
    return true;
  }
  if (msg.type === 'reload' && a.reloadT <= 0 && a.ammo[a.w] < WEAPONS[a.w].mag) {
    a.reloadT = RELOAD_SEC;
    return true;
  }
  return false;
}

function canFire(p) {
  const a = p.arms;
  if (a.reloadT > 0) return false;
  if (a.ammo[a.w] <= 0) {
    a.reloadT = RELOAD_SEC; // recarga automática si se vacía
    return false;
  }
  a.ammo[a.w]--;
  return true;
}

function spreadRays(room, d, weapon) {
  const W = WEAPONS[weapon];
  const rays = [];
  for (let i = 0; i < W.pellets; i++) {
    if (!W.spread) rays.push(d);
    else rays.push(norm([d[0] + (room.rand() - 0.5) * 2 * W.spread, d[1] + (room.rand() - 0.5) * 2 * W.spread, d[2] + (room.rand() - 0.5) * 2 * W.spread]));
  }
  return rays;
}

function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function armsExtras(p) {
  const a = p.arms;
  return { w: a.w, am: a.ammo[a.w], mg: WEAPONS[a.w].mag, rl: a.reloadT > 0 ? 1 : 0 };
}

module.exports = { WEAPONS, RELOAD_SEC, initArms, armsTick, armsMessage, canFire, spreadRays, armsExtras };
