@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================================
echo   Saqr Lab - public link (Cloudflare quick tunnel)
echo   Keep this window open. Closing it stops the public link.
echo ============================================================
echo.

echo [1/3] starting PostgreSQL container (saqrlab-db) ...
docker start saqrlab-db >nul 2>&1

set /a tries=0
:waitdb
docker exec saqrlab-db pg_isready -U postgres >nul 2>&1
if not errorlevel 1 goto dbready
set /a tries+=1
if %tries% geq 60 goto dbfail
timeout /t 1 >nul
goto waitdb
:dbfail
echo ERROR: database did not start. Is Docker Desktop running?
pause
exit /b 1
:dbready
echo       database is ready.

echo [2/3] starting server on port 3000 ...
start "Saqr Lab Server" /min cmd /c "node server/index.js"

set /a tries=0
:waitapp
curl -s -o nul http://127.0.0.1:3000/api/health
if not errorlevel 1 goto appready
set /a tries+=1
if %tries% geq 30 goto appfail
timeout /t 1 >nul
goto waitapp
:appfail
echo ERROR: server did not start. Check the "Saqr Lab Server" window.
pause
exit /b 1
:appready
echo       server is ready.

echo [3/3] opening public tunnel ...
echo.
echo The public URL appears below (https://xxxx.trycloudflare.com)
echo.
"%LOCALAPPDATA%\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:3000 --no-autoupdate

pause
