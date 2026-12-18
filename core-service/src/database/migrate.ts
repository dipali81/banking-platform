import 'dotenv/config';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import mysql from 'mysql2/promise';

/**
 * Idempotent schema migration for local/CI/production startup.
 *
 * The canonical DDL lives in docs/schema.sql. This runner applies it with the
 * configured DB_* values and performs small additive migrations that MySQL
 * cannot express as "ADD ... IF NOT EXISTS" inside plain SQL.
 */
export async function applySchema(): Promise<void> {
  const dbName = process.env.DB_NAME || 'banking_platform';
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error('DB_NAME may only contain letters, numbers, and underscores');
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    allowPublicKeyRetrieval: (process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || 'false') === 'true',
  });

  try {
    const schemaPath = process.env.DB_SCHEMA_PATH || resolve(process.cwd(), '..', 'docs', 'schema.sql');
    const sql = readFileSync(schemaPath, 'utf8').replace(
      /\bbanking_platform\b/g,
      `\`${dbName}\``,
    );
    await connection.query(sql);

    // Additive migration: unique settlement attempt (safe for existing databases).
    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS count
         FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = ?
          AND TABLE_NAME = 'settlement_transactions'
          AND INDEX_NAME = 'uq_settlement_tx_transfer_attempt'`,
      [dbName],
    );
    if (Number(rows[0]?.count ?? 0) === 0) {
      await connection.query(
        'ALTER TABLE `settlement_transactions` ADD UNIQUE KEY `uq_settlement_tx_transfer_attempt` (`transferId`, `attempt`)',
      );
    }
  } finally {
    await connection.end();
  }
}

async function main(): Promise<void> {
  await applySchema();
  // eslint-disable-next-line no-console
  console.log('Database schema is up to date.');
}

if (require.main === module) {
  main().catch((error) => {
    // eslint-disable-next-line no-console
    console.error('Database migration failed', error);
    process.exit(1);
  });
}
