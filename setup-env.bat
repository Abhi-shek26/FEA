@echo off
REM Quick .env Setup Script for Windows

echo.
echo ========================================
echo Setting up .env files...
echo ========================================
echo.

REM Backend .env
echo Creating backend\.env...
(
echo NODE_ENV=development
echo PORT=5000
echo MONGODB_URI=mongodb://localhost:27017/courier-settlement
echo REDIS_HOST=localhost
echo REDIS_PORT=6379
echo WEBHOOK_URL=https://webhook.site/unique-id
echo RECONCILIATION_CRON=0 2 * * *
echo CORS_ORIGIN=http://localhost:3000
) > backend\.env

echo [OK] backend\.env created
echo.

REM Frontend .env
echo Creating frontend\.env...
(
echo VITE_API_URL=http://localhost:5000/api
) > frontend\.env

echo [OK] frontend\.env created
echo.

echo ========================================
echo IMPORTANT: Update the WEBHOOK_URL
echo ========================================
echo.
echo 1. Visit: https://webhook.site/
echo 2. Copy your unique URL
echo 3. Edit backend\.env and replace:
echo    WEBHOOK_URL=https://webhook.site/unique-id
echo    with your actual URL
echo.
echo [OK] Setup complete!
echo.
