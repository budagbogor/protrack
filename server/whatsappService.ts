import crypto from "crypto";
import { resolveWhatsappRuntimeConfig } from "./messagingVault.js";
import { getNeonPool } from "./neonRoutes.js";

export type WhatsappTriggerMode = "manual" | "batch" | "autopilot" | "test";
export type WhatsappDeliveryStatus = "sent" | "failed" | "skipped";
export type WhatsappTargetType = "personal" | "group";

export interface PublicWhatsappConfigStatus {
  configured: boolean;
  provider: "fonnte";
  countryCode: string;
  defaultGroupConfigured: boolean;
  defaultGroupMasked: string | null;
  source?: "vault" | "env" | "none";
  keyFingerprint?: string | null;
  keyLength?: number;
}

export interface WhatsappDispatchLogRow {
  id: string;
  projectId: string;
  projectTitle: string;
  recipientName: string;
  recipientTarget: string;
  targetType: WhatsappTargetType;
  department: string;
  urgency: string;
  taskIds: string[];
  fingerprint: string;
  triggerMode: WhatsappTriggerMode;
  status: WhatsappDeliveryStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

let _waTableEnsured = false;
const _memoryWaLogs: WhatsappDispatchLogRow[] = [];
const _memoryWaSentFingerprints = new Set<string>();

function getCountryCode(): string {
  return resolveWhatsappRuntimeConfig().countryCode;
}

function maskGroupId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.endsWith("@g.us")) return null;
  const idPart = trimmed.slice(0, -5);
  if (idPart.length < 6) return trimmed;
  return `${idPart.slice(0, 6)}***@g.us`;
}

export function getDefaultWhatsappGroupId(): string | null {
  const raw = resolveWhatsappRuntimeConfig().defaultGroupId;
  if (!raw || !raw.endsWith("@g.us")) return null;
  return raw;
}

export function getWhatsappConfigStatus(): PublicWhatsappConfigStatus {
  const cfg = resolveWhatsappRuntimeConfig();
  const groupId = getDefaultWhatsappGroupId();
  return {
    configured: Boolean(cfg.token),
    provider: "fonnte",
    countryCode: cfg.countryCode,
    defaultGroupConfigured: Boolean(groupId),
    defaultGroupMasked: groupId ? maskGroupId(groupId) : null,
    source: cfg.source,
    keyFingerprint: cfg.keyFingerprint,
    keyLength: cfg.keyLength,
  };
}

export function normalizeWhatsappTarget(
  raw: string,
  countryCode?: string
): { ok: boolean; target: string; targetType: WhatsappTargetType } {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { ok: false, target: "", targetType: "personal" };
  }
  if (trimmed.toLowerCase().endsWith("@g.us")) {
    const idPart = trimmed.slice(0, -5).replace(/[^0-9-]/g, "");
    if (idPart.length < 6 || idPart.length > 40) {
      return { ok: false, target: "", targetType: "group" };
    }
    return { ok: true, target: `${idPart}@g.us`, targetType: "group" };
  }
  const cc = (countryCode || getCountryCode()).replace(/[^0-9]/g, "") || "62";
  let digits = trimmed.replace(/[^0-9]/g, "");
  if (digits.startsWith("0")) {
    digits = `${cc}${digits.slice(1)}`;
  }
  if (digits.length < 8 || digits.length > 16) {
    return { ok: false, target: "", targetType: "personal" };
  }
  return { ok: true, target: digits, targetType: "personal" };
}

export function computeWhatsappFingerprint(input: {
  projectId: string;
  recipientTarget: string;
  urgency: string;
  taskIds: string[];
  dateIso: string;
  scopeTag?: string;
}): string {
  const sortedIds = [...new Set(input.taskIds.map((id) => id.trim()).filter(Boolean))].sort();
  const canonical = [
    "wa",
    input.projectId.trim(),
    input.recipientTarget.trim().toLowerCase(),
    input.urgency.trim().toLowerCase(),
    input.dateIso.trim(),
    input.scopeTag || "pic",
    sortedIds.join(","),
  ].join("|");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function getSafeAppUrl(): string | null {
  const raw = (process.env.APP_URL || "").trim();
  if (!raw || raw === "MY_APP_URL") return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().replace(/\/+$/, "");
    }
    return null;
  } catch {
    return null;
  }
}

export function formatWhatsappReminderMessage(params: {
  projectTitle: string;
  recipientName: string;
  department?: string;
  urgency: string;
  title: string;
  message: string;
  taskIds?: string[];
  isGroupDigest?: boolean;
}): string {
  const appUrl = getSafeAppUrl();
  const urgencyLabel =
    params.urgency === "Tinggi" || params.urgency === "Kritis"
      ? "PRIORITAS TINGGI"
      : params.urgency === "Sedang" || params.urgency === "Perlu Perhatian"
      ? "PERLU PERHATIAN"
      : params.isGroupDigest
      ? "RINGKASAN HARIAN"
      : "PENGINGAT";

  const lines: string[] = [
    `*[LaunchTrack] ${urgencyLabel}*`,
    `Proyek: *${params.projectTitle || "LaunchTrack"}*`,
    params.isGroupDigest
      ? `Kepada: *Seluruh Tim*`
      : `Kepada: *${params.recipientName}*${params.department ? ` (${params.department})` : ""}`,
    `Topik: ${params.title}`,
    "",
    params.message.trim(),
  ];

  if (Array.isArray(params.taskIds) && params.taskIds.length > 0) {
    lines.push("", `Aktivitas terkait: ${params.taskIds.join(", ")}`);
  }
  if (appUrl) {
    lines.push("", `Dashboard: ${appUrl}`);
  }
  lines.push("", "_Pesan otomatis dari LaunchTrack AI Project Manager._");
  return lines.join("\n");
}

export async function ensureWhatsappLogsTable(): Promise<void> {
  if (_waTableEnsured) return;
  const pool = getNeonPool();
  if (!pool) return;
  try {
    await pool.query(`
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
    `);
    _waTableEnsured = true;
  } catch (err) {
    console.error("[WhatsAppLogs] Failed to ensure table:", err instanceof Error ? err.message : err);
  }
}

export async function hasSentWhatsappFingerprint(fingerprint: string): Promise<boolean> {
  if (_memoryWaSentFingerprints.has(fingerprint)) return true;
  const pool = getNeonPool();
  if (!pool) return false;
  try {
    await ensureWhatsappLogsTable();
    const res = await pool.query(
      "SELECT 1 FROM whatsapp_dispatch_logs WHERE fingerprint = $1 AND status = 'sent' LIMIT 1",
      [fingerprint]
    );
    return (res.rowCount ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function recordWhatsappDispatchLog(entry: {
  projectId: string;
  projectTitle: string;
  recipientName: string;
  recipientTarget: string;
  targetType: WhatsappTargetType;
  department?: string;
  urgency: string;
  taskIds?: string[];
  fingerprint: string;
  triggerMode: WhatsappTriggerMode;
  status: WhatsappDeliveryStatus;
  providerMessageId?: string | null;
  errorMessage?: string | null;
}): Promise<WhatsappDispatchLogRow> {
  const row: WhatsappDispatchLogRow = {
    id: `wa-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
    projectId: entry.projectId,
    projectTitle: entry.projectTitle,
    recipientName: entry.recipientName,
    recipientTarget: entry.recipientTarget,
    targetType: entry.targetType,
    department: entry.department || "",
    urgency: entry.urgency || "Sedang",
    taskIds: Array.isArray(entry.taskIds) ? entry.taskIds : [],
    fingerprint: entry.fingerprint,
    triggerMode: entry.triggerMode,
    status: entry.status,
    providerMessageId: entry.providerMessageId ?? null,
    errorMessage: entry.errorMessage ?? null,
    createdAt: new Date().toISOString(),
  };

  if (row.status === "sent") {
    _memoryWaSentFingerprints.add(row.fingerprint);
  }
  _memoryWaLogs.unshift(row);
  if (_memoryWaLogs.length > 100) _memoryWaLogs.length = 100;

  const pool = getNeonPool();
  if (pool) {
    try {
      await ensureWhatsappLogsTable();
      await pool.query(
        `INSERT INTO whatsapp_dispatch_logs (
          id, project_id, project_title, recipient_name, recipient_target,
          target_type, department, urgency, task_ids, fingerprint,
          trigger_mode, status, provider_message_id, error_message, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15::timestamptz)`,
        [
          row.id,
          row.projectId,
          row.projectTitle,
          row.recipientName,
          row.recipientTarget,
          row.targetType,
          row.department,
          row.urgency,
          JSON.stringify(row.taskIds),
          row.fingerprint,
          row.triggerMode,
          row.status,
          row.providerMessageId,
          row.errorMessage,
          row.createdAt,
        ]
      );
    } catch (err) {
      console.error("[WhatsAppLogs] Failed to persist log:", err instanceof Error ? err.message : err);
    }
  }
  return row;
}

export async function getRecentWhatsappLogs(limit = 20): Promise<WhatsappDispatchLogRow[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const pool = getNeonPool();
  if (!pool) return _memoryWaLogs.slice(0, safeLimit);
  try {
    await ensureWhatsappLogsTable();
    const res = await pool.query(
      `SELECT id, project_id, project_title, recipient_name, recipient_target,
              target_type, department, urgency, task_ids, fingerprint,
              trigger_mode, status, provider_message_id, error_message, created_at
       FROM whatsapp_dispatch_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      projectId: String(r.project_id),
      projectTitle: String(r.project_title),
      recipientName: String(r.recipient_name),
      recipientTarget: String(r.recipient_target),
      targetType: r.target_type === "group" ? "group" : "personal",
      department: String(r.department || ""),
      urgency: String(r.urgency || "Sedang"),
      taskIds: Array.isArray(r.task_ids) ? r.task_ids.map(String) : [],
      fingerprint: String(r.fingerprint),
      triggerMode: r.trigger_mode as WhatsappTriggerMode,
      status: r.status as WhatsappDeliveryStatus,
      providerMessageId: r.provider_message_id ? String(r.provider_message_id) : null,
      errorMessage: r.error_message ? String(r.error_message) : null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  } catch (err) {
    console.error("[WhatsAppLogs] Failed to read logs:", err instanceof Error ? err.message : err);
    return _memoryWaLogs.slice(0, safeLimit);
  }
}

export async function sendFonnteMessage(params: {
  target: string;
  message: string;
  delay?: string;
  overrideToken?: string;
  overrideCountryCode?: string;
}): Promise<{
  ok: boolean;
  messageId?: string;
  targetType?: WhatsappTargetType;
  normalizedTarget?: string;
  error?: string;
  statusCode?: number;
}> {
  const runtime = resolveWhatsappRuntimeConfig();
  const token = (params.overrideToken || "").trim() || runtime.token;
  if (!token) {
    return {
      ok: false,
      statusCode: 400,
      error: "FONNTE_TOKEN belum diatur. Buka menu Pengaturan -> Email & WhatsApp untuk memasukkan Token perangkat Fonnte.",
    };
  }

  const countryCode = (params.overrideCountryCode || "").replace(/[^0-9]/g, "") || runtime.countryCode;
  const normalized = normalizeWhatsappTarget(params.target, countryCode);
  if (!normalized.ok) {
    return {
      ok: false,
      statusCode: 400,
      error: `Nomor WhatsApp atau ID Grup tidak valid: "${params.target}". Gunakan format 62812... / 0812... atau ID Grup ...@g.us.`,
    };
  }

  const message = params.message.trim();
  if (!message) {
    return {
      ok: false,
      statusCode: 400,
      error: "Isi pesan WhatsApp wajib diisi.",
    };
  }

  const body = new URLSearchParams();
  body.set("target", normalized.target);
  body.set("message", message.slice(0, 4096));
  if (normalized.targetType === "personal") {
    body.set("countryCode", countryCode);
  }
  if (params.delay) {
    body.set("delay", params.delay);
  }

  try {
    const response = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: {
        Authorization: token,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(15_000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      status?: boolean;
      reason?: string;
      detail?: string;
      id?: Array<string | number> | string;
    };

    if (!response.ok || data.status === false) {
      const reason = String(data.reason || data.detail || `HTTP ${response.status}`);
      const lower = reason.toLowerCase();
      if (lower.includes("token") || response.status === 401) {
        return {
          ok: false,
          statusCode: 401,
          targetType: normalized.targetType,
          normalizedTarget: normalized.target,
          error: "FONNTE_TOKEN tidak valid atau tidak aktif. Periksa token perangkat di dashboard Fonnte.",
        };
      }
      if (lower.includes("disconnect") || lower.includes("not connected") || lower.includes("device")) {
        return {
          ok: false,
          statusCode: 400,
          targetType: normalized.targetType,
          normalizedTarget: normalized.target,
          error:
            "Perangkat WhatsApp di Fonnte belum terhubung. Buka dashboard Fonnte -> Device -> Connect lalu scan QR Code dari HP nomor bot Anda.",
        };
      }
      return {
        ok: false,
        statusCode: response.ok ? 400 : response.status,
        targetType: normalized.targetType,
        normalizedTarget: normalized.target,
        error: `Fonnte menolak pengiriman: ${reason.slice(0, 200)}`,
      };
    }

    const messageId = Array.isArray(data.id)
      ? data.id[0] !== undefined
        ? String(data.id[0])
        : undefined
      : typeof data.id === "string"
      ? data.id
      : undefined;

    return {
      ok: true,
      messageId,
      targetType: normalized.targetType,
      normalizedTarget: normalized.target,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      statusCode: 502,
      targetType: normalized.targetType,
      normalizedTarget: normalized.target,
      error: `Koneksi ke server Fonnte gagal: ${msg.slice(0, 180)}`,
    };
  }
}

export async function fetchFonnteGroups(overrideToken?: string): Promise<{
  ok: boolean;
  groups: Array<{ id: string; name: string }>;
  error?: string;
  statusCode?: number;
}> {
  const token = (overrideToken || "").trim() || resolveWhatsappRuntimeConfig().token;
  if (!token) {
    return {
      ok: false,
      statusCode: 400,
      groups: [],
      error: "FONNTE_TOKEN belum diatur. Masukkan Token perangkat di menu Pengaturan -> Email & WhatsApp.",
    };
  }

  try {
    // Best-effort refresh group cache on Fonnte side
    await fetch("https://api.fonnte.com/fetch-group", {
      method: "POST",
      headers: { Authorization: token },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);

    const response = await fetch("https://api.fonnte.com/get-whatsapp-group", {
      method: "POST",
      headers: { Authorization: token },
      signal: AbortSignal.timeout(15_000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      status?: boolean;
      reason?: string;
      data?: Array<{ id?: string; name?: string }>;
    };

    if (!response.ok || data.status === false) {
      return {
        ok: false,
        statusCode: response.ok ? 400 : response.status,
        groups: [],
        error: String(data.reason || `Gagal mengambil daftar grup WA (HTTP ${response.status}).`),
      };
    }

    const groups = Array.isArray(data.data)
      ? data.data
          .filter((g) => g && typeof g.id === "string" && g.id.trim())
          .map((g) => ({
            id: String(g.id).trim(),
            name: String(g.name || "Grup WhatsApp").trim(),
          }))
      : [];

    return { ok: true, groups };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      groups: [],
      error: `Koneksi ke Fonnte gagal: ${err instanceof Error ? err.message.slice(0, 160) : String(err)}`,
    };
  }
}
