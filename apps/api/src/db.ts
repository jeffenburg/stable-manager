import { createDb } from "@stable/db";
import type { Env } from "./env";

/**
 * One database handle per function invocation, closed when the work is done.
 * The connection is the service-role path (DATABASE_URL, the postgres role
 * through the transaction pooler), which bypasses RLS; every query must
 * therefore filter by the authenticated user itself.
 */
export async function withDb<T>(
  env: Env,
  work: (db: ReturnType<typeof createDb>["db"]) => Promise<T>,
): Promise<T> {
  const { db, close } = createDb(env.DATABASE_URL, { max: 1 });
  try {
    return await work(db);
  } finally {
    await close();
  }
}
