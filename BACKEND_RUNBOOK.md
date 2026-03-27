# Backend Runbook (Docker Services + Native Orchestrator)

This document gives exact steps to run the backend system end-to-end.

## Prerequisites

- Docker Desktop running
- Node.js 18+
- npm
- Git
- Gemini API key

## 1) Clone and checkout

```powershell
git clone https://github.com/Kaivalya-2005/self-healing-microservices--ai.git
Set-Location "self-healing-microservices--ai"
git checkout back
```

## 2) Create root `.env` for Dockerized services

```powershell
@"
PAYMENT_CHAOS_MODE=NONE
AUTH_CHAOS_MODE=NONE
INVENTORY_CHAOS_MODE=NONE
NOTIFICATION_CHAOS_MODE=NONE
"@ | Set-Content ".env"
```

## 3) Start infrastructure + microservices

```powershell
docker compose up -d --build
docker compose ps
```

Wait until:
- `zookeeper` is up
- `kafka` is healthy
- all service containers are running

## 4) Configure orchestrator environment

```powershell
Set-Location ".\orchestrator"
Copy-Item ".env.example" ".env" -Force
```

Edit `orchestrator/.env` and set:

```env
PORT=4000
KAFKA_BROKER=localhost:9092
KAFKA_TOPIC=service-logs
KAFKA_GROUP_ID=orchestrator-group
DOCKER_SOCKET=//./pipe/docker_engine
GEMINI_API_KEY=YOUR_REAL_GEMINI_KEY
AI_MODEL=gemini-2.0-flash
RECOVERY_MODE=SUGGEST
POLLING_INTERVAL=5000
```

## 5) Install and start orchestrator (host native)

```powershell
npm install
npm run start
```

## 6) Verify backend APIs

Open a new PowerShell terminal:

```powershell
Invoke-RestMethod "http://localhost:4000/health"
Invoke-RestMethod "http://localhost:4000/api/status"
Invoke-RestMethod "http://localhost:4000/api/incidents"
Invoke-RestMethod "http://localhost:4000/api/alerts"
```

Service health checks:

```powershell
Invoke-RestMethod "http://localhost:3001/health"
Invoke-RestMethod "http://localhost:3002/health"
Invoke-RestMethod "http://localhost:3003/health"
Invoke-RestMethod "http://localhost:3004/health"
```

## 7) Inject a test failure

```powershell
$body = @{ serviceName = "payment-service"; mode = "HIGH_ERROR_RATE" } | ConvertTo-Json
Invoke-RestMethod "http://localhost:4000/api/inject-failure" -Method Post -ContentType "application/json" -Body $body
```

Apply updated chaos mode by restarting the service:

```powershell
Set-Location ".."
docker compose up -d payment-service
```

Check incidents again:

```powershell
Invoke-RestMethod "http://localhost:4000/api/incidents"
```

## 8) Stop everything

```powershell
Set-Location ".."
docker compose down
```
