@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Gestao 360 - Rodizio de manutencao (build 2026-12-16-d) ===
git add public publicar-rodizio.bat
git commit -m "Equipe de apoio: rodizio de manutencao por dia da semana (banheiros, bebedouros, grades, aquecedor) (build 2026-12-16-d)" > pub_rodizio_log.txt 2>&1
git pull --rebase origin main >> pub_rodizio_log.txt 2>&1
git push origin main >> pub_rodizio_log.txt 2>&1
call publicar.bat >> pub_rodizio_log.txt 2>&1
type pub_rodizio_log.txt
echo.
echo FIM
pause
