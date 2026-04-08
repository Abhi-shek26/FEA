#!/bin/bash

# Quick .env Setup Script
# This script sets up both .env files with default values

set -e

echo "🔧 Setting up .env files..."

# Backend .env
echo ""
echo "📝 Creating backend/.env..."
cat > backend/.env << 'EOF'
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/courier-settlement
REDIS_HOST=localhost
REDIS_PORT=6379
WEBHOOK_URL=https://webhook.site/unique-id
RECONCILIATION_CRON=0 2 * * *
CORS_ORIGIN=http://localhost:3000
EOF

echo "✅ backend/.env created"

# Frontend .env
echo ""
echo "📝 Creating frontend/.env..."
cat > frontend/.env << 'EOF'
VITE_API_URL=http://localhost:5000/api
EOF

echo "✅ frontend/.env created"

echo ""
echo "⚠️  IMPORTANT: Update the WEBHOOK_URL"
echo ""
echo "1. Visit: https://webhook.site/"
echo "2. Copy your unique URL"
echo "3. Edit backend/.env and replace:"
echo "   WEBHOOK_URL=https://webhook.site/unique-id"
echo "   with your actual URL"
echo ""
echo "✅ Setup complete!"
