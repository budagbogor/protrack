import { attachDatabasePool } from "@neon/functions";
import { createRealtime, rawSql } from "@neon/realtime/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
const dbName = (() => {
  try {
    return new URL(databaseUrl || "postgres://localhost/neondb").pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
})();

const pool = new Pool({ connectionString: databaseUrl, max: 5 });
attachDatabasePool(pool);

const jwks = process.env.NEON_AUTH_JWKS_URL
  ? createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL))
  : null;

const realtime = process.env.NEON_REALTIME_SECRET
  ? createRealtime({ secret: process.env.NEON_REALTIME_SECRET, db: dbName })
  : null;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

async function verifyUser(req: Request): Promise<string | null> {
  if (!jwks) return null;
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, jwks);
    return typeof payload.sub === "string" && payload.sub.length > 0 ? payload.sub : null;
  } catch {
    return null;
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "GET" && (path === "/" || path === "/health")) {
    try {
      const result = await pool.query("SELECT 1 AS ok, current_database() AS db, now() AS ts");
      return json({
        ok: true,
        service: "protrackapi",
        db: result.rows[0]?.db ?? dbName,
        timestamp: result.rows[0]?.ts,
        authConfigured: Boolean(jwks),
        realtimeConfigured: Boolean(realtime),
      });
    } catch (err) {
      return json({ ok: false, error: err instanceof Error ? err.message : "Database error" }, 500);
    }
  }

  const userId = await verifyUser(req);
  if (!userId) {
    return json({ error: "Unauthorized: valid Neon Auth Bearer token required." }, 401);
  }

  if (req.method === "GET" && path === "/projects") {
    const [projRes, taskRes] = await Promise.all([
      pool.query(
        "SELECT id, config, departments, team_members, notifications, simulated_date, created_at, updated_at FROM projects WHERE user_id = $1 ORDER BY updated_at DESC",
        [userId]
      ),
      pool.query(
        "SELECT project_id, id, data FROM tasks WHERE user_id = $1 ORDER BY updated_at ASC",
        [userId]
      ),
    ]);
    const tasksByProject = new Map<string, unknown[]>();
    for (const row of taskRes.rows) {
      const list = tasksByProject.get(row.project_id) ?? [];
      list.push(row.data);
      tasksByProject.set(row.project_id, list);
    }
    const projects = projRes.rows.map((p) => ({
      id: p.id,
      config: p.config,
      departments: Array.isArray(p.departments) ? p.departments : [],
      teamMembers: Array.isArray(p.team_members) ? p.team_members : [],
      notifications: Array.isArray(p.notifications) ? p.notifications : [],
      simulatedDate: p.simulated_date,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      tasks: tasksByProject.get(p.id) ?? [],
    }));
    return json({ projects });
  }

  if (req.method === "POST" && path === "/realtime/live") {
    if (!realtime) {
      return json({ error: "Realtime secret not configured." }, 503);
    }
    const body = (await req.json().catch(() => ({}))) as { target?: string };
    const target = body.target === "projects" ? "projects" : "tasks";
    const query =
      target === "projects"
        ? rawSql<{
            id: string;
            config: unknown;
            departments: unknown;
            simulated_date: string;
            updated_at: string;
          }>(
            "SELECT id, config, departments, simulated_date, updated_at FROM projects WHERE user_id = $1 ORDER BY updated_at DESC",
            [userId]
          )
        : rawSql<{
            pk: string;
            project_id: string;
            id: string;
            title: string;
            data: unknown;
            updated_at: string;
          }>(
            "SELECT pk, project_id, id, title, data, updated_at FROM tasks WHERE user_id = $1 ORDER BY updated_at ASC",
            [userId]
          );
    const sealed = await realtime.seal({ query });
    return json(sealed);
  }

  return json({ error: "Not found" }, 404);
}
