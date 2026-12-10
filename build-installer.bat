@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "D:\nodejs\node-v24.24.0-win-x64\node.exe" set PATH=D:\nodejs\node-v24.24.0-win-x64;%PATH%
where npm >nul 2>nul || (echo Node.js not found. Install Node 24 LTS from nodejs.org & pause & exit /b 1)
call npm install || (pause & exit /b 1)
call npm run dist || (pause & exit /b 1)
echo.
echo Ready: dist\Retroxia-Setup.exe
explorer dist
pause
