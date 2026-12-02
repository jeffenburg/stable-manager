import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ZodError } from "zod";

/** An error with an HTTP status, thrown from handlers and turned into JSON. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function methodNotAllowed(res: VercelResponse, allowed: string[]): void {
  res.setHeader("Allow", allowed.join(", "));
  res.status(405).json({ error: "Method not allowed", allowed });
}

/** Parsed JSON body, whether Vercel already parsed it or handed us a string. */
export function jsonBody(req: VercelRequest): unknown {
  const body: unknown = req.body;
  if (body === undefined || body === null || body === "") return {};
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as unknown;
    } catch {
      throw new HttpError(400, "Body is not valid JSON");
    }
  }
  return body;
}

/** Map any thrown value to a JSON error response. Server errors are logged, not leaked. */
export function sendError(res: VercelResponse, error: unknown): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, details: error.details ?? null });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", details: error.issues });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
}

/**
 * Wrap a handler: catches everything, rejects Edge-style misconfiguration by
 * construction (this is a Node function), and guarantees one JSON response.
 */
export function route(
  handlers: Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>>,
): Handler {
  const allowed = Object.keys(handlers);
  return async (req, res) => {
    try {
      const handler = handlers[(req.method ?? "GET") as keyof typeof handlers];
      if (!handler) return methodNotAllowed(res, allowed);
      await handler(req, res);
    } catch (error) {
      sendError(res, error);
    }
  };
}

export type Handler = (req: VercelRequest, res: VercelResponse) => Promise<void> | void;
