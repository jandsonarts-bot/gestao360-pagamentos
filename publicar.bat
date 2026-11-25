@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Gestao 360 Pagamentos - publicar ===
call npx --yes firebase-tools use gestao360-pagamentos
call npx --yes firebase-tools deploy --only hosting
echo.
echo === Enviando para o GitHub ===
git add -A
git -c user.name="Jandson" -c user.email="jandsonarts@gmail.com" commit -m "Agenda: calendario escolar 2027 do Colegio Vita, eventos por categoria e datas a definir" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01XugjkSVkUALaDVWEy6qZPq"
git push origin HEAD
echo.
echo Pronto! Abra https://gestao360-pagamentos.web.app
pause
