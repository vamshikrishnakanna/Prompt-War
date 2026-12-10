# ReliefSwarm

AI-powered emergency response and supply chain coordination platform for urban flooding in Bengaluru.

> **Demo Notice:** All shelters, warehouses, vehicles, flood simulations, and road blockages are fictional/simulated for demonstration purposes. Do not use for real emergency response.

## Problem Statement Coverage

| Problem Statement Clause | Implemented Feature | Key Files |
| --- | --- | --- |
| AI-powered emergency response & supply chain platform | Full-stack TypeScript/Express/React relief order and dispatch dashboard with live SSE feed | [src/server/app.ts](src/server/app.ts), [src/client/App.tsx](src/client/App.tsx) |
| Coordinates essential supply distribution during disasters | Multi-warehouse stock reservation, order splitting, vehicle assignment, delivery tracking | [src/server/services/orderService.ts](src/server/services/orderService.ts), [src/server/services/stateMachine.ts](src/server/services/stateMachine.ts) |
| Monitor weather conditions | Open-Meteo Bengaluru weather/forecast client with 5-minute TTL cache & Zod validation | [src/server/providers/weatherProvider.ts](src/server/providers/weatherProvider.ts), [src/server/agents/weatherAgent.ts](src/server/agents/weatherAgent.ts) |
| Monitor vehicle locations | Fleet state tracking and simulated movement ticks along route waypoints (pauses when idle) | [src/server/agents/fleetAgent.ts](src/server/agents/fleetAgent.ts), [src/server/services/simulationService.ts](src/server/services/simulationService.ts) |
| Identify available supplies | Atomic per-sandbox stock reservation across 4 Bengaluru warehouses with automatic splitting | [src/server/agents/inventoryAgent.ts](src/server/agents/inventoryAgent.ts), [src/server/repositories/inMemoryRepositories.ts](src/server/repositories/inMemoryRepositories.ts) |
| Determine safe delivery routes | 15-node, 24-edge Bengaluru road graph solver rejecting hazard intersections & scoring risk/time | [src/server/agents/routingAgent.ts](src/server/agents/routingAgent.ts), [src/server/agents/graphSolver.ts](src/server/agents/graphSolver.ts) |
| Autonomously coordinate relief orders and deliveries | End-to-end orchestration from free text to `EN_ROUTE` & `DELIVERED`, plus autonomous replanning | [src/server/services/simulationHelpers.ts](src/server/services/simulationHelpers.ts), [src/client/components/SimulationPanel.tsx](src/client/components/SimulationPanel.tsx) |
| Collaborative network of specialised AI agents | 6 bounded agents (`Intake`, `Weather`, `Inventory`, `Fleet`, `Routing`, `Coordinator`) posting typed decisions to a shared board | [src/server/agents/intakeAgent.ts](src/server/agents/intakeAgent.ts), [src/server/agents/coordinatorAgent.ts](src/server/agents/coordinatorAgent.ts) |

## Architecture

```mermaid
flowchart LR
  UI["React + Vite Dashboard (Leaflet OSM + Accessible Tables)"] -->|"HTTP-only signed cookie + SSE /api/events"| API["Express API + Helmet + Rate Limit"]
  API -->|"Routes -> Services"| OrderSvc["OrderService & SimulationService"]
  OrderSvc -->|"Orchestration"| Coord["Coordinator Agent (Gemini / Rule Fallback)"]
  Coord --> Intake["Intake Agent (Gemini / Fallback)"]
  Coord --> Weather["Weather Agent"]
  Coord --> Inv["Inventory Agent"]
  Coord --> Fleet["Fleet Agent"]
  Coord --> Route["Routing Agent (Road Graph + Geo)"]
  Weather -->|"Cached HTTPS"| OpenMeteo["Open-Meteo API"]
  Intake -.->|"Server env GEMINI_API_KEY"| Gemini["Gemini API (@google/genai)"]
  Coord -.->|"Function calling (capped)"| Gemini
  OrderSvc --> Repos["In-Memory Sandbox Repositories (Interface-backed)"]
```

## Agent Coordination Flow

```mermaid
sequenceDiagram
  participant User as Guest Operator
  participant Intake as Intake Agent
  participant Coord as Coordinator Agent
  participant Weather as Weather Agent
  participant Inv as Inventory Agent
  participant Fleet as Fleet Agent
  participant Route as Routing Agent

  User->>Intake: Free-text relief request (delimited untrusted input)
  Intake->>Coord: Zod-validated ReliefOrder (REQUESTED)
  Coord->>Weather: Check conditions & active hazard zones
  Coord->>Inv: Reserve stock atomically (RESERVED; split depots if needed)
  Coord->>Fleet: Pick nearest available vehicle with capacity (ASSIGNED)
  Coord->>Route: Find shortest safe route avoiding hazards (reject unsafe)
  alt Safe route found
    Coord-->>User: Dispatch EN_ROUTE -> simulated ticks -> DELIVERED
  else No safe route / no stock / no vehicle
    Coord-->>User: ESCALATED with plain-language reason
  end
```

## Services & Stack

- **Google Services Used:**
  - **Gemini Developer API (`@google/genai`)** using server-side `GEMINI_API_KEY` and configurable `GEMINI_MODEL` (default `gemini-3.8-flash`, verified against current Google Gemini API model docs), with safe error logging and deterministic rule-based fallbacks shown in the decision feed (`Gemini` vs `Rule fallback` vs `Deterministic`).
  - **Google Cloud Run** deployment target (single container, `asia-south1`, `--max-instances 1`).
- **Mapping & Weather:**
  - **Leaflet + OpenStreetMap** tiles (`© OpenStreetMap contributors`) lazy-loaded on the client, paired with full accessible HTML table equivalents.
  - **Open-Meteo** API for live Bengaluru weather & precipitation forecasts (5-minute cache, timeout + retry, offline fake in tests/offline mode).
- **Persistence & Auth:**
  - **In-memory repositories** behind TypeScript interfaces (`src/server/repositories/interfaces.ts`), seeded per isolated guest sandbox on demand.
  - **Signed HTTP-only guest session cookies** (`relief_session`, HMAC-SHA256 verified with `timingSafeEqual`) supporting `dispatcher` and `requester` roles. Clients intentionally choose their own role at session creation for demo flexibility because every guest session is isolated to its own `sandboxId` and cannot access or mutate any other guest's sandbox.

## Security Summary

See [SECURITY.md](SECURITY.md) for threat controls. Key highlights:
- Every `/api/*` route (except `/api/auth/session` and `/api/auth/logout`) requires a valid signed HTTP-only cookie; `/api/simulation/*` requires the `dispatcher` role.
- Clients intentionally choose `dispatcher` or `requester` when starting a guest session so evaluators can test both RBAC enforcement and full simulation controls; each session is strictly confined to its own `sandboxId`.
- Free-text requests are delimited in `<untrusted_relief_request>` tags; all LLM and Open-Meteo payloads are validated with Zod; Coordinator tool calls are server-allowlisted, argument-validated, and capped at 8 steps per order.
- Helmet CSP, same-origin CORS, 64 KB JSON body limit, API rate limiting, no stack traces in responses or logs, non-root multi-stage Docker container.

## Local Setup, Verification & Deploy

### Prerequisites
- Node.js 22 LTS+ and npm

### Run Locally
```bash
cp .env.example .env
# Optional: set GEMINI_API_KEY in .env (server-only; rule-based fallback runs without it)
npm ci
npm run build
npm start
# Open http://localhost:8080
```

### Development Mode
```bash
npm run dev:server   # Express API on :8080
npm run dev:client   # Vite dev server on :5173 (proxies /api and /health)
```

### Checks & Tests
```bash
npm run lint
npm run format:check
npm run typecheck
npm run test:coverage
npm run build
```

### Deploy to Google Cloud Run (single service, max 1 instance)
```bash
gcloud run deploy relief-swarm \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --max-instances 1 \
  --set-env-vars NODE_ENV=production,GEMINI_MODEL=gemini-3.8-flash \
  --set-env-vars GEMINI_API_KEY=YOUR_KEY,SESSION_SECRET=YOUR_RANDOM_32_BYTE_SECRET
```

## What Is Simulated & Limitations

- **Simulated:** Bengaluru warehouses, shelters, initial stock levels, 5 vehicles, 15-node road graph, flood hazard injections, road blockages, vehicle breakdowns, and step-by-step vehicle movement along route waypoints.
- **Limitations:**
  - In-memory storage resets when the container restarts and requires `--max-instances 1` so SSE streams and sandbox state stay in the same process.
  - Road routing uses a compact 15-node / 24-edge Bengaluru scenario graph rather than full city street geometry.
  - Designed strictly as a demonstration prototype; not intended for real-world emergency dispatch.
