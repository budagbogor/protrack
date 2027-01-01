import type { IncomingMessage, ServerResponse } from "http";
import { createApiApp } from "../server/createApp.js";

const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (req.url && !req.url.startsWith("/api")) {
      req.url = `/api${req.url.startsWith("/") ? "" : "/"}${req.url}`;
    }
    return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal serverless error";
    console.error("[Vercel API Handler Error]", message);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: message }));
  }
}
