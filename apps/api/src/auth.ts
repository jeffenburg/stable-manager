import { createClient } from "@supabase/supabase-js";
import type { VercelRequest } from "@vercel/node";
import type { Env } from "./env";
import { HttpError } from "./http";

export interface AuthedUser {
  id: string;
  email: string | null;
}

/**
 * Require `Authorization: Bearer <Supabase JWT>` and verify it by asking
 * Supabase Auth (auth.getUser) with the publishable key. Anything missing,
 * malformed, expired or revoked is a 401. The user id is auth.users.id, the
 * same value RLS compares with auth.uid().
 */
export async function requireUser(req: VercelRequest, env: Env): Promise<AuthedUser> {
  const header = req.headers.authorization;
  const token =
    typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new HttpError(401, "Missing bearer token");

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Invalid or expired token");

  return { id: data.user.id, email: data.user.email ?? null };
}
