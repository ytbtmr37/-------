@echo off
title Text Transcriber Web Server
echo Starting Text Transcriber web server...
echo.

REM Navigate to the project directory
cd /d D:\تحويل-الصوت-إلى-نص

REM Check if node_modules exist and install if not (for initial setup or clean installs)
if not exist node_modules (
    echo "node_modules" not found. Running "npm install"...
    npm install
    if %errorlevel% neq 0 (
        echo Failed to run "npm install". Please check your internet connection and permissions.
        pause
        exit /b 1
    )
)

REM Check if the 'dist' folder exists (and if it's up-to-date, though this is a simple check)
if not exist dist (
    echo "dist" folder not found or not up-to-date. Running "npm run build"...
    npm run build
    if %errorlevel% neq 0 (
        echo Failed to build the project. Check for compilation errors.
        pause
        exit /b 1
    )
)

REM Check if 'serve' is installed globally
where serve >nul 2>nul
if %errorlevel% neq 0 (
    echo "'serve' package is not installed globally. Installing now (requires internet and permissions)..."
    npm install -g serve
    if %errorlevel% neq 0 (
        echo Failed to install "serve". Please check your internet connection and permissions.
        pause
        exit /b 1
    )
)

echo Server will run on http://localhost:3000/ (or another available port).
echo Keep this window open to keep the server running.
echo.
serve -s dist

REM The 'pause' command below will only be reached if the serve command fails or exits.
pause