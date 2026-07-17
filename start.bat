@echo off
title TicketManager Launcher

echo ===================================================
echo   TicketManager - Docker Launcher
echo ===================================================
echo.

echo [1/4] Building latest Docker image...
docker build -t ticket-manager .
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ERROR: Docker build failed. Please ensure Docker Desktop is running!
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [2/4] Stopping and removing any older containers...
docker stop ticket-manager-app >nul 2>&1
docker rm ticket-manager-app >nul 2>&1

echo.
echo [3/4] Starting new container on port 8090...
docker run -d -p 8090:80 --name ticket-manager-app ticket-manager
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ERROR: Docker run failed. Check if port 8090 is in use.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [4/4] Launching web browser...
start http://localhost:8090/index.html

echo.
echo ===================================================
echo   Success! TicketManager is running at:
echo   http://localhost:8090/index.html
echo ===================================================
echo.
echo Press any key to close this terminal...
pause >nul
