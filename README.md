# Banking Platform

NestJS + gRPC microservices banking platform: MySQL, TypeORM, Redis, JWT, and Jest.

## Architecture

- **gateway** (HTTP REST, port `3000`): JWT auth, validation, throttling, Swagger, structured logs, metrics, REST API. Calls core-service over gRPC.
- **core-service** (gRPC, port `50051`): business logic, MySQL/TypeORM, Redis predictive search, settlement cron, dependency health checks.
- **proto/banking.proto**: gRPC contract, including `HealthService.Check`.

```text
Client -> Gateway (REST + JWT) -> gRPC -> Core Service -> MySQL / Redis
```

## Mandatory tech

- NestJS + TypeScript (both services)
- Microservices: REST gateway + gRPC core service
- gRPC via `@grpc/grpc-js` / `@grpc/proto-loader`
- MySQL 8 + TypeORM (entities, repositories, transactions, pessimistic locks)
- Redis via `ioredis` (prefix indexes + customer cache)
- JWT via `@nestjs/jwt` + `passport-jwt`
- Jest unit tests (transfer, search, settlement, auth, health, gRPC resilience)

No Docker, AWS, or Kubernetes is used.

## Prerequisites

- Node.js 20+
- MySQL 8+ (`MySQL80` Windows service)
- Redis 7+ or a Redis-compatible server such as Memurai

### Windows notes

- Start `MySQL80` and ensure `DB_PASSWORD` in `core-service/.env` matches your MySQL root password.
- If your local MySQL uses `caching_sha2_password` without TLS, keep `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` in the local `.env`. Production must set it to `false` and use TLS.
- If Redis is not installed:
  ```powershell
  choco install redis-64 -y
  ```
  Open a **new** terminal, run `redis-server`, then verify with `redis-cli ping` (`PONG`).
  Memurai works too; just leave it running on `127.0.0.1:6379`.

## Setup

```powershell
cd "C:\Users\Sai Ambre\OneDrive\Documents\Default Project\banking-platform"

# 1. Env files (set real secrets/passwords before running)
Copy-Item core-service\.env.example core-service\.env
Copy-Item gateway\.env.example gateway\.env

# 2. Dependencies
cd core-service; npm ci; cd ..\gateway; npm ci; cd ..

# 3. Apply the canonical schema and seed 50,000 customers into MySQL + Redis
cd core-service
npm run migrate
npm run seed
cd ..
```

`npm run migrate` applies `docs/schema.sql` idempotently and adds any missing additive
constraints. The app never uses TypeORM `synchronize` by default; production startup
fails fast if it is enabled.

Run the two services in separate terminals:

```powershell
# Terminal A
cd core-service
npm run start:dev

# Terminal B
cd gateway
npm run start:dev
```

- Gateway: `http://localhost:3000`
- Swagger UI: `http://localhost:3000/api`
- Liveness: `GET /health/live`
- Readiness (checks core gRPC + DB + Redis): `GET /health/ready`
- Metrics (JWT required): `GET /metrics`

## Authentication

All endpoints except `GET /health`, `GET /health/live`, `GET /health/ready`, and
`POST /auth/login` require:

```text
Authorization: Bearer <accessToken>
```

Get a token using the credentials configured in `gateway/.env`:

```powershell
$authUser = (Get-Content gateway\.env | Where-Object { $_ -match '^AUTH_USER=' } | Select-Object -Last 1).Split('=', 2)[1]
$authPass = (Get-Content gateway\.env | Where-Object { $_ -match '^AUTH_PASSWORD=' } | Select-Object -Last 1).Split('=', 2)[1]
$login = Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/auth/login" `
  -ContentType "application/json" `
  -Body (@{ username = $authUser; password = $authPass } | ConvertTo-Json -Compress)
$headers = @{ Authorization = "Bearer $($login.accessToken)" }
```

Startup validation rejects placeholder JWT secrets and default credentials when
`NODE_ENV=production`. Login is rate-limited (10 attempts/minute).

## API

### Customers (JWT)

- `POST /customers`
  ```json
  { "name":"Asha Patil", "email":"asha@example.com", "mobile":"9876543210", "city":"Pune", "state":"MH", "status":"ACTIVE" }
  ```
- `GET /customers?name=asha&city=Pune&state=MH&status=ACTIVE&fromDate=2026-01-01&toDate=2026-12-31&page=1&limit=10&sortBy=createdAt&sortOrder=DESC`

Filters are applied with TypeORM QueryBuilder. `sortBy` is whitelisted. `fromDate` and
`toDate` are inclusive: the lower bound is `00:00:00.000` and the upper bound is
`23:59:59.999`.

### Accounts (JWT)

- `POST /accounts`
  ```json
  { "customerId": 1, "accountType": "SAVINGS", "initialBalance": 1000 }
  ```
  Customer must exist and `initialBalance >= 0`.

### Transfers (JWT)

- `POST /transfer`
  ```json
  { "idempotencyKey":"txn-001", "fromAccountId":1, "toAccountId":2, "amount":100.50, "remarks":"rent" }
  ```
- `GET /transfer/:id`

**Lifecycle:** `PENDING -> SETTLED` (or `FAILED -> FAILED_PERMANENT`).

At initiation the source account is locked and debited (funds reserved) and a
`TRANSFER_INITIATED` audit row is written. The destination is **not** credited until the
settlement processor succeeds. This makes pending transfers safe to process later and
prevents double-spending. A duplicate `idempotencyKey` returns the original transfer
instead of creating a new one. A permanently failed transfer refunds the source and
writes `TRANSFER_REVERSED`.

### Statements (JWT)

- `GET /statement?accountId=1&fromDate=2026-01-01&toDate=2026-12-31&type=DEBIT&page=1&limit=20`
- CSV: `GET /statement?accountId=1&format=CSV`
- PDF: `GET /statement?accountId=1&format=PDF`

### Predictive Search (JWT)

- `GET /search/customers?q=pu`

Searches name, city, and state using Redis prefix sets over 50,000 seeded customers.
The response includes a measured `tookMs`.

## Settlement Scheduler

- Runs daily at **01:00 AM** (`Asia/Kolkata`, cron `0 1 * * *`).
- Processes **all eligible batches**, not just the first 100.
- Each run gets a unique job key, so a manual rerun on the same day can finish remaining work.
- Each transfer is settled atomically: DB transaction + pessimistic transfer lock +
  status/attempt recheck. Destination credit, settlement record, audit row, and status
  update commit together.
- `UNIQUE (transferId, attempt)` on `settlement_transactions` prevents duplicate credits
  from concurrent workers.
- Failed transfers are retried up to 3 times. On the third failure the reserved amount is
  refunded and the transfer becomes `FAILED_PERMANENT`.
- Writes audit rows and a per-run failure report to `core-service/reports/`.

Manual trigger:

```powershell
cd core-service
npm run settlement:run
```

## Database

`docs/schema.sql` defines `customers`, `accounts`, `transfers`, `transfer_audit`,
`settlement_jobs`, and `settlement_transactions` with indexes, foreign keys, unique
constraints, and CHECK constraints (`balance >= 0`, `amount > 0`). Apply it with
`npm run migrate`. `DB_SYNCHRONIZE` defaults to `false` and is rejected in production.
Pool size, timeouts, and retry behavior are configurable through `DB_*` env vars.

## Redis performance check

With Redis/Memurai running and the 50k seed already imported:

```powershell
cd core-service
npm run benchmark:search
```

Example output:

```text
Real Redis benchmark: 100 searches over 12500 indexed city entries
average=20.09ms  p95=40ms  max=60ms  target=100ms
PASS: target met
```

The Jest search test uses mocked Redis; this script verifies the **real** target.

## Production hardening

- **Graceful shutdown:** both services handle `SIGINT`/`SIGTERM`, stop accepting work,
  close HTTP/gRPC/DB/Redis resources, and force-exit only after `SHUTDOWN_TIMEOUT_MS`.
  Core gRPC uses `gracefulShutdown: true`.
- **gRPC resilience:** bounded `GRPC_CALL_TIMEOUT_MS` deadlines and explicit status-code
  mapping (400/401/403/404/409/429/503/504). Transfer creation is never blindly retried.
- **Health:** `/health/live` is shallow; `/health/ready` checks core gRPC and verifies
  the core service's MySQL and Redis probes.
- **Validation/security:** whitelist + transform + reject unknown fields, fail-fast env
  validation in production, throttled global requests and stricter login limit, safe
  error responses without internal stack leakage.
- **Observability:** single-line JSON logs with `x-request-id` correlation propagated
  gateway -> core gRPC; HTTP/gRPC Prometheus-style counters at `GET /metrics`.
- **Redis:** connection errors are logged and `quit()` is called during shutdown;
  search failures map to `503` instead of leaking internals.

## Tests

```powershell
cd core-service; npm run build; npm test; cd ..
cd gateway; npm run build; npm test; cd ..
```

Captured output is in `docs/test-evidence/`.

Verified locally:

- core-service: 4 suites, 14 tests passed; build passed
- gateway: 2 suites, 5 tests passed; build passed
- real Redis benchmark: PASS (average 20.09ms, p95 40ms, max 60ms)
- live readiness/structured-logging smoke: `docs/test-evidence/production-smoke.txt`

## Notes

- Transfers use DB transactions + pessimistic row locks for concurrency safety.
- DB-level CHECK constraints back up application validation.
- Date filters are inclusive of the entire `toDate`.
- Swagger UI documents every endpoint and the JWT bearer scheme.
