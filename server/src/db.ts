// The small slice of a PostgreSQL client the API needs. Production uses node-postgres (pg);
// the tests plug in PGlite (PostgreSQL compiled to WebAssembly) through the same interface.

import { readFile } from 'node:fs/promises';
import pg from 'pg';

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Db extends Queryable {
  /** Runs fn inside BEGIN/COMMIT on a single connection; rolls back if it throws. */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  /** Runs a script of several statements (the schema). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

export type DbConfig = string | { host: string; database: string; user: string; password: string };

/** A connection string, or separate fields (Cloud Run: host is the Cloud SQL unix socket directory). */
export function createPgDb(config: DbConfig): Db {
  const pool = new pg.Pool({
    ...(typeof config === 'string' ? { connectionString: config } : config),
    max: 5,
    // The Cloud SQL socket is already encrypted; only a connection string can ask for TLS.
    ssl: typeof config === 'string' && /sslmode=require/.test(config) ? { rejectUnauthorized: false } : undefined,
  });
  return {
    query: async (text, params) => pool.query(text, params as unknown[]),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await fn({ query: async (text, params) => client.query(text, params as unknown[]) });
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async exec(sql) {
      await pool.query(sql);
    },
    close: () => pool.end(),
  };
}

export async function applySchema(db: Db) {
  await db.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}
