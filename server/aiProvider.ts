import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getNeonPool } from "./neonRoutes.js";

export type AiProviderId =
  | "gemini"
  | "openai"
  | "openrouter"
  | "anthropic"
  | "deepseek"
  | "groq"
  | "custom";

export interface ProviderPreset {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
  models: Array<{ id: string; label: string }>;
}

export const PROVIDER_PRESETS: Record<AiProviderId, ProviderPreset> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-2.5-flash",
    requiresApiKey: true,
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Cepat & Hemat)" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Penalaran Tinggi)" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    ],
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    requiresApiKey: true,
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini (Cepat & Hemat)" },
      { id: "gpt-4o", label: "GPT-4o (Flagship)" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
      { id: "o3-mini", label: "o3-mini (Reasoning)" },
    ],
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    requiresApiKey: true,
    models: [
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (via OpenRouter)" },
      { id: "openai/gpt-4o-mini", label: "GPT-4o Mini (via OpenRouter)" },
      { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet (via OpenRouter)" },
      { id: "deepseek/deepseek-chat", label: "DeepSeek Chat (via OpenRouter)" },
    ],
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic Claude",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-3-5-sonnet-latest",
    requiresApiKey: true,
    models: [
      { id: "claude-3-5-sonnet-latest", label: "Claude 3.5 Sonnet" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku (Cepat)" },
      { id: "claude-sonnet-4-0", label: "Claude Sonnet 4" },
    ],
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    requiresApiKey: true,
    models: [
      { id: "deepseek-chat", label: "DeepSeek Chat (V3)" },
      { id: "deepseek-reasoner", label: "DeepSeek Reasoner (R1)" },
    ],
  },
  groq: {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    requiresApiKey: true,
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
    ],
  },
  custom: {
    id: "custom",
    label: "Custom / Ollama / LM Studio",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.2",
    requiresApiKey: false,
    models: [
      { id: "llama3.2", label: "Llama 3.2 (Local)" },
      { id: "qwen2.5", label: "Qwen 2.5 (Local)" },
    ],
  },
};

export const VALID_PROVIDERS = new Set<AiProviderId>(
  Object.keys(PROVIDER_PRESETS) as AiProviderId[]
);

interface VaultRecord {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey?: string;
  webhookUrl?: string;
  verified?: boolean;
  verifiedAt?: string;
  updatedAt: string;
}

export interface PublicAiConfigStatus {
  configured: boolean;
  provider: AiProviderId;
  providerLabel: string;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  keyFingerprint: string | null;
  keyLength: number;
  source: "vault" | "env" | "none";
  verified: boolean;
  verifiedAt: string | null;
  webhookConfigured: boolean;
  webhookHost: string | null;
}

const VAULT_FILE = path.resolve(process.cwd(), ".launchtrack-ai-vault.enc");
const VAULT_DB_KEY = "ai_provider_vault";
const IS_SERVERLESS = Boolean(process.env.VERCEL);

let _cachedVault: VaultRecord | null = null;
let _vaultLoadedAt = 0;
let _vaultTableEnsured = false;
const VAULT_CACHE_TTL_MS = 30_000;

async function ensureVaultTable(): Promise<void> {
  if (_vaultTableEnsured) return;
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
    _vaultTableEnsured = true;
  } catch (err) {
    console.error("[AI Vault] Failed to ensure table:", err instanceof Error ? err.message : err);
  }
}

export async function hydrateAiVaultFromDb(force = false): Promise<void> {
  const now = Date.now();
  if (!force && _vaultLoadedAt > 0 && now - _vaultLoadedAt < VAULT_CACHE_TTL_MS) {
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
        _cachedVault = decryptJson(String(res.rows[0].payload));
      } else if (!IS_SERVERLESS) {
        try {
          _cachedVault = fs.existsSync(VAULT_FILE)
            ? decryptJson(fs.readFileSync(VAULT_FILE, "utf8"))
            : null;
        } catch {
          _cachedVault = null;
        }
      } else {
        _cachedVault = null;
      }
      _vaultLoadedAt = now;
      return;
    } catch (err) {
      console.error("[AI Vault] Read from Neon failed:", err instanceof Error ? err.message : err);
    }
  }
  if (!IS_SERVERLESS) {
    try {
      _cachedVault = fs.existsSync(VAULT_FILE)
        ? decryptJson(fs.readFileSync(VAULT_FILE, "utf8"))
        : null;
    } catch {
      _cachedVault = null;
    }
  }
  _vaultLoadedAt = now;
}

function getVaultKey(): Buffer {
  const secret =
    process.env.AI_VAULT_SECRET ||
    `${os.hostname()}::${os.userInfo().username}::${process.cwd()}::launchtrack-v1`;
  return crypto.scryptSync(secret, "launchtrack-aes-gcm-salt", 32);
}

function encryptJson(obj: VaultRecord): string {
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

function decryptJson(raw: string): VaultRecord | null {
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
    const record = JSON.parse(plaintext) as Partial<VaultRecord>;
    if (!record.provider || !VALID_PROVIDERS.has(record.provider)) return null;
    return {
      provider: record.provider,
      baseUrl: String(record.baseUrl || PROVIDER_PRESETS[record.provider].baseUrl),
      model: String(record.model || PROVIDER_PRESETS[record.provider].defaultModel),
      apiKey: typeof record.apiKey === "string" && record.apiKey.trim() ? record.apiKey.trim() : undefined,
      webhookUrl: typeof record.webhookUrl === "string" && record.webhookUrl.trim() ? record.webhookUrl.trim() : undefined,
      verified: Boolean(record.verified),
      verifiedAt: typeof record.verifiedAt === "string" ? record.verifiedAt : undefined,
      updatedAt: record.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function readVault(): VaultRecord | null {
  if (_vaultLoadedAt > 0 || IS_SERVERLESS) {
    return _cachedVault;
  }
  try {
    if (!fs.existsSync(VAULT_FILE)) return null;
    const raw = fs.readFileSync(VAULT_FILE, "utf8");
    const parsed = decryptJson(raw);
    _cachedVault = parsed;
    _vaultLoadedAt = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

async function writeVaultAsync(record: VaultRecord): Promise<void> {
  const payload = encryptJson(record);
  _cachedVault = record;
  _vaultLoadedAt = Date.now();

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
    throw new Error("Database Neon belum tersedia untuk menyimpan konfigurasi AI di Vercel.");
  }
}

export async function clearAiVaultAsync(): Promise<void> {
  _cachedVault = null;
  _vaultLoadedAt = Date.now();
  const pool = getNeonPool();
  if (pool) {
    try {
      await ensureVaultTable();
      await pool.query("DELETE FROM app_vault_settings WHERE key = $1", [VAULT_DB_KEY]);
    } catch {
      // Ignore
    }
  }
  if (!IS_SERVERLESS) {
    try {
      if (fs.existsSync(VAULT_FILE)) {
        fs.unlinkSync(VAULT_FILE);
      }
    } catch {
      // Ignore
    }
  }
}

function computeFingerprint(secret: string): string {
  const hash = crypto.createHash("sha256").update(secret).digest("hex").toUpperCase();
  return `ID-${hash.slice(0, 4)}-${hash.slice(4, 8)}`;
}

function getSafeWebhookHost(urlStr?: string): string | null {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    return parsed.host;
  } catch {
    return null;
  }
}

export function normalizeBaseUrl(raw: string | undefined, provider: AiProviderId): string {
  const fallback = PROVIDER_PRESETS[provider].baseUrl;
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return fallback;
    }
    return trimmed;
  } catch {
    return fallback;
  }
}

export function validateWebhookUrl(raw: string): { ok: boolean; normalized?: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, normalized: "" };
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
      return { ok: false, error: "Webhook harus menggunakan HTTPS (atau HTTP khusus localhost)." };
    }
    if (host === "169.254.169.254" || host === "metadata.google.internal") {
      return { ok: false, error: "Alamat webhook tidak diizinkan." };
    }
    return { ok: true, normalized: trimmed };
  } catch {
    return { ok: false, error: "Format URL webhook tidak valid." };
  }
}

export interface ResolvedAiConfig {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
  webhookUrl?: string;
  source: "vault" | "env" | "none";
  verified: boolean;
  verifiedAt?: string;
}

export function resolveActiveAiConfig(): ResolvedAiConfig {
  const vault = readVault();
  if (vault) {
    const preset = PROVIDER_PRESETS[vault.provider];
    const hasKey = Boolean(vault.apiKey);
    if (hasKey || !preset.requiresApiKey) {
      return {
        provider: vault.provider,
        baseUrl: normalizeBaseUrl(vault.baseUrl, vault.provider),
        model: vault.model || preset.defaultModel,
        apiKey: vault.apiKey || "",
        webhookUrl: vault.webhookUrl,
        source: "vault",
        verified: Boolean(vault.verified),
        verifiedAt: vault.verifiedAt,
      };
    }
  }

  const envKey = (process.env.GEMINI_API_KEY || "").trim();
  if (envKey && envKey !== "MY_GEMINI_API_KEY") {
    return {
      provider: "gemini",
      baseUrl: PROVIDER_PRESETS.gemini.baseUrl,
      model: (process.env.GEMINI_MODEL || PROVIDER_PRESETS.gemini.defaultModel).trim(),
      apiKey: envKey,
      webhookUrl: vault?.webhookUrl,
      source: "env",
      verified: false,
    };
  }

  return {
    provider: vault?.provider || "gemini",
    baseUrl: normalizeBaseUrl(vault?.baseUrl, vault?.provider || "gemini"),
    model: vault?.model || PROVIDER_PRESETS[vault?.provider || "gemini"].defaultModel,
    apiKey: "",
    webhookUrl: vault?.webhookUrl,
    source: "none",
    verified: false,
  };
}

export function getAiConfigStatus(): PublicAiConfigStatus {
  const active = resolveActiveAiConfig();
  const preset = PROVIDER_PRESETS[active.provider];
  const hasApiKey = Boolean(active.apiKey);
  const configured = hasApiKey || (!preset.requiresApiKey && active.source === "vault");

  return {
    configured,
    provider: active.provider,
    providerLabel: preset.label,
    baseUrl: active.baseUrl,
    model: active.model,
    hasApiKey,
    keyFingerprint: hasApiKey ? computeFingerprint(active.apiKey) : null,
    keyLength: hasApiKey ? active.apiKey.length : 0,
    source: active.source,
    verified: active.verified,
    verifiedAt: active.verifiedAt || null,
    webhookConfigured: Boolean(active.webhookUrl),
    webhookHost: getSafeWebhookHost(active.webhookUrl),
  };
}

export async function saveAiVaultConfigAsync(input: {
  provider: AiProviderId;
  baseUrl?: string;
  model: string;
  apiKey?: string;
  webhookUrl?: string;
  keepExistingKey?: boolean;
  verified?: boolean;
}): Promise<PublicAiConfigStatus> {
  await hydrateAiVaultFromDb();
  const existing = readVault();
  const preset = PROVIDER_PRESETS[input.provider];
  const cleanKey = (input.apiKey || "").trim();
  const envGeminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const fallbackEnvKey =
    input.provider === "gemini" && envGeminiKey && envGeminiKey !== "MY_GEMINI_API_KEY"
      ? envGeminiKey
      : undefined;
  const finalApiKey =
    cleanKey ||
    (input.keepExistingKey
      ? (existing?.provider === input.provider ? existing.apiKey : undefined) || fallbackEnvKey
      : undefined);

  if (preset.requiresApiKey && !finalApiKey) {
    throw new Error("API Key wajib diisi untuk provider ini.");
  }

  let finalWebhook = existing?.webhookUrl;
  if (typeof input.webhookUrl === "string") {
    const check = validateWebhookUrl(input.webhookUrl);
    if (!check.ok) throw new Error(check.error || "Webhook URL tidak valid.");
    finalWebhook = check.normalized || undefined;
  }

  const now = new Date().toISOString();
  await writeVaultAsync({
    provider: input.provider,
    baseUrl: normalizeBaseUrl(input.baseUrl, input.provider),
    model: input.model.trim() || preset.defaultModel,
    apiKey: finalApiKey,
    webhookUrl: finalWebhook,
    verified: Boolean(input.verified),
    verifiedAt: input.verified ? now : existing?.verifiedAt,
    updatedAt: now,
  });

  return getAiConfigStatus();
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  systemInstruction: string;
  prompt: string;
  history?: ChatTurn[];
  jsonMode?: boolean;
  jsonSchema?: Record<string, unknown>;
  override?: {
    provider: AiProviderId;
    baseUrl?: string;
    model: string;
    apiKey?: string;
  };
}

function extractFirstJsonObject(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

export async function generateAiCompletion(options: CompletionOptions): Promise<string> {
  const active = resolveActiveAiConfig();
  const provider = options.override?.provider || active.provider;
  const baseUrl = normalizeBaseUrl(
    options.override?.baseUrl || (provider === active.provider ? active.baseUrl : undefined),
    provider
  );
  const model = (
    options.override?.model ||
    (provider === active.provider ? active.model : undefined) ||
    PROVIDER_PRESETS[provider].defaultModel
  ).trim();
  const apiKey = options.override?.apiKey?.trim()
    ? options.override.apiKey.trim()
    : options.override?.provider && options.override.provider !== active.provider
    ? ""
    : (active.apiKey || "").trim();
  const preset = PROVIDER_PRESETS[provider];

  if (preset.requiresApiKey && !apiKey) {
    throw new Error("MISSING_API_KEY");
  }

  if (provider === "gemini") {
    const isCustomHost =
      baseUrl !== PROVIDER_PRESETS.gemini.baseUrl &&
      baseUrl !== `${PROVIDER_PRESETS.gemini.baseUrl}/v1beta`;
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        ...(isCustomHost ? { baseUrl } : {}),
        headers: { "User-Agent": "launchtrack-app" },
      },
    });

    const useInteractions =
      model.toLowerCase().includes("helium") || model.toLowerCase().includes("hydrogen");

    if (useInteractions) {
      const interactionInput =
        options.history && options.history.length > 0
          ? `Riwayat percakapan sebelumnya:\n${options.history
              .map((h) => `${h.role === "assistant" ? "Sistem" : "Pengguna"}: ${h.content}`)
              .join("\n\n")}\n\nPertanyaan terbaru:\n${options.prompt}`
          : options.prompt;

      const interaction = await ai.interactions.create({
        model,
        input: interactionInput,
        system_instruction: options.systemInstruction,
        store: false,
        ...(options.jsonMode
          ? {
              response_format: options.jsonSchema
                ? { type: "text", mime_type: "application/json", schema: options.jsonSchema }
                : { type: "text", mime_type: "application/json" },
            }
          : {}),
      });
      return interaction.output_text || "";
    }

    const contents =
      options.history && options.history.length > 0
        ? [
            ...options.history.map((h) => ({
              role: h.role === "assistant" ? "model" : "user",
              parts: [{ text: h.content }],
            })),
            { role: "user", parts: [{ text: options.prompt }] },
          ]
        : options.prompt;

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: options.systemInstruction,
        ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    });
    return response.text || "";
  }

  if (provider === "anthropic") {
    const endpoint = baseUrl.endsWith("/v1")
      ? `${baseUrl}/messages`
      : `${baseUrl}/v1/messages`;
    const messages = [
      ...(options.history || []).map((h) => ({ role: h.role, content: h.content })),
      {
        role: "user" as const,
        content: options.jsonMode
          ? `${options.prompt}\n\nBalas HANYA dalam format JSON valid tanpa teks tambahan atau markdown fence.`
          : options.prompt,
      },
    ];
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: options.systemInstruction,
        messages,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Anthropic HTTP ${resp.status}: ${errText.slice(0, 300)}`);
    }
    const data = (await resp.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = (data.content || [])
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text)
      .join("\n");
    return options.jsonMode ? extractFirstJsonObject(text) : text;
  }

  // OpenAI-compatible (openai, openrouter, deepseek, groq, custom/ollama)
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : `${baseUrl}/chat/completions`;
  const messages = [
    { role: "system", content: options.systemInstruction },
    ...(options.history || []).map((h) => ({ role: h.role, content: h.content })),
    {
      role: "user",
      content: options.jsonMode
        ? `${options.prompt}\n\nBalas HANYA dalam format JSON valid.`
        : options.prompt,
    },
  ];
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (provider === "openrouter") {
    headers["X-Title"] = "LaunchTrack Project Manager";
  }

  const payload: Record<string, unknown> = {
    model,
    messages,
    temperature: options.jsonMode ? 0.2 : 0.4,
  };
  if (options.jsonMode && provider !== "custom") {
    payload.response_format = { type: "json_object" };
  }

  const resp = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45_000),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`${preset.label} HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || "";
  return options.jsonMode ? extractFirstJsonObject(text) : text;
}

export async function fetchProviderModels(input: {
  provider: AiProviderId;
  baseUrl?: string;
  apiKey?: string;
}): Promise<{ models: Array<{ id: string; label: string }>; live: boolean; warning?: string }> {
  const active = resolveActiveAiConfig();
  const provider = input.provider;
  const preset = PROVIDER_PRESETS[provider];
  const baseUrl = normalizeBaseUrl(input.baseUrl, provider);
  const apiKey = (
    input.apiKey?.trim() ||
    (active.provider === provider ? active.apiKey : "") ||
    ""
  ).trim();

  if (preset.requiresApiKey && !apiKey) {
    return {
      models: preset.models,
      live: false,
      warning: "Masukkan API key terlebih dahulu untuk mengambil daftar model terbaru.",
    };
  }

  try {
    if (provider === "gemini") {
      const url = `${baseUrl.replace(/\/v1beta$/, "")}/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        models?: Array<{
          name?: string;
          displayName?: string;
          supportedGenerationMethods?: string[];
        }>;
      };
      const models = (data.models || [])
        .filter((m) =>
          (m.supportedGenerationMethods || []).includes("generateContent")
        )
        .map((m) => {
          const id = String(m.name || "").replace(/^models\//, "");
          return { id, label: m.displayName || id };
        })
        .filter((m) => m.id.length > 0)
        .slice(0, 60);
      if (models.length === 0) return { models: preset.models, live: false };
      return { models, live: true };
    }

    const endpoint =
      provider === "anthropic"
        ? `${baseUrl.endsWith("/v1") ? baseUrl : `${baseUrl}/v1`}/models`
        : `${baseUrl}/models`;
    const headers: Record<string, string> = {};
    if (provider === "anthropic") {
      headers["x-api-key"] = apiKey;
      headers["anthropic-version"] = "2023-06-01";
    } else if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const resp = await fetch(endpoint, {
      headers,
      signal: AbortSignal.timeout(12_000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      data?: Array<{ id?: string; display_name?: string; name?: string }>;
    };
    const models = (data.data || [])
      .map((m) => {
        const id = String(m.id || "").trim();
        return { id, label: m.display_name || m.name || id };
      })
      .filter((m) => m.id.length > 0)
      .slice(0, 80);

    if (models.length === 0) return { models: preset.models, live: false };
    return { models, live: true };
  } catch (err) {
    return {
      models: preset.models,
      live: false,
      warning: `Gagal mengambil daftar model live (${err instanceof Error ? err.message : "unknown"}). Menampilkan daftar standar.`,
    };
  }
}

export async function testProviderConnection(input: {
  provider: AiProviderId;
  baseUrl?: string;
  model: string;
  apiKey?: string;
}): Promise<{ ok: boolean; latencyMs?: number; model?: string; error?: string }> {
  const started = Date.now();
  try {
    const text = await generateAiCompletion({
      systemInstruction: "Respond concisely with OK.",
      prompt: "Reply with: OK",
      override: {
        provider: input.provider,
        baseUrl: input.baseUrl,
        model: input.model,
        apiKey: input.apiKey,
      },
    });
    if (!text) {
      return { ok: false, error: "Provider tidak mengembalikan teks respons." };
    }
    return { ok: true, latencyMs: Date.now() - started, model: input.model };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "MISSING_API_KEY") {
      return { ok: false, error: "API Key wajib diisi untuk provider ini." };
    }
    return { ok: false, error: msg.slice(0, 300) };
  }
}

export async function sendPushWebhook(payload: {
  title: string;
  message: string;
  severity: "critical" | "warning" | "info";
  recipientName: string;
  department: string;
  taskIds?: string[];
  overrideWebhookUrl?: string;
}): Promise<{ ok: boolean; status?: number; error?: string }> {
  const vault = readVault();
  const target = (payload.overrideWebhookUrl || vault?.webhookUrl || "").trim();
  if (!target) {
    return { ok: false, error: "Push Webhook URL belum diatur di Pengaturan Provider AI." };
  }
  const check = validateWebhookUrl(target);
  if (!check.ok || !check.normalized) {
    return { ok: false, error: check.error || "Webhook URL tidak valid." };
  }

  const formattedText = `[${payload.severity.toUpperCase()}] ${payload.title}\nPenerima: ${payload.recipientName} (${payload.department})\n${payload.message}`;
  try {
    const resp = await fetch(check.normalized, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: formattedText, // Slack / Google Chat
        content: formattedText, // Discord
        title: payload.title,
        severity: payload.severity,
        recipient: payload.recipientName,
        department: payload.department,
        taskIds: payload.taskIds || [],
        message: payload.message,
        source: "LaunchTrack AI Agent",
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      return { ok: false, status: resp.status, error: `Webhook merespons HTTP ${resp.status}.` };
    }
    return { ok: true, status: resp.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal mengirim webhook." };
  }
}
