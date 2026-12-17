# Banking Platform

NestJS + gRPC microservices banking platform: MySQL, TypeORM, Redis, JWT, and Jest.

## Architecture

- **gateway** (HTTP REST, port `3000`): JWT auth, validation, Swagger, REST API. Calls core-service over gRPC.
- **core-service** (gRPC, port `50051`): business logic, MySQL/TypeORM, Redis predictive search, settlement cron.
- **proto/banking.proto**: gRPC contract.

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
- Jest unit tests (transfer, search, settlement, auth)

No Docker, AWS, or Kubernetes is used.

## Prerequisites

- Node.js 20+
- MySQL 8+ (`MySQL80` Windows service)
- Redis 7+ or a Redis-compatible server such as Memurai

### Windows notes

- Start `MySQL80` and ensure `DB_PASSWORD` in `core-service/.env` matches your MySQL root password.
- The seed script loads `.env` automatically and creates the database/tables if missing.
- If Redis is not installed:
  ```powershell
  choco install redis-64 -y
  ```
  Open a **new** terminal, run `redis-server`, then verify with `redis-cli ping` (`PONG`).
  Memurai works too; just leave it running on `127.0.0.1:6379`.

## Setup

```powershell
cd "C:\Users\Sai Ambre\OneDrive\Documents\Default Project\banking-platform"

# 1. Env files (skip if you already have them with your real password)
Copy-Item core-service\.env.example core-service\.env
Copy-Item gateway\.env.example gateway\.env

# 2. Dependencies
cd core-service; npm ci; cd ..\gateway; npm ci; cd ..

# 3. Seed 50,000 customers into MySQL + Redis
cd core-service; npm run seed; cd ..
```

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

## Authentication

All endpoints except `GET /health` and `POST /auth/login` require:

```text
Authorization: Bearer <accessToken>
```

Get a token:

```powershell
$login = Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/auth/login" `
  -ContentType "application/json" `
  -Body '{"username":"admin","password":"admin123"}'
$headers = @{ Authorization = "Bearer $($login.accessToken)" }
```

## API

### Customers (JWT)

- `POST /customers`
  ```json
  { "name":"Asha Patil", "email":"asha@example.com", "mobile":"9876543210", "city":"Pune", "state":"MH", "status":"ACTIVE" }
  ```
- `GET /customers?name=asha&city=Pune&state=MH&status=ACTIVE&fromDate=2026-01-01&toDate=2026-12-31&page=1&limit=10&sortBy=createdAt&sortOrder=DESC`

Filters are applied with TypeORM QueryBuilder. `sortBy` is whitelisted. `fromDate` and `toDate` are inclusive: the lower bound is `00:00:00.000` and the upper bound is `23:59:59.999`.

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

At initiation the source account is locked and debited (funds reserved) and a `TRANSFER_INITIATED` audit row is written. The destination is **not** credited until the settlement processor succeeds. This makes pending transfers safe to process later and prevents double-spending. A duplicate `idempotencyKey` returns the original transfer instead of creating a new one. A permanently failed transfer refunds the source and writes `TRANSFER_REVERSED`.

### Statements (JWT)

- `GET /statement?accountId=1&fromDate=2026-01-01&toDate=2026-12-31&type=DEBIT&page=1&limit=20`
- CSV: `GET /statement?accountId=1&format=CSV`
- PDF: `GET /statement?accountId=1&format=PDF`

### Predictive Search (JWT)

- `GET /search/customers?q=pu`

Searches name, city, and state using Redis prefix sets over 50,000 seeded customers. The response includes a measured `tookMs`.

## Settlement Scheduler

- Runs daily at **01:00 AM** (`Asia/Kolkata`, cron `0 1 * * *`).
- Processes **all eligible batches**, not just the first 100.
- Each run gets a unique job key, so a manual rerun on the same day can finish remaining work.
- Failed transfers are retried up to 3 times. On the third failure the reserved amount is refunded and the transfer becomes `FAILED_PERMANENT`.
- Writes audit rows and a per-run failure report to `core-service/reports/`.

Manual trigger:

```powershell
cd core-service
npm run settlement:run
```

## Database

`docs/schema.sql` defines `customers`, `accounts`, `transfers`, `transfer_audit`, `settlement_jobs`, and `settlement_transactions` with indexes, foreign keys, unique constraints, and CHECK constraints (`balance >= 0`, `amount > 0`). TypeORM `synchronize: true` mirrors these in development.

## Redis performance check

With Redis/Memurai running and the 50k seed already imported:

```powershell
cd core-service
npm run benchmark:search
```

Example output:

```text
Real Redis benchmark: 100 searches over 12500 indexed city entries
average=17.47ms  p95=29ms  max=49ms  target=100ms
PASS: target met
```

The Jest search test uses mocked Redis; this script verifies the **real** target.

## Tests

```powershell
cd core-service; npm run build; npm test; cd ..
cd gateway; npm run build; npm test; cd ..
```

Captured output is in `docs/test-evidence/`.

Verified locally:

- core-service: 3 suites, 10 tests passed; build passed
- gateway: 1 suite, 2 tests passed; build passed

## Notes

- Transfers use DB transactions + pessimistic row locks for concurrency safety.
- DB-level CHECK constraints back up application validation.
- Date filters are inclusive of the entire `toDate`.
- Swagger UI documents every endpoint and the JWT bearer scheme.
