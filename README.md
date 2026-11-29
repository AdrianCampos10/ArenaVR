# Arena VR: juegos co-ubicados para Meta Quest

Sistema completo para montar una **arena de realidad mixta** de unos **2.5 × 5 m** donde de 1 a 4 personas comparten el mismo espacio físico y juegan juntas con **blasters impresos en 3D** montados en los controles del Quest.

- **8 juegos originales**, de niños a adultos (incluye un juego de terror **+18**), que corren en el navegador del Quest (WebXR). No hace falta tienda, Unity ni licencias.
- **Servidor de control** que lleva el tiempo, lanza los juegos, resuelve los disparos y corta la sesión al terminar el tiempo pagado.
- **Panel del operador**: fila de clientes, paquetes, cobro, reportes y ranking.
- **Pantalla de TV** para el público, con el juego en vivo, el marcador y el ranking del día.
- **Piezas 3D** paramétricas: blaster para el control y marcadores de calibración.

## Los juegos

| Juego | Edad (contenido) | Modo | Cómo se juega |
|---|---|---|---|
| **Burbujas Mágicas** | 4+ | Cooperativo | Burbujas de colores suben flotando; cada una que revientas toca una nota y entre todos arman una canción. La burbuja dorada activa el *arcoíris* (puntos dobles). Puntería asistida y estrellas en vez de "perder". |
| **Guerra de Pintura** | 6+ | 2 equipos (o tú contra Gotín) | Las paredes se llenan de azulejos y hay que pintarlos de tu color. Los globos pintan áreas grandes. **Gotín**, un duende gris, va limpiando la pintura: si le das, explota en tu color. |
| **Feria de Tiro** | 8+ | Individual | Galería de tiro espacial: aliens que suben en rieles por las paredes. Si le das a un astronauta, pierdes puntos. Los aciertos seguidos dan combo (x2, x3, x4) y el platillo dorado vale 50. |
| **Invasión Robótica** | 10+ | Cooperativo | Drones salen de portales en las paredes y van por el **Núcleo de energía** que flota en el centro. Hay oleadas y jefe cada 5. Los artilleros disparan orbes que puedes derribar o esquivar. |
| **Operación Bastión** | 12+ | Cooperativo táctico | Defienden un búnker virtual; los enemigos se asoman por las ventanas y disparan balas que puedes esquivar. Hay tres armas con cargador (rifle, escopeta y precisión): recargas **golpeando el blaster con la otra mano**. Granadas con el gatillo izquierdo, dron de apoyo con racha de 5, bombas que hay que desactivar acercando la mano y aliados a los que no hay que disparar. |
| **Escudo Nova** | 13+ | PvP por equipos (2 vs 2, con bots si faltan) | Arena sci‑fi con escudo que se recarga más vida. El plasma rompe escudos y la carabina daña la vida; la Lanza de Fusión aparece en el centro. Modos: **Eliminación**, **Rey de la Colina** y **Captura la Bandera** (las bases están en los extremos de la arena: hay que caminar). |
| **Duelo de Luz** | 13+ | Todos contra todos / 2 vs 2 | Laser tag en el mismo espacio: blaster en la derecha y escudo de energía en la izquierda (grip). La cabeza vale 2 puntos. Hay potenciadores (ráfaga, triple, escudo) que tomas caminando hacia ellos. Si juega una sola persona, compite contra bots holográficos. |

| **Infestación** | **18+** | Cooperativo, terror | Monstruos (caminantes, corredores en cuatro patas, escupidores de ácido y un bruto cada 4 noches) entran por brechas en las paredes. Todo está oscuro y tu arma lleva linterna. Pistola, escopeta de bombeo y rifle de asalto realistas, con fogonazo y casquillos. Hay sangre que mancha piso y paredes, y desmembramiento: tiros a la cabeza y brazos o piernas que se arrancan. Solo en sesiones +18. |

Todos tienen intro con instrucciones y cuenta regresiva, música y efectos sintetizados, vibración en el control, resultados con ranking y puntería, y guardan el puntaje en el ranking del día.

### Apariencia: robots, humanos o mixto (Bastión y Nova)
El operador la elige en cada sesión:
- **Robots:** todos (jugadores, enemigos y aliados) son robots. Ideal para familias y cumpleaños.
- **Humanos:** soldados de un "simulacro de entrenamiento" con chalecos de sensores. Al recibir un impacto se *desactivan* (sin sangre ni violencia gráfica).
- **Mixto:** mezcla humanos y robots en los dos bandos. La armadura es neutra y solo el **brazalete** (y la luz del visor en Bastión: verde = aliado, rojo = enemigo) dice de qué lado está cada quien. El fuego amigo está activo y quita puntos: hay que fijarse antes de disparar.

Estos dos juegos dibujan un mundo virtual completo aunque el visor esté en realidad mixta (si no, las paredes virtuales taparían a las personas reales). A tus compañeros los ves como avatares en su posición real, y si alguien se acerca a menos de 55 cm el control vibra y aparece un aviso.

**Controles:** gatillo = disparar · A = cambiar arma · golpe con la otra mano o grip = recargar · gatillo izquierdo = granada · B = dron de apoyo. En escritorio: 1/2/3 o E, R, G y Q.

> ⚠️ **Edad mínima del hardware:** la edad de la tabla se refiere al contenido del juego. Meta indica que sus visores Quest son para **10 años o más** (de 10 a 12, con cuenta administrada por los padres). Revisa la política vigente de Meta y las leyes locales antes de dejar que menores usen los visores en tu negocio.

### Modo +18 (sangre, terror, armas realistas)
Tiene **tres candados**:
1. **Ajustes → "Habilitar contenido +18"** (apagado de fábrica).
2. En cada sesión se marca **"Grupo adulto"** y además **"Verifiqué identificación: todos son mayores de 18"**. Sin las dos marcas, el servidor rechaza Infestación y no activa la sangre.
3. **Ajustes → "Ocultar en la TV las partidas +18"** (encendido de fábrica): mientras dure una sesión +18, la pantalla del público muestra solo el ranking y el aviso "Partida +18 en curso".

Con el modo +18 activo, **Operación Bastión** y **Escudo Nova** también muestran sangre (los humanos sangran y los robots sueltan aceite y chispas). El visor avisa en la intro de cada juego. Los paquetes rojos del panel ("Terror +18") solo aparecen si el ajuste está encendido.

Para monstruos con aspecto realista puedes agregar modelos `.glb` con licencia en `public/models/monstruos/` (ver el `LEEME.md` de esa carpeta). Si no hay modelos, se usan los procedurales, que sí permiten el desmembramiento.

> Recomendación para el negocio: el terror en VR puede provocar sustos fuertes. Explícalo antes de empezar, no lo ofrezcas a personas con epilepsia, problemas cardiacos o embarazo, y supervisa siempre la arena.

## Meta Quest 2, Quest 3 y 3S
- **Detección automática:** el juego detecta el visor y en el **Quest 2** usa calidad baja (80 % de resolución interna, menos luces dinámicas y menos objetos a la vez) para mantener la fluidez. En **Opciones del visor → Calidad** se puede forzar.
- **Passthrough:** el Quest 2 muestra la habitación en **blanco y negro**; el 3 y el 3S, a color. Bastión, Nova e Infestación usan mundo virtual completo en todos.
- **Controles:** los botones son iguales (gatillo, grip, A/B, X/Y). Cambia la forma: el control del Quest 2 tiene un **aro de rastreo** sobre la mano y el del 3/3S no. Por eso el blaster impreso tiene un preset para cada uno (ver abajo).
- **Mezclar visores:** se pueden usar Quest 2 y 3S en la misma sesión. Calibra cada visor con los mismos marcadores del piso.

## Sesiones de 1 hora
- Los paquetes **"Hora familiar"**, **"Hora táctica"** y **"Hora +18"** reparten 60 minutos entre varios juegos, con un minuto de lobby entre cada uno.
- La dificultad sube por oleadas pero **tiene tope**: el número de enemigos a la vez está limitado (máximo 8–9), para que el Quest 2 no se sature aunque una partida dure toda la hora. Está probado con una simulación de 60 minutos de cada juego (`node tools/long-session-test.js`).
- Batería: el Quest 2 dura unas 2 h y el 3S unas 2.5 h. Para jornadas largas carga los visores entre sesiones o usa una correa con batería.
- Comodidad: entre juegos está el lobby. En sesiones de 1 hora conviene poner 2 minutos de lobby (Ajustes) para descansar la vista.

## Arquitectura

```
 [Quest 1..4: navegador → https://IP:8443/play]  ─┐
 [TV / proyector → http://IP:8080/tv]             ├─ WebSocket ─ [PC del local: npm start]
 [Panel del operador → http://IP:8080]           ─┘                │
                                                     salas de juego (30 Hz), sesiones, cobro, ranking
```

- El servidor es la fuente de verdad. Simula los objetivos, valida los disparos (rayo contra esfera, con tasa de disparo limitada) y manda el estado a 15 Hz.
- Cada visor manda su pose (cabeza, blaster, mano izquierda) en **coordenadas de la arena**, gracias a la calibración con los marcadores del piso. Por eso todos ven los objetos en el mismo lugar físico.
- Por defecto corre en **realidad mixta** (passthrough): ves la sala y a las personas reales. También hay modo VR completo, con un escenario distinto para cada juego.

## Puesta en marcha

Necesitas una PC o laptop con Node.js 18 o superior y un router Wi‑Fi (de preferencia Wi‑Fi 6 y dedicado a la arena).

### Prueba en tu PC (Windows)
1. Instala **Node.js LTS** desde https://nodejs.org (y Git si quieres clonar).
2. Descarga el proyecto: en GitHub, **Code → Download ZIP** y descomprímelo, o ejecuta `git clone https://github.com/AdrianCampos10/ArenaVR.git`.
3. Haz doble clic en **`iniciar-windows.bat`**. La primera vez instala lo necesario y luego abre el panel en `http://localhost:8080` (el PIN está en el .bat, por defecto `1234`).
4. Si Windows pregunta por el Firewall, permite el acceso en **redes privadas**. Si no, los Quest no podrán conectarse.
5. Para probar sin visores, abre en el navegador de la PC `http://localhost:8080/play/?desktop=1&id=PC1` (y otra pestaña con `id=PC2`). Juegas con mouse y teclado: clic = disparar, WASD = moverse, E/1/2/3 = armas, R = recargar, G = granada. Crea la sesión en el panel con esos "visores".
6. En los Quest (misma red Wi‑Fi): abre `https://IP-DE-TU-PC:8443/play`. La IP aparece en la ventana del servidor.

En Mac o Linux usa `./iniciar-mac-linux.sh`.

### Manual
```bash
npm install
ADMIN_PIN=1234 npm start
```

La consola muestra las direcciones:

- **Panel:** `http://IP:8080`
- **Quest:** `https://IP:8443/play`
- **TV:** `http://IP:8080/tv?auto=1`

### En cada Quest
1. Abre el **navegador del Quest** y entra a `https://IP-DE-LA-PC:8443/play`.
2. El certificado es autofirmado: toca **Avanzado → Continuar**. WebXR exige HTTPS.
3. En **Opciones del visor**, ponle un ID fijo (por ejemplo `QUEST-01`) y guarda. Aparecerá en el panel.
4. Toca **Entrar a la arena** y acepta el permiso de realidad mixta.
5. Para un negocio, usa **ArborXR o ManageXR** (modo kiosco) para que el cliente no pueda salir del navegador.

### Calibración (una vez por visor)
1. Imprime `hardware/marcador-1.stl` y `marcador-2.stl`.
2. Pega el **1 en el centro exacto** de la arena y el **2 a 1 metro**, sobre el eje largo (los 5 m), con la flecha hacia el 2.
3. En el lobby, toca el hoyito del marcador 1 con la **punta del blaster** y presiona **B**. Luego haz lo mismo en el marcador 2.
4. El lobby muestra "Arena calibrada ✓" y los anillos de los marcadores deben coincidir con los reales. Repite si el Quest reinicia su límite (guardian).
5. Si el disparo sale un poco arriba o abajo de donde apunta tu blaster, ajusta el ángulo con el stick (arriba/abajo) en el lobby.

### Operación diaria
1. **Nueva sesión:** cliente, visores (uno por jugador) y el nombre de cada jugador, que se ve en el juego y en el ranking.
2. Elige un **paquete** (Peques, Familia, Adultos, Todo) o arma tu propia lista de juegos. El precio se calcula solo (minutos × precio × jugadores).
3. **Iniciar:** los visores pasan solos de juego en juego con un minuto de lobby entre cada uno. Desde el panel puedes **pausar**, dar **+5 min** (se cobra la diferencia) o **terminar**.
4. Al acabar el tiempo, el visor muestra los resultados y pide entregar el equipo.

## Blasters impresos en 3D (`hardware/`)

| Archivo | Qué es |
|---|---|
| `blaster.scad` | Diseño paramétrico (OpenSCAD). `control`: `quest2` o `quest3` (también sirve para el 3S). Estilos: `laser`, `burbujas`, `pintura`. |
| `blaster-quest2-*.stl`, `blaster-quest3-*.stl` | Listos para imprimir, con medidas aproximadas de cada control. |
| `anillo-prueba-quest2/3.stl` | Solo la abrazadera, unos 10 min de impresión: para comprobar el ajuste antes de imprimir el blaster completo. |
| `marcadores.scad`, `marcador-1/2.stl` | Marcadores de piso para la calibración. |

**Importante:** los controles se rastrean con LEDs infrarrojos: en el Quest 3/3S están en la **cabeza** del control y en el Quest 2, en el **aro** que pasa sobre la mano. Nada impreso debe tapar esas zonas. El blaster se sujeta **solo al mango**, con una abrazadera en C y una cinta de velcro de 20 mm. El cañón sale por delante de los dedos, así la cabeza queda libre y el gatillo y el grip siguen funcionando normal.

1. Elige `control = "quest2"` o `"quest3"`. Mide el mango de tu control con un vernier y pon los valores en `mango_ancho_medido` y `mango_fondo_medido` (las medidas de fábrica son aproximadas).
2. Imprime el anillo de prueba y ajusta `holgura` hasta que entre firme sin forzar.
3. Exporta el STL: `openscad -o mi-blaster.stl -D 'control="quest2"' -D 'estilo="laser"' hardware/blaster.scad`.
4. Configuración sugerida: PETG o PLA, capa de 0.2 mm, 3 paredes, 20–25 % de relleno. Imprime **de lado**, con soportes.
5. Lija las aristas. Usa siempre la correa de muñeca del control.

## Seguridad en un espacio compartido
- Máximo 4 jugadores en 2.5 × 5 m (el panel no deja meter más).
- Al acercarse al borde aparecen paredes virtuales, y si alguien sale de la arena ve un aviso.
- Si otra persona está a menos de 55 cm, el control vibra; en VR completo también aparece un aviso.
- Los bots son hologramas: nunca se paran cerca de una persona real y, si los acorralas, se teletransportan.
- En Duelo de Luz las instrucciones piden caminar, no correr. Quita muebles, usa piso antideslizante y supervisa siempre a los niños.

## Pruebas

```bash
npm test                         # simula los 8 juegos con bots, apariencias/modos, flujo del servidor y candados +18
node tools/long-session-test.js  # cada juego 60 minutos simulados (topes de enemigos y memoria)
node tools/xr-test.js            # WebXR real con emulador de Quest 3 (IWER): calibración, disparo, red
node tools/visual-test.js robots 2   # partida en navegador con capturas (intro, juego, TV, resultados)
npm run sim -- 4                 # 4 visores simulados para probar el panel
```

## Ideas para monetizar
- Precio por minuto y jugador, con paquetes por edad. El panel ya calcula y registra el cobro.
- Fiestas de cumpleaños: los nombres de los niños salen en el juego y en la TV.
- Ranking del día en la TV: atrae a quienes esperan y genera revancha. Puedes premiar al mejor del día o del mes.
- Torneos de Duelo de Luz por equipos.

## Limitaciones actuales
- Probado en Chromium con el emulador oficial de Meta (IWER), **no en un Quest físico** (ni Quest 2 ni 3S). La primera prueba real debe revisar el rendimiento (FPS), el ajuste del blaster y la precisión de la calibración.
- El certificado HTTPS es autofirmado. Para quitar el aviso del navegador puedes usar un dominio propio con un certificado real.
- Los datos se guardan en un archivo JSON (`data/`), suficiente para un local con una arena.

## Variables de entorno

| Variable | Uso |
|---|---|
| `PORT` / `HTTPS_PORT` | Puertos (8080 / 8443) |
| `ADMIN_PIN` | PIN del panel y de la API (recomendado) |
| `HEADSET_KEY` | Clave para los visores (se agrega como `?key=` a la URL del juego) |
| `DATA_FILE` | Ruta de la base de datos (por defecto `data/db.json`) |
| `NO_HTTPS` | Desactiva HTTPS (solo para pruebas) |

El cliente Unity original (`unity/ArenaClient.cs`) sigue funcionando para juegos nativos que se quieran agregar al catálogo.
