// =====================================================================
//  ARENA VR · Blaster para controles Meta Quest 2 y Quest 3 / 3S
//  Diseño paramétrico para impresión 3D (PLA o PETG).
//
//  IMPORTANTE: el control se rastrea con LEDs infrarrojos en la cabeza
//  (la parte de arriba, donde están los botones). Este blaster se sujeta
//  SOLO al mango y deja la cabeza libre para no perder el rastreo.
//
//  1) Mide el mango de tu control con un vernier (ver parámetros abajo).
//  2) Imprime primero "anillo-prueba.scad" (10 min) y ajusta hasta que
//     entre firme pero sin forzar.
//  3) Imprime este archivo. Sujeta con una cinta de velcro de 20 mm.
// =====================================================================

/* [Control] */
// "quest3" = Quest 3 / 3S (Touch Plus, sin aro) · "quest2" = Quest 2 (Touch con aro de rastreo)
control = "quest3";
/* [Medidas del mango del control (mm)] — 0 = usar las del preset; MIDE tu control y ajusta */
mango_ancho_medido = 0;
mango_fondo_medido = 0;
mango_ancho = mango_ancho_medido > 0 ? mango_ancho_medido : (control == "quest2" ? 36 : 34);
mango_fondo = mango_fondo_medido > 0 ? mango_fondo_medido : (control == "quest2" ? 42 : 40);
// En el Quest 2 el aro de rastreo pasa por arriba de la mano: el cañón va más abajo para no taparlo.
altura_canon = control == "quest2" ? 36 : 44;
holgura = 0.6;         // juego extra para que entre
/* [Estilo] */
estilo = "laser";      // "laser" (adultos), "burbujas" (niños), "pintura"
/* [Geometría del blaster] */
angulo_canon = 58;     // ángulo entre el mango y el cañón (mango inclinado hacia adelante)
largo_canon = 125;
diam_canon = 28;
pared = 2.6;
alto_abrazadera = 20;
/* [Calidad] */
$fn = 64;

ew = mango_ancho + 2 * holgura;
ed = mango_fondo + 2 * holgura;

// ---------- Abrazadera en C alrededor del mango ----------
module elipse(w, d, h) { scale([w / d, 1, 1]) cylinder(d = d, h = h); }

module abrazadera() {
  difference() {
    elipse(ew + 2 * pared, ed + 2 * pared, alto_abrazadera);
    translate([0, 0, -1]) elipse(ew, ed, alto_abrazadera + 2);
    // abertura trasera para que la C abrace el mango (flexiona al entrar)
    translate([-ew * 0.32, -ed, -1]) cube([ew * 0.64, ed * 0.55, alto_abrazadera + 2]);
    // ranuras para la cinta de velcro
    // (más bajas que la abrazadera para no partirla)
    for (s = [-1, 1]) translate([s * (ew / 2 + pared / 2) - 2, -6, alto_abrazadera / 2 - 6])
      cube([4, 12, 12]);
  }
}

// Sistema de coordenadas: eje del mango = Z (arriba), frente (lado del gatillo) = +Y.
// El cañón nace delante de los dedos y apunta hacia adelante (angulo_canon desde el eje del mango).
frente = ed / 2 + pared;
origen_canon = [0, frente + 30, altura_canon];
dir_canon = [0, sin(angulo_canon), cos(angulo_canon)];

// ---------- Guardamonte: une la abrazadera con el cañón, por delante de los dedos ----------
module cadena(puntos, d) {
  for (i = [0 : len(puntos) - 2]) hull() { translate(puntos[i]) sphere(d = d); translate(puntos[i + 1]) sphere(d = d); }
}
module guardamonte() {
  cadena([[0, frente - 2, 6], [0, frente + 30, 6], origen_canon], 14);
  // Refuerzo triangular bajo el cañón (evita que se quiebre por palanca)
  hull() {
    translate(origen_canon) sphere(d = 14);
    translate(origen_canon + dir_canon * 40) sphere(d = 10);
    translate([0, frente + 30, 22]) sphere(d = 12);
  }
}

// ---------- Cañón (en coordenadas locales: eje Z del cañón; "arriba" = -Y local) ----------
module canon_base() {
  difference() {
    union() {
      translate([0, 0, -10]) cylinder(d = diam_canon, h = largo_canon + 10);
      for (z = [20, 34, 48]) translate([0, 0, z]) cylinder(d = diam_canon + 4, h = 4);
      translate([0, 0, largo_canon - 8]) cylinder(d1 = diam_canon, d2 = diam_canon + 8, h = 8);
    }
    translate([0, 0, -10 + pared]) cylinder(d = diam_canon - 2 * pared, h = largo_canon + 20);
  }
}

module estilo_extra() {
  if (estilo == "burbujas") {
    // Tanque redondo arriba y boca ancha: amigable para niños
    translate([0, -(diam_canon / 2 + 12), 35]) difference() { sphere(d = 34); sphere(d = 34 - 2 * pared); }
    translate([0, -diam_canon / 2 + 2, 35]) rotate([90, 0, 0]) cylinder(d = 12, h = 6);
    translate([0, 0, largo_canon]) difference() { cylinder(d1 = diam_canon + 8, d2 = diam_canon + 24, h = 12); translate([0, 0, -1]) cylinder(d1 = diam_canon + 2, d2 = diam_canon + 18, h = 14); }
  } else if (estilo == "pintura") {
    // Lata de pintura arriba
    translate([0, -(diam_canon / 2 + 12), 15]) difference() { cylinder(d = 26, h = 44); translate([0, 0, pared]) cylinder(d = 26 - 2 * pared, h = 44); }
    translate([0, -diam_canon / 2 + 2, 35]) rotate([90, 0, 0]) cylinder(d = 10, h = 6);
  } else {
    // Láser: aletas laterales, mira superior y emisor
    for (s = [-1, 1]) hull() {
      translate([s * (diam_canon / 2 - 1), 0, 55]) sphere(d = 4);
      translate([s * (diam_canon / 2 + 9), 0, 75]) sphere(d = 4);
      translate([s * (diam_canon / 2 - 1), 0, 100]) sphere(d = 4);
    }
    translate([0, -(diam_canon / 2 + 3), 60]) cube([3, 8, 40], center = true);
    translate([0, 0, largo_canon]) difference() { cylinder(d = diam_canon - 4, h = 5); translate([0, 0, -1]) cylinder(d = diam_canon - 4 - 2 * pared, h = 7); }
  }
}

module canon() {
  translate(origen_canon) rotate([-angulo_canon, 0, 0]) { canon_base(); estilo_extra(); }
}

module blaster() {
  abrazadera();
  guardamonte();
  canon();
}

blaster();
