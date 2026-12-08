@echo off
chcp 65001 >nul
title Teste de coleta - Rastreio (nada e instalado)
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0testar-coleta.ps1" > "%~dp0resultado-teste.txt" 2>&1
type "%~dp0resultado-teste.txt"
echo.
echo Resultado salvo em resultado-teste.txt
pause
