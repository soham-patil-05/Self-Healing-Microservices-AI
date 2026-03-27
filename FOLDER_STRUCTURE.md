# Folder Structure Explanation

This document explains the folder structure of the self-healing microservices scaffold.

## Root Level

- `docker-compose.yml`: Configuration for Docker Compose to orchestrate all services.
- `README.md`: Project documentation.
- `frontend/`: Frontend application.
- `orchestrator/`: Central orchestrator service.
- `services/`: Directory containing individual microservices.
- `shared/`: Shared utilities and constants.

## Frontend

The frontend is a React application built with Vite and styled with Tailwind CSS.

- `index.html`: Entry HTML file.
- `package.json`: Node.js dependencies.
- `postcss.config.js`, `tailwind.config.js`, `vite.config.js`: Configuration files.
- `src/`: Source code.
  - `api.js`: API client.
  - `App.jsx`: Main app component.
  - `index.css`: Styles.
  - `main.jsx`: Entry point.
  - `components/`: React components for UI.
    - `AIAnalysisPanel.jsx`: AI analysis panel.
    - `AlertFeed.jsx`: Alert feed.
    - `MetricsChart.jsx`: Metrics chart.
    - `RecoveryLog.jsx`: Recovery log.
    - `ServiceHealthGrid.jsx`: Service health grid.
  - `hooks/`: Custom hooks.
    - `useWebSocket.js`: WebSocket hook.

## Orchestrator

The orchestrator is the brain of the system, handling monitoring, anomaly detection, AI decision making, and recovery actions.

- `package.json`: Dependencies.
- `src/`: Source code.
  - `index.js`: Main entry.
  - `store.js`: Data store.
  - `ai/`: AI-related modules.
    - `llmClient.js`: Client for LLM.
    - `promptBuilder.js`: Builds prompts.
    - `responseParser.js`: Parses responses.
  - `api/`: API and WebSocket.
    - `routes.js`: API routes.
    - `websocket.js`: WebSocket server.
  - `detector/`: Anomaly detection.
    - `anomalyDetector.js`: Detects anomalies.
    - `ruleEngine.js`: Rule engine.
  - `monitor/`: Monitoring components.
    - `dockerClient.js`: Docker client.
    - `logCollector.js`: Collects logs.
    - `metricsCollector.js`: Collects metrics.
  - `recovery/`: Recovery actions.
    - `actionEngine.js`: Engine for actions.
    - `actions/`: Specific actions.
      - `alertOnly.js`: Alert only.
      - `restart.js`: Restart service.
      - `rollback.js`: Rollback.
      - `scale.js`: Scale service.

## Services

Each microservice is in its own folder under `services/`.

- `auth-service/`: Authentication service.
- `inventory-service/`: Inventory management.
- `notification-service/`: Notification service.
- `payment-service/`: Payment processing.

Each service has:
- `Dockerfile`: For containerization.
- `index.js`: Main server code.
- `package.json`: Dependencies.
- `simulator.js`: Simulator for testing or simulating behaviors.

## Shared

- `constants.js`: Shared constants.