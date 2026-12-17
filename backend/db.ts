import { neon } from '@neondatabase/serverless';
import { createHmac } from 'node:crypto';
export type Query = (
  sql: string,
  params?: unknown[],
) => Promise<Record<string, any>[]>;
export function connect(url: string): Query {
  const db = neon(url);
  return async (sql, params = []) =>
    db.query(sql, params) as Promise<Record<string, any>[]>;
}
export function identify(secret: string, code: string) {
  if (!secret || secret.length < 32) throw Error('Missing HMAC key');
  return createHmac('sha256', secret)
    .update(code.trim().toUpperCase())
    .digest('hex');
}
