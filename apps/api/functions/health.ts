import type { VercelRequest, VercelResponse } from "@vercel/node";
import { route } from "../src/http";

/** Vercel function settings (Node runtime by default; never set runtime: "edge"). */
export const config = { maxDuration: 60 };

export const API_VERSION = "0.0.1";

/** GET /api/health → { ok, version, time }. No auth, no database. */
export default route({
  GET: (_req: VercelRequest, res: VercelResponse) => {
    const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
    res.status(200).json({
      ok: true,
      version: sha ? `${API_VERSION}+${sha}` : API_VERSION,
      time: new Date().toISOString(),
    });
  },
});
