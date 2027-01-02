import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { getNeonPool } from "./neonRoutes.js";

export interface EmailVaultRecord {
  apiKey?: string;
  fromName?: string;
  fromAddress?: string;
  managerEmail?: string;
  autopilotEnabled?: boolean;
  autopilotSendHour?: number;
  autopilotIntervalMinutes?: number;
  updatedAt?: string;
}

export interface WhatsappVaultRecord {
  token?: string;
  countryCode?: string;
  defaultGroupId?: string;
  updatedAt?: string;
}

interface MessagingVaultPayload {
  email?: EmailVaultRecord;
  whatsapp?: WhatsappVaultRecord;
}

export interface ResolvedEmailConfig {
  apiKey: string;
  fromName: string;
  fromAddress: string;
  managerEmail: string;
  autopilotEnabled: boolean;
  autopilotSendHour: number;
  autopilotIntervalMinutes: number;
  source: "vault" | "env" | "none";
  keyFingerprint: string | null;
  keyLength: number;
}

export interface ResolvedWhatsappConfig {
  token: string;
  countryCode: string;
  defaultGroupId: string;
  source: "vault" | "env" | "none";
  keyFingerprint: string | null;
  keyLength: number;
}

const VAULT_FILE = path.resolve(process.cwd(), ".launchtrack-msg-vault.enc");
const VAULT_DB_KEY = "messaging_credentials_vault";
const IS_SERVERLESS = Boolean(process.env.VERCEL);
const VAULT_CACHE_TTL_MS = 30_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let _cached: MessagingVaultPayload | null = null;
let _loadedAt = 0;
let _tableEnsured = false;

function getVaultKey(): Buffer {
  const secret =
    process.env.AI_VAULT_SECRET ||
    `${os.hostname()}::${os.userInfo().username}::${process.cwd()}::launchtrack-v1`;
  return crypto.scryptSync(secret, "launchtrack-msg-gcm-salt", 32);
}

function encryptJson(obj: MessagingVaultPayload): string {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(obj), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: ciphertext.toString("base64"),
  });
}

function decryptJson(raw: string): MessagingVaultPayload | null {
  try {
    const parsed = JSON.parse(raw) as {
      v?: number;
      iv?: string;
      tag?: string;
      data?: string;
    };
    if (!parsed.iv || !parsed.tag || !parsed.data) return null;
    const key = getVaultKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(parsed.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, "base64")),
      decipher.final(),
    ]).toString("utf8");
    const data = JSON.parse(plaintext) as MessagingVaultPayload;
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function computeFingerprint(secret: string): string {
  const hash = crypto.createHash("sha256").update(secret).digest("hex").toUpperCase();
  return `ID-${hash.slice(0, 4)}-${hash.slice(4, 8)}`;
}

function maskEmail(raw: string): string | null {
  const trimmed = raw.trim();
  if (!EMAIL_RE.test(trimmed)) return null;
  const [local, domain] = trimmed.split("@");
  if (!local || !domain) return null;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

function maskGroupId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.endsWith("@g.us")) return null;
  const idPart = trimmed.slice(0, -5);
  if (idPart.length < 6) return trimmed;
  return `${idPart.slice(0, 6)}***@g.us`;
}

async function ensureVaultTable(): Promise<void> {
  if (_tableEnsured) return;
  const pool = getNeonPool();
  if (!pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_vault_settings (
        key TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    _tableEnsured = true;
  } catch (err) {
    console.error("[MessagingVault] Failed to ensure table:", err instanceof Error ? err.message : err);
  }
}

export async function hydrateMessagingVaultFromDb(force = false): Promise<void> {
  const now = Date.now();
  if (!force && _loadedAt > 0 && now - _loadedAt < VAULT_CACHE_TTL_MS) {
    return;
  }
  const pool = getNeonPool();
  if (pool) {
    try {
      await ensureVaultTable();
      const res = await pool.query(
        "SELECT payload FROM app_vault_settings WHERE key = $1 LIMIT 1",
        [VAULT_DB_KEY]
      );
      if (res.rows[0]?.payload) {
        _cached = decryptJson(String(res.rows[0].payload));
      } else if (!IS_SERVERLESS) {
        try {
          _cached = fs.existsSync(VAULT_FILE)
            ? decryptJson(fs.readFileSync(VAULT_FILE, "utf8"))
            : null;
        } catch {
          _cached = null;
        }
      } else {
        _cached = null;
      }
      _loadedAt = now;
      return;
    } catch (err) {
      console.error("[MessagingVault] Read from Neon failed:", err instanceof Error ? err.message : err);
    }
  }
  if (!IS_SERVERLESS) {
    try {
      _cached = fs.existsSync(VAULT_FILE)
        ? decryptJson(fs.readFileSync(VAULT_FILE, "utf8"))
        : null;
    } catch {
      _cached = null;
    }
  }
  _loadedAt = now;
}

function readCached(): MessagingVaultPayload | null {
  if (_loadedAt > 0 || IS_SERVERLESS) return _cached;
  try {
    if (!fs.existsSync(VAULT_FILE)) return null;
    const parsed = decryptJson(fs.readFileSync(VAULT_FILE, "utf8"));
    _cached = parsed;
    _loadedAt = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

async function writeVaultAsync(next: MessagingVaultPayload): Promise<void> {
  const payload = encryptJson(next);
  _cached = next;
  _loadedAt = Date.now();

  const pool = getNeonPool();
  if (pool) {
    await ensureVaultTable();
    await pool.query(
      `INSERT INTO app_vault_settings (key, payload, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET
         payload = EXCLUDED.payload,
         updated_at = now()`,
      [VAULT_DB_KEY, payload]
    );
    return;
  }

  if (!IS_SERVERLESS) {
    fs.writeFileSync(VAULT_FILE, payload, { encoding: "utf8", mode: 0o600 });
  } else {
    throw new Error("Database Neon belum tersedia untuk menyimpan kredensial di Vercel.");
  }
}

export function resolveEmailRuntimeConfig(): ResolvedEmailConfig {
  const v = readCached()?.email;
  const envKey = (process.env.RESEND_API_KEY || "").trim();
  const vaultKey = (v?.apiKey || "").trim();
  const apiKey = vaultKey || envKey;
  const source: "vault" | "env" | "none" = vaultKey
    ? "vault"
    : envKey
    ? "env"
    : "none";

  const fromName =
    (v?.fromName || process.env.EMAIL_FROM_NAME || "LaunchTrack AI Manager").trim() ||
    "LaunchTrack AI Manager";
  const fromAddress =
    (v?.fromAddress || process.env.EMAIL_FROM_ADDRESS || "onboarding@resend.dev").trim() ||
    "onboarding@resend.dev";
  const managerEmail = (
    typeof v?.managerEmail === "string"
      ? v.managerEmail
      : process.env.MANAGER_EMAIL || ""
  ).trim();

  const autopilotEnabled =
    typeof v?.autopilotEnabled === "boolean"
      ? v.autopilotEnabled
      : String(process.env.AUTOPILOT_ENABLED || "").toLowerCase() === "true";

  const rawHour =
    typeof v?.autopilotSendHour === "number"
      ? v.autopilotSendHour
      : Number(process.env.AUTOPILOT_SEND_HOUR ?? 8);
  const autopilotSendHour = Number.isFinite(rawHour)
    ? Math.min(23, Math.max(0, Math.floor(rawHour)))
    : 8;

  const rawInterval =
    typeof v?.autopilotIntervalMinutes === "number"
      ? v.autopilotIntervalMinutes
      : Number(process.env.AUTOPILOT_CHECK_INTERVAL_MINUTES ?? 60);
  const autopilotIntervalMinutes = Number.isFinite(rawInterval)
    ? Math.max(15, Math.min(1440, Math.floor(rawInterval)))
    : 60;

  return {
    apiKey,
    fromName,
    fromAddress,
    managerEmail,
    autopilotEnabled,
    autopilotSendHour,
    autopilotIntervalMinutes,
    source,
    keyFingerprint: apiKey ? computeFingerprint(apiKey) : null,
    keyLength: apiKey ? apiKey.length : 0,
  };
}

export function resolveWhatsappRuntimeConfig(): ResolvedWhatsappConfig {
  const v = readCached()?.whatsapp;
  const envToken = (process.env.FONNTE_TOKEN || "").trim();
  const vaultToken = (v?.token || "").trim();
  const token = vaultToken || envToken;
  const source: "vault" | "env" | "none" = vaultToken
    ? "vault"
    : envToken
    ? "env"
    : "none";

  const rawCc = (v?.countryCode || process.env.FONNTE_COUNTRY_CODE || "62").replace(
    /[^0-9]/g,
    ""
  );
  const defaultGroupId = (
    typeof v?.defaultGroupId === "string"
      ? v.defaultGroupId
      : process.env.FONNTE_GROUP_ID || ""
  ).trim();

  return {
    token,
    countryCode: rawCc || "62",
    defaultGroupId,
    source,
    keyFingerprint: token ? computeFingerprint(token) : null,
    keyLength: token ? token.length : 0,
  };
}

export function getPublicMessagingConfigStatus() {
  const email = resolveEmailRuntimeConfig();
  const wa = resolveWhatsappRuntimeConfig();
  const validGroup = wa.defaultGroupId.endsWith("@g.us") ? wa.defaultGroupId : "";
  return {
    email: {
      configured: Boolean(email.apiKey),
      provider: "resend" as const,
      fromName: email.fromName,
      fromAddress: email.fromAddress,
      isSandboxSender: email.fromAddress.toLowerCase().endsWith("@resend.dev"),
      managerEmailConfigured: EMAIL_RE.test(email.managerEmail),
      managerEmailMasked: maskEmail(email.managerEmail),
      autopilotEnabled: email.autopilotEnabled,
      autopilotSendHour: email.autopilotSendHour,
      autopilotIntervalMinutes: email.autopilotIntervalMinutes,
      cronSecretConfigured: Boolean((process.env.CRON_SECRET || "").trim()),
      source: email.source,
      keyFingerprint: email.keyFingerprint,
      keyLength: email.keyLength,
    },
    whatsapp: {
      configured: Boolean(wa.token),
      provider: "fonnte" as const,
      countryCode: wa.countryCode,
      defaultGroupConfigured: Boolean(validGroup),
      defaultGroupMasked: validGroup ? maskGroupId(validGroup) : null,
      source: wa.source,
      keyFingerprint: wa.keyFingerprint,
      keyLength: wa.keyLength,
    },
  };
}

export async function saveEmailVaultConfigAsync(input: {
  apiKey?: string;
  keepExistingKey?: boolean;
  fromName?: string;
  fromAddress?: string;
  managerEmail?: string;
  keepExistingManagerEmail?: boolean;
  autopilotEnabled?: boolean;
  autopilotSendHour?: number;
  autopilotIntervalMinutes?: number;
}) {
  await hydrateMessagingVaultFromDb();
  const current = readCached() || {};
  const existingEmail = current.email || {};

  const cleanKey = (input.apiKey || "").trim();
  const fallbackKey = input.keepExistingKey
    ? existingEmail.apiKey || (process.env.RESEND_API_KEY || "").trim()
    : "";
  const finalApiKey = cleanKey || fallbackKey;

  const fromAddress = (
    input.fromAddress ?? existingEmail.fromAddress ?? process.env.EMAIL_FROM_ADDRESS ?? "onboarding@resend.dev"
  ).trim();
  if (!EMAIL_RE.test(fromAddress)) {
    throw new Error("Format Email Pengirim tidak valid.");
  }

  const cleanManagerEmail = (input.managerEmail || "").trim();
  const managerEmail = input.keepExistingManagerEmail && !cleanManagerEmail
    ? (existingEmail.managerEmail ?? "").trim()
    : input.managerEmail !== undefined
    ? cleanManagerEmail
    : (existingEmail.managerEmail ?? "").trim();
  if (managerEmail && !EMAIL_RE.test(managerEmail)) {
    throw new Error("Format Email Manajer/PMO tidak valid.");
  }

  const rawHour =
    typeof input.autopilotSendHour === "number"
      ? input.autopilotSendHour
      : existingEmail.autopilotSendHour ?? 8;
  const rawInterval =
    typeof input.autopilotIntervalMinutes === "number"
      ? input.autopilotIntervalMinutes
      : existingEmail.autopilotIntervalMinutes ?? 60;

  await writeVaultAsync({
    ...current,
    email: {
      apiKey: finalApiKey || undefined,
      fromName: (input.fromName ?? existingEmail.fromName ?? "LaunchTrack AI Manager").trim().slice(0, 80),
      fromAddress,
      managerEmail,
      autopilotEnabled:
        typeof input.autopilotEnabled === "boolean"
          ? input.autopilotEnabled
          : Boolean(existingEmail.autopilotEnabled),
      autopilotSendHour: Math.min(23, Math.max(0, Math.floor(Number(rawHour) || 8))),
      autopilotIntervalMinutes: Math.max(15, Math.min(1440, Math.floor(Number(rawInterval) || 60))),
      updatedAt: new Date().toISOString(),
    },
  });

  return getPublicMessagingConfigStatus();
}

export async function clearEmailVaultConfigAsync() {
  await hydrateMessagingVaultFromDb();
  const current = readCached() || {};
  await writeVaultAsync({ ...current, email: undefined });
  return getPublicMessagingConfigStatus();
}

export async function saveWhatsappVaultConfigAsync(input: {
  token?: string;
  keepExistingToken?: boolean;
  countryCode?: string;
  defaultGroupId?: string;
  keepExistingGroupId?: boolean;
}) {
  await hydrateMessagingVaultFromDb();
  const current = readCached() || {};
  const existingWa = current.whatsapp || {};

  const cleanToken = (input.token || "").trim();
  const fallbackToken = input.keepExistingToken
    ? existingWa.token || (process.env.FONNTE_TOKEN || "").trim()
    : "";
  const finalToken = cleanToken || fallbackToken;

  const countryCode = (
    input.countryCode ?? existingWa.countryCode ?? "62"
  ).replace(/[^0-9]/g, "") || "62";

  const cleanGroup = (input.defaultGroupId || "").trim();
  const defaultGroupId = input.keepExistingGroupId && !cleanGroup
    ? (existingWa.defaultGroupId ?? "").trim()
    : input.defaultGroupId !== undefined
    ? cleanGroup
    : (existingWa.defaultGroupId ?? "").trim();
  if (defaultGroupId && !defaultGroupId.endsWith("@g.us")) {
    throw new Error("ID Grup WhatsApp harus berakhiran @g.us (contoh: 120363xxxxxx@g.us).");
  }

  await writeVaultAsync({
    ...current,
    whatsapp: {
      token: finalToken || undefined,
      countryCode,
      defaultGroupId,
      updatedAt: new Date().toISOString(),
    },
  });

  return getPublicMessagingConfigStatus();
}

export async function clearWhatsappVaultConfigAsync() {
  await hydrateMessagingVaultFromDb();
  const current = readCached() || {};
  await writeVaultAsync({ ...current, whatsapp: undefined });
  return getPublicMessagingConfigStatus();
}
