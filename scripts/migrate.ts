import dotenv from "dotenv";
import { Pool } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config();

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL in .env.local");
  process.exit(1);
}

const pool = new Pool({ connectionString });

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        config JSONB NOT NULL,
        departments JSONB NOT NULL DEFAULT '[]'::jsonb,
        team_members JSONB NOT NULL DEFAULT '[]'::jsonb,
        notifications JSONB NOT NULL DEFAULT '[]'::jsonb,
        simulated_date TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      ALTER TABLE projects
        ADD COLUMN IF NOT EXISTS team_members JSONB NOT NULL DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS notifications JSONB NOT NULL DEFAULT '[]'::jsonb;

      CREATE INDEX IF NOT EXISTS projects_user_id_idx ON projects (user_id);

      CREATE TABLE IF NOT EXISTS tasks (
        pk TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        id TEXT NOT NULL,
        title TEXT NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS tasks_user_project_idx ON tasks (user_id, project_id);

      CREATE TABLE IF NOT EXISTS email_dispatch_logs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        project_title TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        recipient_email TEXT NOT NULL,
        department TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL,
        urgency TEXT NOT NULL DEFAULT 'Sedang',
        task_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        fingerprint TEXT NOT NULL,
        trigger_mode TEXT NOT NULL,
        status TEXT NOT NULL,
        provider_message_id TEXT,
        error_message TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS email_dispatch_logs_project_idx
        ON email_dispatch_logs (project_id, created_at DESC);

      CREATE INDEX IF NOT EXISTS email_dispatch_logs_fingerprint_idx
        ON email_dispatch_logs (fingerprint, created_at DESC);

      CREATE TABLE IF NOT EXISTS whatsapp_dispatch_logs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        project_title TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        recipient_target TEXT NOT NULL,
        target_type TEXT NOT NULL DEFAULT 'personal',
        department TEXT NOT NULL DEFAULT '',
        urgency TEXT NOT NULL DEFAULT 'Sedang',
        task_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        fingerprint TEXT NOT NULL,
        trigger_mode TEXT NOT NULL,
        status TEXT NOT NULL,
        provider_message_id TEXT,
        error_message TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS wa_dispatch_logs_project_idx
        ON whatsapp_dispatch_logs (project_id, created_at DESC);

      CREATE INDEX IF NOT EXISTS wa_dispatch_logs_fingerprint_idx
        ON whatsapp_dispatch_logs (fingerprint, created_at DESC);

      CREATE TABLE IF NOT EXISTS agent_task_snapshots (
        pk TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        pic TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'Not Started',
        deadline TEXT NOT NULL DEFAULT '',
        stagnant_days INTEGER NOT NULL DEFAULT 0,
        reminder_count INTEGER NOT NULL DEFAULT 0,
        last_progress_change_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_reminded_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS agent_snapshots_project_idx
        ON agent_task_snapshots (project_id);

      CREATE TABLE IF NOT EXISTS app_vault_settings (
        key TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS app_users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        department TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL,
        must_change_password BOOLEAN NOT NULL DEFAULT true,
        is_active BOOLEAN NOT NULL DEFAULT true,
        token_version INTEGER NOT NULL DEFAULT 1,
        created_by TEXT,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS app_users_email_idx ON app_users (lower(email));
    `);
    console.log(
      "Migration completed: projects, tasks, email_dispatch_logs, whatsapp_dispatch_logs, agent_task_snapshots, app_vault_settings & app_users tables ready (RLS disabled for Realtime compatibility)."
    );
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
