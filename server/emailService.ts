import crypto from "crypto";
import { getNeonPool } from "./neonRoutes.js";

export type EmailTriggerMode = "manual" | "batch" | "autopilot" | "test";
export type EmailDeliveryStatus = "sent" | "failed" | "skipped";

export interface PublicEmailConfigStatus {
  configured: boolean;
  provider: "resend";
  fromName: string;
  fromAddress: string;
  isSandboxSender: boolean;
  managerEmailConfigured: boolean;
  managerEmailMasked: string | null;
  autopilotEnabled: boolean;
  autopilotSendHour: number;
  autopilotIntervalMinutes: number;
  cronSecretConfigured: boolean;
}

export interface EmailDispatchLogRow {
  id: string;
  projectId: string;
  projectTitle: string;
  recipientName: string;
  recipientEmail: string;
  department: string;
  subject: string;
  urgency: string;
  taskIds: string[];
  fingerprint: string;
  triggerMode: EmailTriggerMode;
  status: EmailDeliveryStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
let _tableEnsured = false;
const _memoryLogs: EmailDispatchLogRow[] = [];
const _memorySentFingerprints = new Set<string>();

export function isValidEmail(raw: string): boolean {
  const email = raw.trim();
  return email.length > 4 && email.length <= 254 && EMAIL_RE.test(email);
}

export function escapeHtml(input: string): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function maskEmail(raw: string): string | null {
  const trimmed = raw.trim();
  if (!isValidEmail(trimmed)) return null;
  const [local, domain] = trimmed.split("@");
  if (!local || !domain) return null;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function getEmailConfigStatus(): PublicEmailConfigStatus {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromName = (process.env.EMAIL_FROM_NAME || "LaunchTrack AI Manager").trim() || "LaunchTrack AI Manager";
  const fromAddress = (process.env.EMAIL_FROM_ADDRESS || "onboarding@resend.dev").trim() || "onboarding@resend.dev";
  const managerEmail = (process.env.MANAGER_EMAIL || "").trim();
  const autopilotEnabled = String(process.env.AUTOPILOT_ENABLED || "").toLowerCase() === "true";
  const rawHour = Number(process.env.AUTOPILOT_SEND_HOUR ?? 8);
  const autopilotSendHour = Number.isFinite(rawHour) ? Math.min(23, Math.max(0, Math.floor(rawHour))) : 8;
  const rawInterval = Number(process.env.AUTOPILOT_CHECK_INTERVAL_MINUTES ?? 60);
  const autopilotIntervalMinutes = Number.isFinite(rawInterval)
    ? Math.max(15, Math.min(1440, Math.floor(rawInterval)))
    : 60;
  const cronSecret = (process.env.CRON_SECRET || "").trim();

  return {
    configured: Boolean(apiKey),
    provider: "resend",
    fromName,
    fromAddress,
    isSandboxSender: fromAddress.toLowerCase().endsWith("@resend.dev"),
    managerEmailConfigured: isValidEmail(managerEmail),
    managerEmailMasked: maskEmail(managerEmail),
    autopilotEnabled,
    autopilotSendHour,
    autopilotIntervalMinutes,
    cronSecretConfigured: Boolean(cronSecret),
  };
}

export function getManagerEmail(): string | null {
  const raw = (process.env.MANAGER_EMAIL || "").trim();
  return isValidEmail(raw) ? raw : null;
}

export function computeEmailFingerprint(input: {
  projectId: string;
  recipientEmail: string;
  urgency: string;
  taskIds: string[];
  dateIso: string;
  scopeTag?: string;
}): string {
  const sortedIds = [...new Set(input.taskIds.map((id) => id.trim()).filter(Boolean))].sort();
  const canonical = [
    input.projectId.trim(),
    input.recipientEmail.trim().toLowerCase(),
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

export function buildProfessionalEmailHtml(params: {
  projectTitle: string;
  recipientName: string;
  department?: string;
  urgency: "Tinggi" | "Sedang" | "Rendah" | "Info";
  title: string;
  message: string;
  taskIds?: string[];
  isDigest?: boolean;
}): string {
  const safeProjectTitle = escapeHtml(params.projectTitle || "LaunchTrack");
  const safeRecipient = escapeHtml(params.recipientName || "Tim");
  const safeDept = params.department ? escapeHtml(params.department) : "";
  const safeTitle = escapeHtml(params.title || "Pengingat Proyek");
  const safeBodyHtml = escapeHtml(params.message || "").replace(/\r?\n/g, "<br/>");
  const appUrl = getSafeAppUrl();

  const urgencyPalette: Record<
    "Tinggi" | "Sedang" | "Rendah" | "Info",
    { bg: string; border: string; text: string; label: string }
  > = {
    Tinggi: { bg: "#FEF2F2", border: "#FECACA", text: "#B91C1C", label: "PRIORITAS TINGGI" },
    Sedang: { bg: "#FFFBEB", border: "#FDE68A", text: "#B45309", label: "PERLU PERHATIAN" },
    Rendah: { bg: "#EFF6FF", border: "#BFDBFE", text: "#1D4ED8", label: "PENGINGAT" },
    Info: { bg: "#F1F5F9", border: "#CBD5E1", text: "#334155", label: params.isDigest ? "RINGKASAN HARIAN" : "INFORMASI" },
  };
  const badge = urgencyPalette[params.urgency] || urgencyPalette.Sedang;

  const taskIdsHtml =
    Array.isArray(params.taskIds) && params.taskIds.length > 0
      ? `<div style="margin-top:16px;padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
          <div style="font-size:11px;font-weight:700;color:#475569;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:6px;">
            Aktivitas Terkait (${params.taskIds.length})
          </div>
          <div style="font-size:12px;color:#0F172A;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
            ${params.taskIds.map((id) => escapeHtml(id)).join(" &middot; ")}
          </div>
        </div>`
      : "";

  const ctaHtml = appUrl
    ? `<div style="margin-top:22px;">
        <a href="${escapeHtml(appUrl)}" target="_blank" rel="noopener noreferrer"
           style="display:inline-block;padding:10px 18px;background:#2563EB;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:8px;">
          Buka LaunchTrack &amp; Perbarui Progres
        </a>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background:#F1F5F9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#0F172A;padding:18px 24px;">
              <div style="font-size:15px;font-weight:700;color:#FFFFFF;letter-spacing:0.01em;">
                LaunchTrack <span style="font-weight:400;color:#94A3B8;">| AI Project Manager</span>
              </div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:3px;">
                Proyek: ${safeProjectTitle}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <div style="margin-bottom:14px;">
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:${badge.bg};border:1px solid ${badge.border};color:${badge.text};letter-spacing:0.03em;">
                  ${badge.label}
                </span>
              </div>
              <h1 style="margin:0 0 8px 0;font-size:18px;line-height:1.35;color:#0F172A;">
                ${safeTitle}
              </h1>
              <p style="margin:0 0 16px 0;font-size:13px;color:#475569;">
                Kepada Yth. <strong style="color:#0F172A;">${safeRecipient}</strong>${safeDept ? ` (${safeDept})` : ""}
              </p>
              <div style="padding:16px;background:#F8FAFC;border-left:3px solid #2563EB;border-radius:6px;font-size:13.5px;line-height:1.65;color:#1E293B;">
                ${safeBodyHtml}
              </div>
              ${taskIdsHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:14px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;line-height:1.5;">
              Email ini dikirim secara otomatis oleh LaunchTrack AI Project Manager melalui Resend.
              Mohon perbarui status progres atau catatan kendala langsung di dashboard agar pemantauan tim selalu akurat.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function ensureEmailLogsTable(): Promise<void> {
  if (_tableEnsured) return;
  const pool = getNeonPool();
  if (!pool) return;
  try {
    await pool.query(`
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
    `);
    _tableEnsured = true;
  } catch (err) {
    console.error("[EmailLogs] Failed to ensure table:", err instanceof Error ? err.message : err);
  }
}

export async function hasSentFingerprint(fingerprint: string): Promise<boolean> {
  if (_memorySentFingerprints.has(fingerprint)) return true;
  const pool = getNeonPool();
  if (!pool) return false;
  try {
    await ensureEmailLogsTable();
    const res = await pool.query(
      "SELECT 1 FROM email_dispatch_logs WHERE fingerprint = $1 AND status = 'sent' LIMIT 1",
      [fingerprint]
    );
    return (res.rowCount ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function recordEmailDispatchLog(entry: {
  projectId: string;
  projectTitle: string;
  recipientName: string;
  recipientEmail: string;
  department?: string;
  subject: string;
  urgency: string;
  taskIds?: string[];
  fingerprint: string;
  triggerMode: EmailTriggerMode;
  status: EmailDeliveryStatus;
  providerMessageId?: string | null;
  errorMessage?: string | null;
}): Promise<EmailDispatchLogRow> {
  const row: EmailDispatchLogRow = {
    id: `eml-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
    projectId: entry.projectId,
    projectTitle: entry.projectTitle,
    recipientName: entry.recipientName,
    recipientEmail: entry.recipientEmail,
    department: entry.department || "",
    subject: entry.subject,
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
    _memorySentFingerprints.add(row.fingerprint);
  }
  _memoryLogs.unshift(row);
  if (_memoryLogs.length > 100) _memoryLogs.length = 100;

  const pool = getNeonPool();
  if (pool) {
    try {
      await ensureEmailLogsTable();
      await pool.query(
        `INSERT INTO email_dispatch_logs (
          id, project_id, project_title, recipient_name, recipient_email,
          department, subject, urgency, task_ids, fingerprint,
          trigger_mode, status, provider_message_id, error_message, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15::timestamptz)`,
        [
          row.id,
          row.projectId,
          row.projectTitle,
          row.recipientName,
          row.recipientEmail,
          row.department,
          row.subject,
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
      console.error("[EmailLogs] Failed to persist log:", err instanceof Error ? err.message : err);
    }
  }
  return row;
}

export async function getRecentEmailLogs(limit = 20): Promise<EmailDispatchLogRow[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const pool = getNeonPool();
  if (!pool) return _memoryLogs.slice(0, safeLimit);
  try {
    await ensureEmailLogsTable();
    const res = await pool.query(
      `SELECT id, project_id, project_title, recipient_name, recipient_email,
              department, subject, urgency, task_ids, fingerprint,
              trigger_mode, status, provider_message_id, error_message, created_at
       FROM email_dispatch_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      projectId: String(r.project_id),
      projectTitle: String(r.project_title),
      recipientName: String(r.recipient_name),
      recipientEmail: String(r.recipient_email),
      department: String(r.department || ""),
      subject: String(r.subject),
      urgency: String(r.urgency || "Sedang"),
      taskIds: Array.isArray(r.task_ids) ? r.task_ids.map(String) : [],
      fingerprint: String(r.fingerprint),
      triggerMode: r.trigger_mode as EmailTriggerMode,
      status: r.status as EmailDeliveryStatus,
      providerMessageId: r.provider_message_id ? String(r.provider_message_id) : null,
      errorMessage: r.error_message ? String(r.error_message) : null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  } catch (err) {
    console.error("[EmailLogs] Failed to read logs:", err instanceof Error ? err.message : err);
    return _memoryLogs.slice(0, safeLimit);
  }
}

export async function sendResendEmail(params: {
  to: string;
  cc?: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string; statusCode?: number }> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 400,
      error: "RESEND_API_KEY belum diisi di file .env. Masukkan API Key Resend lalu restart server.",
    };
  }

  const toEmail = params.to.trim();
  if (!isValidEmail(toEmail)) {
    return {
      ok: false,
      statusCode: 400,
      error: `Alamat email tujuan tidak valid: "${toEmail}".`,
    };
  }

  const fromName = (process.env.EMAIL_FROM_NAME || "LaunchTrack AI Manager").trim().replace(/[<>"]/g, "");
  const fromAddress = (process.env.EMAIL_FROM_ADDRESS || "onboarding@resend.dev").trim();
  const fromHeader = fromName ? `${fromName} <${fromAddress}>` : fromAddress;

  const payload: Record<string, unknown> = {
    from: fromHeader,
    to: [toEmail],
    subject: params.subject.trim().slice(0, 220),
    text: params.text,
    html: params.html,
  };
  if (Array.isArray(params.cc)) {
    const validCc = params.cc.map((c) => c.trim()).filter(isValidEmail);
    if (validCc.length > 0) payload.cc = validCc;
  }
  if (params.replyTo && isValidEmail(params.replyTo)) {
    payload.reply_to = params.replyTo.trim();
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!response.ok) {
      const rawMsg = String(data.message || data.name || `HTTP ${response.status}`);
      const lower = rawMsg.toLowerCase();
      if (response.status === 401 || lower.includes("invalid") && lower.includes("key")) {
        return {
          ok: false,
          statusCode: 401,
          error: "API Key Resend tidak valid atau sudah dicabut. Periksa RESEND_API_KEY di file .env.",
        };
      }
      if (
        response.status === 403 ||
        lower.includes("testing emails") ||
        lower.includes("verify a domain") ||
        lower.includes("domain is not verified")
      ) {
        return {
          ok: false,
          statusCode: 403,
          error:
            "Resend menolak pengiriman: pengirim sandbox (onboarding@resend.dev) hanya boleh mengirim ke alamat email akun Resend Anda. Untuk kirim ke semua email PIC, verifikasi domain Anda di dashboard Resend lalu ubah EMAIL_FROM_ADDRESS di .env.",
        };
      }
      if (response.status === 429) {
        return {
          ok: false,
          statusCode: 429,
          error: "Kuota pengiriman sementara Resend penuh (429). Silakan tunggu sebentar lalu coba lagi.",
        };
      }
      return {
        ok: false,
        statusCode: response.status,
        error: `Gagal mengirim email via Resend: ${rawMsg.slice(0, 200)}`,
      };
    }

    return {
      ok: true,
      messageId: data.id || undefined,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      statusCode: 502,
      error: `Koneksi ke server Resend gagal: ${msg.slice(0, 180)}`,
    };
  }
}
