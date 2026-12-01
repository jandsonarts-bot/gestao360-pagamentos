@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Gestao 360 - entrar no Firebase e publicar ===
echo Vai abrir o navegador: entre com a conta Google do projeto e volte para esta janela.
call npx --yes firebase-tools login --reauth
call publicar.bat
