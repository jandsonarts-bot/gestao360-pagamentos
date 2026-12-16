@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Gestao 360 - Cadeiras: Imprimir, PDF e WhatsApp (build 2026-12-16-a) ===
git pull --rebase origin main > pub_cadeiras_b_log.txt 2>&1
git push origin main >> pub_cadeiras_b_log.txt 2>&1
call publicar.bat >> pub_cadeiras_b_log.txt 2>&1
type pub_cadeiras_b_log.txt
echo.
echo FIM
pause
