// Simula visores Quest para probar el panel sin hardware.
// Uso: node tools/simulate-headset.js 4            (4 visores)
//      SERVER=ws://192.168.1.10:8080 node tools/simulate-headset.js 2
const WebSocket = require('ws');

const count = Number(process.argv[2] || 2);
const SERVER = process.env.SERVER || 'ws://localhost:8080';
const KEY = process.env.HEADSET_KEY || '';

function start(n) {
  const id = `QUEST-${String(n).padStart(2, '0')}`;
  let battery = 100;
  const ws = new WebSocket(`${SERVER}/ws/headset?id=${id}${KEY ? `&key=${encodeURIComponent(KEY)}` : ''}`);
  ws.on('open', () => {
    ws.send(JSON.stringify({ type: 'hello', name: `Quest ${n}`, battery }));
    setInterval(() => {
      battery = Math.max(5, battery - 1);
      ws.readyState === 1 && ws.send(JSON.stringify({ type: 'status', battery }));
    }, 30000);
  });
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.type === 'time') return; // demasiado ruido
    console.log(`[${id}]`, m.type, m.gameName || m.message || m.reason || '');
  });
  ws.on('close', () => {
    console.log(`[${id}] desconectado, reintentando...`);
    setTimeout(() => start(n), 3000);
  });
  ws.on('error', () => {});
}

for (let i = 1; i <= count; i++) start(i);
