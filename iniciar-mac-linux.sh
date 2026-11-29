#!/usr/bin/env bash
# Arena VR - inicia el servidor en Mac o Linux
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js. Instala la versión LTS desde https://nodejs.org y vuelve a ejecutar."
  exit 1
fi
[ -d node_modules ] || npm install --omit=dev
export ADMIN_PIN="${ADMIN_PIN:-1234}"
( sleep 2; (command -v open >/dev/null && open http://localhost:8080) || (command -v xdg-open >/dev/null && xdg-open http://localhost:8080) ) >/dev/null 2>&1 &
node server/index.js
