@echo off
chcp 65001 >nul
title Claude Gateway - Cloudflare Online
cls
echo ===================================================
echo   CLAUDE GATEWAY - ЗАПУСК ОНЛАЙН (CLOUDFLARE)
echo ===================================================
echo.
echo 1. Проверка локального сервера...
netstat -ano | findstr :3000 >nul
if %errorlevel% neq 0 (
    echo [OK] Запуск сервера на порту 3000...
    start /B node server.js
    timeout /t 2 >nul
) else (
    echo [OK] Локальный сервер уже работает на порту 3000.
)
echo.
echo 2. Запуск надёжного туннеля Cloudflare...
echo    (Ваша ссылка появится ниже. Она не сбрасывается и работает без ограничений)
echo.
cloudflared.exe tunnel --url http://localhost:3000
pause
