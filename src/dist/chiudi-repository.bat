@echo off
setlocal
set "TROVATA=0"
for /L %%p in (8090,1,8099) do (
  curl -s -m 1 http://127.0.0.1:%%p/api/ping 2>nul | findstr /b /c:"repository" >nul
  if not errorlevel 1 (
    curl -s -m 5 -X POST -H "X-Repository-Action: shutdown" http://127.0.0.1:%%p/api/shutdown >nul
    echo Repository sulla porta %%p chiuso.
    set "TROVATA=1"
  )
)
if "%TROVATA%"=="0" echo Repository non risulta in esecuzione.
timeout /t 3 >nul
