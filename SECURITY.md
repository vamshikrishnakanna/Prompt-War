# Security Architecture — ReliefSwarm

## Authentication & Authorization
- **Signed HTTP-Only Session Cookies:** Sessions are stored in an HMAC-SHA256 signed `relief_session` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production) and verified with `crypto.timingSafeEqual`.
- **Role Enforcement & Intentional Demo Role Selection:** Every `/api/*` endpoint (outside `/api/auth/session` and `/api/auth/logout`) requires a verified session (`401` otherwise). Simulation endpoints (`/api/simulation/*`) require the `dispatcher` role (`403` for `requester` sessions). Clients can choose their own role (`dispatcher` or `requester`) when creating a guest session via `POST /api/auth/session`; this is intentional for the hackathon demo so evaluators can test both RBAC restrictions and simulation workflows without external login setup, while every guest remains strictly confined to their own sandbox.
- **Sandbox Isolation:** Each guest session is bound to a unique `sandboxId`. Repository calls scope all reads and writes to `req.session.sandboxId`, so choosing a role in one sandbox never grants access to another user's sandbox.

## Untrusted Input & Prompt Injection Controls
- **Input Delimiting:** Free-text emergency requests are stripped of angle brackets and wrapped in `<untrusted_relief_request>...</untrusted_relief_request>` before being sent to Gemini.
- **Schema Validation:** All HTTP requests, Open-Meteo responses, and Gemini outputs are parsed through strict Zod schemas (`src/shared/api.ts`, `src/server/providers/llmProvider.ts`, `src/server/providers/weatherProvider.ts`).
- **Tool Allowlist & Cap:** Coordinator tool execution validates tool names against an explicit allowlist, validates arguments (including matching `orderId`) on the server, and caps tool iterations at `MAX_TOOL_CALLS_PER_ORDER = 8`. Failures fall back to deterministic server logic.

## Transport, Container & Secret Hygiene
- **HTTP Hardening:** Helmet sets strict Content Security Policy (`default-src 'self'`, OpenStreetMap tile `img-src`, `object-src 'none'`, `frame-ancestors 'none'`), same-origin CORS, `64kb` JSON payload limit, and `/api` rate limiting (`express-rate-limit`).
- **Secret Isolation:** `GEMINI_API_KEY` and `SESSION_SECRET` are read strictly from server environment variables and never embedded in client bundles or committed to git.
- **Error Handling:** Central error middleware logs only error type names and never returns stack traces or personal data to clients.
- **Container:** Multi-stage `node:22-alpine` build running as non-root `USER node`.
