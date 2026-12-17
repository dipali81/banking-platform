# Banking Platform

NestJS + gRPC microservices banking platform (MySQL, TypeORM, Redis, JWT).

## Architecture

- **gateway** (HTTP REST, port `3000`): JWT auth, request validation, REST API. Calls core-service over gRPC.
- **core-service** (gRPC, port `50051`): business logic, MySQL/TypeORM, Redis predictive search, settlement cron.
- **proto/banking.proto**: gRPC contract.

Flow:
Client -> Gateway (REST + JWT) -> gRPC -> Core Service -> MySQL / Redis

## Tech (mandatory)
- NestJS, TypeScript, gRPC (`@grpc/grpc-js`)
- MySQL + TypeORM
- Redis (`ioredis`)
- JWT (`@nestjs/jwt`, `passport-jwt`)
- Jest unit tests

## Prerequisites
- Node.js 20+
- MySQL 8+
- Redis 7+

### Windows notes
- Start the `MySQL80` service (Services app) and make sure the password in `core-service/.env` matches your MySQL root password. The seed script loads `.env` automatically.
- Redis is not installed by default. Install it locally without Docker, for example:
  ```powershell
  choco install redis-64 -y
  redis-server
  ```
  Then verify with `redis-cli ping` (expect `PONG`). If Redis is down, `npm run seed` stops with a clear message before writing any data.

## Setup

1. Create DB:
```sql
CREATE DATABASE banking_platform;
```

2. Configure env:
```bash
cp core-service/.env.example core-service/.env
cp gateway/.env.example gateway/.env
```
Update MySQL/Redis/JWT values.

3. Install deps:
```bash
cd core-service && npm install
cd ../gateway && npm install
```

4. Start core service (runs migrations schema sync in dev, starts gRPC on 50051):
```bash
cd core-service
npm run start:dev
```

5. Seed 50,000 customers into MySQL + Redis (new terminal):
```bash
cd core-service
npm run seed
```

6. Start gateway:
```bash
cd gateway
npm run start:dev
```

Gateway: `http://localhost:3000`

## Auth
Get JWT token:
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'
```
Use `Authorization: Bearer <token>` for all protected APIs.

## API

### Customers
- `POST /customers`
```json
{ "name":"Asha Patil", "email":"asha@example.com", "mobile":"9876543210", "city":"Pune", "state":"MH", "status":"ACTIVE" }
```
- `GET /customers?name=asha&city=Pune&state=MH&status=ACTIVE&fromDate=2026-01-01&toDate=2026-12-31&page=1&limit=10&sortBy=createdAt&sortOrder=DESC`

### Accounts
- `POST /accounts`
```json
{ "customerId": 1, "accountType": "SAVINGS", "initialBalance": 1000 }
```

### Transfers (JWT required)
- `POST /transfer`
```json
{ "idempotencyKey":"txn-001", "fromAccountId":1, "toAccountId":2, "amount":100.50, "remarks":"rent" }
```
- `GET /transfer/:id`

### Statements (JWT required)
- `GET /statement?accountId=1&fromDate=2026-01-01&toDate=2026-12-31&type=DEBIT&page=1&limit=20`
- CSV: `GET /statement?accountId=1&format=CSV`
- PDF: `GET /statement?accountId=1&format=PDF`

### Predictive Search (JWT required)
- `GET /search/customers?q=pu`

## Settlement Scheduler
- Runs daily at **01:00 AM** (`Asia/Kolkata` cron `0 1 * * *`).
- Picks pending/failed-retryable transfers in batches.
- Retries failed transfers up to 3 times.
- Writes audit rows and a failure report to `core-service/reports/`.

Manual trigger (for demo):
```bash
cd core-service
npm run settlement:run
```

## Database
See `docs/schema.sql`. Tables: `customers`, `accounts`, `transfers`, `transfer_audit`, `settlement_jobs`, `settlement_transactions` with indexes/FKs/unique constraints.

## Tests
```bash
cd core-service
npm test
```
Covers transfer, search, and settlement modules.

## Notes
- Transfer uses DB transaction + pessimistic row locks to handle concurrency.
- `idempotencyKey` unique constraint prevents duplicate transfers.
- Redis search uses prefix token sets for name/city/state; returns in-memory results.
