@echo off
setlocal
title Repository
cd /d "%~dp0"
where javaw >nul 2>&1
if errorlevel 1 (
  echo Java 17 o superiore non trovato.
  echo Installa un JRE/JDK ^(per esempio da https://adoptium.net^) e riavvia questo file.
  pause
  exit /b 1
)
echo Repository in avvio: questa finestra si chiude da sola quando e' pronto.
start "" javaw -jar repository.jar
where curl >nul 2>&1
if errorlevel 1 (
  timeout /t 10 >nul
  exit /b 0
)
for /L %%i in (1,1,60) do (
  for /L %%p in (8090,1,8099) do (
    curl -s -m 1 http://127.0.0.1:%%p/api/ping 2>nul | findstr /b /c:"repository" >nul && exit /b 0
  )
  timeout /t 1 >nul
)
echo.
echo Repository non risponde dopo 60 secondi.
echo Controlla il log: %USERPROFILE%\.repository\repository.log
pause
exit /b 1
