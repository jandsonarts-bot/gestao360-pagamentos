@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Gestao 360 Pagamentos - publicar ===
echo Trazendo a versao mais nova do GitHub...
git pull --ff-only origin main
call npx --yes firebase-tools use gestao360-pagamentos
call npx --yes firebase-tools deploy --only hosting,firestore:rules
echo.
echo Pronto! Abra https://gestao360-pagamentos.web.app e aperte Ctrl+F5
pause
