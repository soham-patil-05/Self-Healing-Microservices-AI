# 🛡️ Self-Healing Microservices using AI

An AI-powered self-healing microservices platform that automatically monitors service health, detects failures in real time, classifies failure types, and either suggests or autonomously applies recovery actions.

## Architecture

```
HOST MACHINE
├── Frontend (React + Vite)          → localhost:5173
├── Orchestrator (Node.js)           → localhost:4000
│   ├── Failure Detector (Rule-based thresholds)
│   ├── AI Analyzer (Claude API)
│   └── Recovery Engine (Docker API)
└── Docker Engine
    ├── payment-service              → localhost:3001
    ├── auth-service                 → localhost:3002
    ├── inventory-service            → localhost:3003
    └── notification-service         → localhost:3004
```

## Quick Start

### 1. Start Mock Services (Docker)
```bash
docker-compose up --build
```

### 2. Start Orchestrator (Native)
```bash
cd orchestrator
npm install
node src/index.js
```

### 3. Start Frontend (Native)
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

## Configuration

Edit `.env` in the project root:

| Variable | Description | Default |
|---|---|---|
| `ANTHROPIC_API_KEY` | Your Anthropic API key for Claude AI | (required) |
| `HEALING_MODE` | `SUGGEST` (manual) or `AUTO` (auto-apply on HIGH confidence) | `SUGGEST` |
| `POLL_INTERVAL_MS` | Metrics polling interval in ms | `5000` |

## Injecting Failures

```bash
# Crash a service
curl -X POST http://localhost:4000/api/inject-failure \
  -H "Content-Type: application/json" \
  -d '{"serviceName": "payment-service", "mode": "CRASH"}'

# Available modes: NONE, CRASH, HIGH_LATENCY, HIGH_ERROR_RATE, CPU_SPIKE, MEMORY_LEAK

# Reset all services
curl -X POST http://localhost:4000/api/reset-all
```

## Tech Stack

- **Mock Services:** Node.js + Express (Docker)
- **Orchestrator:** Node.js + dockerode + ws
- **AI:** Anthropic Claude API (with rule-based fallback)
- **Frontend:** React + Vite + Tailwind CSS
- **Container Management:** Docker + Docker Compose
