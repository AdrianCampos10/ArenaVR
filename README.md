# Arena VR: servidor de control para Meta Quest

Sistema propio para operar una arena de realidad virtual/mixta co-ubicada (pensado para unos **2.5 × 5 m**, 2 a 4 jugadores), al estilo de VEX Play o SynthesisVR:

- **Panel del operador** (web, funciona en PC, tablet o celular): visores conectados y batería, fila de clientes, sesión en curso con cronómetro grande, pausar, +5 min y terminar.
- **Sesiones con tiempo limitado**: cada sesión es una *playlist* (juego → lobby → juego…). El servidor lleva el reloj, carga cada juego en los visores, avisa antes del final y **corta la sesión** al acabar el tiempo.
- **Cobro**: precio automático (minutos × precio/min × jugadores) o manual, método de pago y saldo pendiente al extender.
- **Seguridad de la arena**: limita los jugadores según los m² (2.5 × 5 / 3 m² = 4 jugadores) y solo deja una sesión activa a la vez.
- **Reportes**: ingresos del día, por cobrar y minutos jugados por juego (`GET /api/reports?from=2026-11-01&to=2026-11-30`).
- **Cliente Unity** (`unity/`) para que tus juegos en el Quest obedezcan al servidor.

```
 [Panel web / tablet]  ──HTTP + WS──┐
                                    ├── [PC / laptop / mini-PC: node server]  (misma WiFi)
 [Quest 1..4 con app Unity] ──WS────┘
```

## Arrancar

Requisitos: Node.js 18 o superior.

```bash
npm install
ADMIN_PIN=1234 HEADSET_KEY=mi-clave npm start
# Panel: http://IP-DE-LA-PC:8080
```

Para probar sin visores, en otra terminal ejecuta `npm run sim -- 4` (simula 4 Quest) y entra al panel.

Prueba automática: `npm test`.

| Variable | Uso |
|---|---|
| `PORT` | Puerto (por defecto 8080) |
| `ADMIN_PIN` | PIN del panel y la API (recomendado) |
| `HEADSET_KEY` | Clave que deben enviar los visores |
| `DATA_FILE` | Ruta de la base de datos JSON (por defecto `data/db.json`) |

## Lado del Quest (Unity)

1. Crea un proyecto en Unity 6 o 2022.3 con el **Meta XR SDK** e importa `unity/ArenaClient.cs` y `unity/ArenaHud.cs`.
2. Crea una escena `Lobby` (la primera en Build Settings) con un GameObject que tenga `ArenaClient` y pon la IP del servidor.
3. Crea cada juego como una escena. Su nombre debe coincidir con el campo **"Escena Unity"** del catálogo en el panel.
4. Para que todos compartan el mismo espacio físico, usa los Building Blocks de Meta **Colocation Discovery + Shared Spatial Anchors** (o *Space Sharing*) y una capa de red para el gameplay (Photon Fusion, Netcode for GameObjects o Normcore).
5. Instala el APK en todos los visores. Con ArborXR o ManageXR puedes ponerlos en **modo kiosco** para que el cliente no pueda salir de la app.

Protocolo (JSON por WebSocket `ws://IP:8080/ws/headset?id=QUEST-01&key=...`):

- **Del servidor al visor:** `idle`, `assign`, `launch {scene, seconds}`, `lobby {seconds}`, `time {remaining, segRemaining}`, `warn {message}`, `pause`, `resume`, `end`, `identify`.
- **Del visor al servidor:** `hello {name, battery}`, `status {battery, scene}`.

## Juegos: lo importante para monetizar

- **Juegos de la tienda de Meta** (Spatial Ops, Demeo, etc.): su licencia es de **uso personal**. Cobrar por jugarlos requiere una licencia comercial (por ejemplo, a través de SynthesisVR/SpringboardVR o un acuerdo directo con el estudio). Además, este servidor no puede controlarlos por dentro: solo puede cronometrar.
- **Juegos propios** (Unity + `ArenaClient`): control total del tiempo y sin pagar licencias. Es el camino recomendado para un negocio propio.
- **Juegos de terceros con licencia LBE**: algunos estudios venden licencias para arenas. Pregunta si su build acepta un comando externo de inicio/fin, o envuélvelo con este sistema.

## Siguientes pasos sugeridos

- Reservas en línea y pagos (Stripe o Mercado Pago) con un enlace o QR.
- Pantalla para el público (TV con cronómetro y fila de espera).
- Juego base de laser tag en realidad mixta con colocalización, como primer título propio.
- Varias arenas y usuarios operadores con permisos.
