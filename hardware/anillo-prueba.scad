// Anillo de prueba (≈10 min de impresión): verifica que las medidas del
// mango sean correctas antes de imprimir el blaster completo.
include <blaster.scad>
// Sobrescribe para imprimir solo la abrazadera, más baja.
module blaster() { intersection() { abrazadera(); cylinder(d = 200, h = 8); } }
