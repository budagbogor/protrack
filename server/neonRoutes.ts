import { createRealtime, rawSql } from "@neon/realtime/server";
import { Router, Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { Pool } from "pg";

let _pool: Pool | null | undefined;
let _jwks: ReturnType<typeof createRemoteJWKSet> | null | undefined;
let _realtime: ReturnType<typeof createRealtime> | null | undefined;

function getDbName(): string {
  const databaseUrl = process.env.DATABASE_URL;
  try {
    return new URL(databaseUrl || "postgres://localhost/neondb").pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

export function getNeonPool(): Pool | null {
  if (_pool === undefined) {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl) {
      _pool = new Pool({
        connectionString: databaseUrl,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
      });
      _pool.on("error", (err) => {
        console.error("[Neon Pool] idle client error:", err.message);
      });
    } else {
      _pool = null;
    }
  }
  return _pool;
}

function getJwks() {
  if (_jwks === undefined) {
    const url = process.env.NEON_AUTH_JWKS_URL;
    _jwks = url ? createRemoteJWKSet(new URL(url)) : null;
  }
  return _jwks;
}

function getRealtime() {
  if (_realtime === undefined) {
    const secret = process.env.NEON_REALTIME_SECRET;
    _realtime = secret ? createRealtime({ secret, db: getDbName() }) : null;
  }
  return _realtime;
}

const DEFAULT_OWNER_ID = "workspace-default";

interface AuthRequest extends Request {
  userId?: string;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Resolves the workspace owner:
 * - Valid Bearer token -> private authenticated user workspace (payload.sub)
 * - Explicitly provided invalid Bearer token -> 401
 * - No Authorization header -> shared default workspace stored directly in Neon Postgres
 */
async function resolveOwnerId(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) {
    req.userId = DEFAULT_OWNER_ID;
    next();
    return;
  }
  const token = auth.slice(7).trim();
  if (!token) {
    req.userId = DEFAULT_OWNER_ID;
    next();
    return;
  }
  const jwks = getJwks();
  if (!jwks) {
    res.status(503).json({ error: "NEON_AUTH_JWKS_URL belum dikonfigurasi." });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, jwks);
    if (typeof payload.sub !== "string" || !payload.sub) {
      res.status(401).json({ error: "Token tidak valid." });
      return;
    }
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "Sesi tidak valid atau sudah kedaluwarsa." });
  }
}

export function createNeonRouter(): Router {
  const router = Router();

  router.get("/health", async (_req, res) => {
    const neonPool = getNeonPool();
    if (!neonPool) {
      res.status(503).json({ ok: false, error: "DATABASE_URL belum dikonfigurasi." });
      return;
    }
    try {
      const r = await neonPool.query("SELECT 1 AS ok, current_database() AS db, now() AS ts");
      res.json({
        ok: true,
        postgres: { db: r.rows[0]?.db ?? getDbName(), timestamp: r.rows[0]?.ts },
        auth: { configured: Boolean(getJwks()), baseUrlSet: Boolean(process.env.NEON_AUTH_BASE_URL) },
        realtime: { configured: Boolean(getRealtime()), urlSet: Boolean(process.env.NEON_REALTIME_URL) },
        functions: { hostSuffixSet: Boolean(process.env.NEON_FUNCTION_HOST_SUFFIX) },
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Database error" });
    }
  });

  router.get("/projects", resolveOwnerId, async (req: AuthRequest, res) => {
    const neonPool = getNeonPool();
    if (!neonPool) {
      res.status(503).json({ error: "Database belum tersedia." });
      return;
    }
    try {
      const userId = req.userId!;
      const [projRes, taskRes] = await Promise.all([
        neonPool.query(
          "SELECT id, config, departments, team_members, notifications, simulated_date, created_at, updated_at FROM projects WHERE user_id = $1 ORDER BY updated_at DESC",
          [userId]
        ),
        neonPool.query(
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
      res.json({
        ownerId: userId,
        projects: projRes.rows.map((p) => ({
          id: p.id,
          config: p.config,
          departments: Array.isArray(p.departments) ? p.departments : [],
          teamMembers: Array.isArray(p.team_members) ? p.team_members : [],
          notifications: Array.isArray(p.notifications) ? p.notifications : [],
          simulatedDate: p.simulated_date,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
          tasks: tasksByProject.get(p.id) ?? [],
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat proyek." });
    }
  });

  router.post("/projects/sync", resolveOwnerId, async (req: AuthRequest, res) => {
    const neonPool = getNeonPool();
    if (!neonPool) {
      res.status(503).json({ error: "Database belum tersedia." });
      return;
    }
    const userId = req.userId!;
    const body = req.body as {
      replaceAll?: boolean;
      projects?: Array<{
        id: string;
        config: unknown;
        departments: unknown;
        teamMembers?: unknown;
        notifications?: unknown;
        simulatedDate?: string;
        tasks: Array<{ id: string; title: string } & Record<string, unknown>>;
      }>;
    };
    const projects = Array.isArray(body?.projects) ? body.projects : [];
    const client = await neonPool.connect();
    try {
      await client.query("BEGIN");
      let lastTxId: string | null = null;
      const keepProjectIds: string[] = [];

      for (const proj of projects) {
        if (!proj || typeof proj.id !== "string" || !proj.id.trim()) continue;
        const projId = proj.id.trim();
        if (projId === "prj-placeholder") continue;

        const existingOwner = await client.query(
          "SELECT user_id FROM projects WHERE id = $1",
          [projId]
        );
        if (existingOwner.rows[0] && existingOwner.rows[0].user_id !== userId) {
          await client.query("ROLLBACK");
          res.status(409).json({
            error: `ID proyek "${projId}" sudah digunakan oleh akun lain.`,
          });
          return;
        }

        keepProjectIds.push(projId);

        const projRes = await client.query(
          `INSERT INTO projects (id, user_id, config, departments, team_members, notifications, simulated_date, updated_at)
           VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7, now())
           ON CONFLICT (id) DO UPDATE SET
             config = EXCLUDED.config,
             departments = EXCLUDED.departments,
             team_members = EXCLUDED.team_members,
             notifications = EXCLUDED.notifications,
             simulated_date = EXCLUDED.simulated_date,
             updated_at = now()
           WHERE projects.user_id = EXCLUDED.user_id
           RETURNING pg_current_xact_id()::text AS txid`,
          [
            projId,
            userId,
            JSON.stringify(proj.config ?? {}),
            JSON.stringify(Array.isArray(proj.departments) ? proj.departments : []),
            JSON.stringify(Array.isArray(proj.teamMembers) ? proj.teamMembers : []),
            JSON.stringify(Array.isArray(proj.notifications) ? proj.notifications : []),
            String(proj.simulatedDate || getTodayIso()),
          ]
        );
        if (projRes.rows[0]?.txid) {
          lastTxId = projRes.rows[0].txid;
        }

        const incomingTasks = Array.isArray(proj.tasks) ? proj.tasks : [];
        const dedupByPk = new Map<
          string,
          { pk: string; id: string; title: string; payload: string }
        >();
        for (const task of incomingTasks) {
          if (!task || typeof task.id !== "string") continue;
          const pk = `${projId}:${task.id}`;
          dedupByPk.set(pk, {
            pk,
            id: task.id,
            title: String(task.title || "Rencana Kerja"),
            payload: JSON.stringify(task),
          });
        }
        const batchRows = Array.from(dedupByPk.values());
        const keepPks = batchRows.map((r) => r.pk);

        if (batchRows.length > 0) {
          const taskRes = await client.query(
            `INSERT INTO tasks (pk, project_id, user_id, id, title, data, updated_at)
             SELECT u.pk, $1, $2, u.id, u.title, u.data, now()
             FROM UNNEST($3::text[], $4::text[], $5::text[], $6::jsonb[]) AS u(pk, id, title, data)
             ON CONFLICT (pk) DO UPDATE SET
               title = EXCLUDED.title,
               data = EXCLUDED.data,
               updated_at = now()
             WHERE tasks.user_id = EXCLUDED.user_id
             RETURNING pg_current_xact_id()::text AS txid`,
            [
              projId,
              userId,
              keepPks,
              batchRows.map((r) => r.id),
              batchRows.map((r) => r.title),
              batchRows.map((r) => r.payload),
            ]
          );
          if (taskRes.rows[0]?.txid) {
            lastTxId = taskRes.rows[0].txid;
          }
        }

        if (keepPks.length === 0) {
          await client.query("DELETE FROM tasks WHERE user_id = $1 AND project_id = $2", [
            userId,
            projId,
          ]);
        } else {
          await client.query(
            "DELETE FROM tasks WHERE user_id = $1 AND project_id = $2 AND NOT (pk = ANY($3::text[]))",
            [userId, projId, keepPks]
          );
        }
      }

      if (body?.replaceAll) {
        if (keepProjectIds.length === 0) {
          await client.query("DELETE FROM projects WHERE user_id = $1", [userId]);
        } else {
          await client.query(
            "DELETE FROM projects WHERE user_id = $1 AND NOT (id = ANY($2::text[]))",
            [userId, keepProjectIds]
          );
        }
      }

      await client.query("COMMIT");
      res.json({ ok: true, ownerId: userId, syncedProjects: keepProjectIds.length, txid: lastTxId });
    } catch (err) {
      await client.query("ROLLBACK");
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal sinkronisasi." });
    } finally {
      client.release();
    }
  });

  router.delete("/projects", resolveOwnerId, async (req: AuthRequest, res) => {
    const neonPool = getNeonPool();
    if (!neonPool) {
      res.status(503).json({ error: "Database belum tersedia." });
      return;
    }
    try {
      const r = await neonPool.query("DELETE FROM projects WHERE user_id = $1", [req.userId!]);
      res.json({ ok: true, ownerId: req.userId!, deletedCount: r.rowCount ?? 0 });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal menghapus semua proyek." });
    }
  });

  router.delete("/projects/:id", resolveOwnerId, async (req: AuthRequest, res) => {
    const neonPool = getNeonPool();
    if (!neonPool) {
      res.status(503).json({ error: "Database belum tersedia." });
      return;
    }
    try {
      const r = await neonPool.query(
        "DELETE FROM projects WHERE id = $1 AND user_id = $2 RETURNING id, pg_current_xact_id()::text AS txid",
        [req.params.id, req.userId!]
      );
      if (r.rowCount === 0) {
        res.status(404).json({ error: "Project tidak ditemukan." });
        return;
      }
      res.json({ ok: true, deletedId: r.rows[0].id, txid: r.rows[0].txid });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal menghapus." });
    }
  });

  router.post("/realtime/live", resolveOwnerId, async (req: AuthRequest, res) => {
    const realtime = getRealtime();
    if (!realtime) {
      res.status(503).json({ error: "NEON_REALTIME_SECRET belum dikonfigurasi." });
      return;
    }
    try {
      const userId = req.userId!;
      const target = req.body?.target === "projects" ? "projects" : "tasks";
      const query =
        target === "projects"
          ? rawSql<{
              id: string;
              config: unknown;
              departments: unknown;
              team_members: unknown;
              notifications: unknown;
              simulated_date: string;
              updated_at: string;
            }>(
              "SELECT id, config, departments, team_members, notifications, simulated_date, updated_at FROM projects WHERE user_id = $1 ORDER BY updated_at DESC",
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
      res.json(sealed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal membuat live query." });
    }
  });

  return router;
}
