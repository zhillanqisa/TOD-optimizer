@echo off
REM Double-click this file to start the TOD Optimizer app.
cd /d "%~dp0"
echo ============================================
echo   TOD Optimizer is starting...
echo   Open this in your browser:
echo       http://127.0.0.1:8000
echo   Close this window (or press Ctrl+C) to stop.
echo ============================================
"venv\Scripts\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8000
echo.
echo Server stopped.
pause
