@echo off
setlocal enabledelayedexpansion

echo.
echo ========================================
echo Courier Settlement System - Setup Script
echo ========================================
echo.

REM Check Docker
where docker >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: Docker is not installed
    exit /b 1
)
echo [OK] Docker found

REM Check Docker Compose
where docker-compose >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: Docker Compose is not installed
    exit /b 1
)
echo [OK] Docker Compose found

REM Create .env if doesn't exist
if not exist "backend\.env" (
    echo Creating .env file for backend...
    copy backend\.env.example backend\.env
)

REM Start services
echo.
echo Starting services...
docker-compose up -d

REM Wait for services
echo Waiting for services to be healthy...
timeout /t 10

REM Seed database
echo.
echo Seeding database with test data...
docker exec courier-backend npm run seed

echo.
echo ========================================
echo Setup complete!
echo ========================================
echo.
echo Access the application:
echo   Frontend:  http://localhost:3000
echo   Backend:   http://localhost:5000
echo.
echo Next steps:
echo   1. Visit http://localhost:3000
echo   2. Go to "Upload Settlements" and upload sample data
echo   3. Go to "Jobs" and click "Run Reconciliation Job"
echo   4. Check "Settlements" to see detected discrepancies
echo   5. Check "Notifications" for delivery logs
echo.
echo To stop services: docker-compose down
echo.
