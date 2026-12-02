import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export interface CreateDbOptions {
  /** Connections in the pool. Serverless functions want 1. */
  max?: number;
  /** Seconds before an idle connection is closed. */
  idle_timeout?: number;
}

/**
 * Open a Drizzle handle over postgres-js.
 *
 * `prepare: false` is required by the Supavisor transaction-mode pooler
 * (port 6543), which cannot hold prepared statements across transactions.
 * The direct connection (port 5432) tolerates it too, so it is always on.
 *
 * Callers own the lifetime: one handle per function invocation, `close()`
 * when done.
 */
export function createDb(url: string, options: CreateDbOptions = {}) {
  const client = postgres(url, {
    prepare: false,
    max: options.max ?? 1,
    idle_timeout: options.idle_timeout ?? 20,
    connect_timeout: 10,
  });
  const db = drizzle(client, { schema });
  return {
    db,
    /** Closes every connection in the pool; pending queries get 5 seconds. */
    close: () => client.end({ timeout: 5 }),
  };
}

export type Db = ReturnType<typeof createDb>["db"];
