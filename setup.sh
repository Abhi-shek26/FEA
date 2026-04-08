#!/bin/bash

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}Courier Settlement System - Setup Script${NC}\n"

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Docker is not installed${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Docker found${NC}"

if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}❌ Docker Compose is not installed${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Docker Compose found${NC}"

# Check .env file
if [ ! -f backend/.env ]; then
    echo -e "${YELLOW}⚠ Creating .env file for backend...${NC}"
    cp backend/.env.example backend/.env
fi

# Start services
echo -e "\n${YELLOW}Starting services...${NC}"
docker-compose up -d

# Wait for services to be ready
echo -e "${YELLOW}Waiting for services to be healthy...${NC}"
sleep 10

# Seed database
echo -e "\n${YELLOW}Seeding database with test data...${NC}"
docker exec courier-backend npm run seed

echo -e "\n${GREEN}✅ Setup complete!${NC}\n"
echo "Access the application:"
echo -e "  Frontend:  ${GREEN}http://localhost:3000${NC}"
echo -e "  Backend:   ${GREEN}http://localhost:5000${NC}"
echo ""
echo "Next steps:"
echo "  1. Visit http://localhost:3000"
echo "  2. Go to 'Upload Settlements' and upload sample data"
echo "  3. Go to 'Jobs' and click 'Run Reconciliation Job'"
echo "  4. Check 'Settlements' to see detected discrepancies"
echo "  5. Check 'Notifications' for delivery logs"
echo ""
echo "To stop services: docker-compose down"
