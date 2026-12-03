@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0start_exonova.ps1"
if errorlevel 1 (
    echo.
    echo ExoNova could not start. Review the error above, then press any key to close.
    pause >nul
)
endlocal
