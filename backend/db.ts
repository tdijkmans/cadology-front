import { neon } from '@neondatabase/serverless';
export type Query = (
  sql: string,
  params?: unknown[],
) => Promise<Record<string, any>[]>;
export function connect(url: string): Query {
  const db = neon(url);
  return async (sql, params = []) =>
    db.query(sql, params) as Promise<Record<string, any>[]>;
}
// Keep unknown members in place. Otherwise an unknown-only group could
// become the unfiltered leaderboard, or a friend's position could shift.
export async function transponderIds(
  db: Query,
  codes: string[],
): Promise<string[]> {
  if (!codes.length) return [];
  const rows = await db(
    `SELECT coalesce(cadology.lookup_transponder(code),0)::text AS id
 FROM unnest($1::text[]) WITH ORDINALITY AS input(code,ord) ORDER BY ord`,
    [codes],
  );
  return rows.map((row) => row.id);
}
