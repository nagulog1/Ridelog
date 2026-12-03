import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');

// prepare:false keeps this compatible with Neon's pooled (PgBouncer) connection string.
export const sql = postgres(url, { prepare: false, max: process.env.VERCEL ? 1 : 10 });
export const db = drizzle(sql, { schema });
export { schema };
