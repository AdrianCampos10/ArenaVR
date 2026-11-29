// =====================================================================
//  ARENA VR · Marcadores de calibración para el piso
//  Imprime 2: el "1" va en el CENTRO de la arena y el "2" a 1 metro,
//  sobre el eje largo (5 m) de la arena. Pégalos con cinta doble cara.
//  En el visor: toca el hoyito del 1 con la punta del blaster y presiona B,
//  luego el hoyito del 2 y presiona B. ¡Listo, todos comparten el espacio!
// =====================================================================
numero = 1;        // 1 o 2
diametro = 110;
alto = 4;
$fn = 96;

module marcador() {
  difference() {
    cylinder(d = diametro, h = alto);
    // número y flecha grabados (rellénalos con pintura o plumón)
    translate([0, -diametro * 0.24, alto - 1.5]) linear_extrude(2)
      text(str(numero), size = 26, halign = "center", valign = "center", font = "Liberation Sans:style=Bold");
    translate([0, diametro * 0.27, alto - 1.5]) linear_extrude(2)
      polygon([[-13, -9], [13, -9], [0, 13]]);
    // hoyito cónico donde se apoya la punta del blaster
    translate([0, 0, alto - 3.5]) cylinder(d1 = 2, d2 = 14, h = 3.6);
    // anillo marcado
    translate([0, 0, alto - 0.6]) difference() { cylinder(d = diametro - 8, h = 1); cylinder(d = diametro - 12, h = 1); }
  }
}
marcador();
