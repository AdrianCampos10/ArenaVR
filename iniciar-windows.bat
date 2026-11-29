@echo off
title Arena VR - Servidor
cd /d "%~dp0"
echo ==========================================
echo   ARENA VR - Servidor de la arena
echo ==========================================
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Falta Node.js. Instala la version LTS desde https://nodejs.org
  echo y vuelve a ejecutar este archivo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando dependencias por primera vez...
  call npm install --omit=dev
)
rem PIN del panel (cambialo). Dejalo vacio solo para pruebas.
set ADMIN_PIN=1234
echo.
echo Si Windows pregunta por el Firewall, permite el acceso en "Redes privadas".
echo Abriendo el panel en el navegador...
start "" http://localhost:8080
node server\index.js
pause
