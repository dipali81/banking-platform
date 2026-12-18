import 'dotenv/config';
import 'reflect-metadata';
import { DataSource, In } from 'typeorm';
import Redis from 'ioredis';
import mysql from 'mysql2/promise';
import { applySchema } from '../database/migrate';
import { Account } from '../entities/account.entity';
import { Customer } from '../entities/customer.entity';
import { SettlementJob } from '../entities/settlement-job.entity';
import { SettlementTransaction } from '../entities/settlement-transaction.entity';
import { Transfer } from '../entities/transfer.entity';
import { TransferAudit } from '../entities/transfer-audit.entity';
import { searchPrefixes } from '../search/search-prefixes.util';

const TOTAL = 50000;
const CHUNK = 1000;
const CITIES = ['Pune', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Ahmedabad', 'Jaipur'];
const STATES = ['MH', 'KA', 'TS', 'TN', 'WB', 'GJ', 'RJ', 'DL'];

async function seed(): Promise<void> {
  const dbName = process.env.DB_NAME || 'banking_platform';
  const connection = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    allowPublicKeyRetrieval: (process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || 'false') === 'true',
  };
  // Production-safe path: apply the canonical schema instead of TypeORM sync.
  await applySchema();
  const dbConn = await mysql.createConnection({ ...connection, database: dbName });

  const ds = new DataSource({
    type: 'mysql',
    host: connection.host,
    port: connection.port,
    username: connection.user,
    password: connection.password,
    database: dbName,
    entities: [Customer, Account, Transfer, TransferAudit, SettlementJob, SettlementTransaction],
    synchronize: false,
  });
  await ds.initialize();
  const customers = ds.getRepository(Customer);
  const redis = new Redis({
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: () => null,
    lazyConnect: true,
  });
  redis.on('error', () => undefined);

  try {
    await redis.connect();
    await redis.ping();
  } catch {
    console.error(
      `Redis is not reachable at ${process.env.REDIS_HOST || '127.0.0.1'}:${process.env.REDIS_PORT || 6379}. ` +
        'Start Redis locally before running npm run seed.',
    );
    await ds.destroy();
    process.exit(1);
  }

  for (let offset = 0; offset < TOTAL; offset += CHUNK) {
    const batch: Partial<Customer>[] = [];
    for (let i = offset; i < offset + CHUNK; i++) {
      const city = CITIES[i % CITIES.length];
      batch.push({
        name: `Customer ${i}`,
        email: `customer${i}@example.com`,
        mobile: `9${String(i).padStart(9, '0')}`,
        city,
        state: STATES[i % STATES.length],
        status: i % 20 === 0 ? 'INACTIVE' : 'ACTIVE',
      });
    }
    const rows = batch.map((c) => [c.name, c.email, c.mobile, c.city, c.state, c.status]);
    await dbConn.query(
      'INSERT IGNORE INTO customers (name, email, mobile, city, state, status) VALUES ?',
      [rows],
    );
    const saved = await customers.find({ where: { email: In(batch.map((c) => c.email!)) } });
    const pipeline = redis.pipeline();
    for (const c of saved) {
      pipeline.set(`cust:${c.id}`, JSON.stringify({
        id: c.id, name: c.name, email: c.email, mobile: c.mobile,
        city: c.city, state: c.state, status: c.status,
      }));
      for (const field of ['name', 'city', 'state'] as const) {
        for (const prefix of searchPrefixes(String(c[field]))) {
          pipeline.sadd(`idx:${field}:${prefix}`, String(c.id));
        }
      }
    }
    await pipeline.exec();
    console.log(`Seeded ${Math.min(offset + CHUNK, TOTAL)}/${TOTAL}`);
  }

  await redis.quit();
  await dbConn.end();
  await ds.destroy();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
