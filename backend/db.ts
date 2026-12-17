import { neon } from '@neondatabase/serverless';
import { createHash } from 'node:crypto';
export type Query = (
  sql: string,
  params?: unknown[],
) => Promise<Record<string, any>[]>;
export function connect(url: string): Query {
  const db = neon(url);
  return async (sql, params = []) =>
    db.query(sql, params) as Promise<Record<string, any>[]>;
}
// Fingerprint locally for matching. Only the import separately stores the source code.
export async function identify(db: Query, codes: string[]): Promise<string[]> {
  if (!codes.length) return [];
  const fingerprints = codes.map((code) =>
    createHash('sha256').update(code.trim().toUpperCase()).digest('hex'),
  );
  const rows = await db(
    `SELECT cadology_private.identify(fingerprint) AS hash
 FROM unnest($1::text[]) WITH ORDINALITY AS input(fingerprint,ord) ORDER BY ord`,
    [fingerprints],
  );
  if (rows.length !== codes.length || rows.some((row) => !row.hash))
    throw Error('Missing identities');
  return rows.map((row) => row.hash);
}
