import { randomUUID } from "node:crypto";
import { saveWorld, schema, worldToRows } from "@stable/db";
import { generateWorld } from "@stable/sim";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "../src/auth";
import { withDb } from "../src/db";
import { getEnv } from "../src/env";
import { jsonBody, route } from "../src/http";

/**
 * /api/worlds
 *   GET   the caller's worlds (id, name, seed, current_date, created_at)
 *   POST  { seed?, name? } → generate a world, save it, return { world_id, seed, counts }
 *
 * Both require a Supabase JWT. The database connection bypasses RLS, so the
 * user id from the token is applied explicitly on every query.
 */

/** Vercel function settings. A 1,500-horse world writes in ~1.5 s; 60 s is headroom. */
export const config = { maxDuration: 60 };

const CreateWorldBody = z.strictObject({
  seed: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(80).optional(),
});

export default route({
  GET: async (req: VercelRequest, res: VercelResponse) => {
    const env = getEnv();
    const user = await requireUser(req, env);
    const worlds = await withDb(env, (db) =>
      db
        .select({
          id: schema.world.id,
          name: schema.world.name,
          seed: schema.world.seed,
          current_date: schema.world.current_date,
          created_at: schema.world.created_at,
        })
        .from(schema.world)
        .where(eq(schema.world.user_id, user.id))
        .orderBy(desc(schema.world.created_at)),
    );
    res.status(200).json({ worlds });
  },

  POST: async (req: VercelRequest, res: VercelResponse) => {
    const env = getEnv();
    const user = await requireUser(req, env);
    const body = CreateWorldBody.parse(jsonBody(req));

    const seed = body.seed ?? randomUUID().slice(0, 8);
    const world = generateWorld(seed, { id: randomUUID() });
    const rows = worldToRows(world, { user_id: user.id, name: body.name ?? `Season ${seed}` });

    const t0 = performance.now();
    await withDb(env, (db) => saveWorld(db, rows));
    const write_ms = Math.round(performance.now() - t0);

    res.status(201).json({
      world_id: world.id,
      seed,
      name: rows.world.name,
      counts: {
        tracks: rows.tracks.length,
        stables: rows.stables.length,
        people: rows.people.length,
        horses: rows.horses.length,
        fixtures: rows.fixtures.length,
        races: rows.races.length,
      },
      write_ms,
    });
  },
});
