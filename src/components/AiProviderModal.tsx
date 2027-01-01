import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Webhook,
  X,
  AlertCircle,
} from "lucide-react";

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

interface AiProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStatusChange: (status: PublicAiConfigStatus) => void;
}

export function AiProviderModal({
  isOpen,
  onClose,
  onStatusChange,
}: AiProviderModalProps) {
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [status, setStatus] = useState<PublicAiConfigStatus | null>(null);
  const [provider, setProvider] = useState<AiProviderId>("gemini");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [replacingKey, setReplacingKey] = useState(false);
  const [model, setModel] = useState("gemini-2.5-flash");
  const [customModelMode, setCustomModelMode] = useState(false);
  const [models, setModels] = useState<Array<{ id: string; label: string }>>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookChanged, setWebhookChanged] = useState(false);

  const [fetchingModels, setFetchingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTestResult(null);
    setFeedback(null);
    setApiKeyDraft("");
    setWebhookUrl("");
    setWebhookChanged(false);
    setReplacingKey(false);
    setCustomModelMode(false);

    void fetch("/api/ai-config/status")
      .then(async (r) => {
        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }
        return r.json();
      })
      .then((data) => {
        const s: PublicAiConfigStatus | undefined = data?.status;
        const p: ProviderPreset[] = Array.isArray(data?.presets) ? data.presets : [];
        setPresets(p);
        if (s) {
          setStatus(s);
          setProvider(s.provider);
          setBaseUrl(s.baseUrl);
          setModel(s.model);
          setReplacingKey(!s.hasApiKey);
          const matchedPreset = p.find((item) => item.id === s.provider);
          if (matchedPreset) {
            setModels(matchedPreset.models);
            if (!matchedPreset.models.some((m) => m.id === s.model)) {
              setCustomModelMode(true);
            }
          }
          onStatusChange(s);
        }
      })
      .catch((err) => {
        const detail = err instanceof Error ? ` (${err.message})` : "";
        setFeedback({
          tone: "error",
          text: `Gagal memuat status konfigurasi AI dari server${detail}. Pastikan API server berjalan.`,
        });
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const activePreset = presets.find((p) => p.id === provider);
  const requiresKey = activePreset ? activePreset.requiresApiKey : true;
  const hasStoredKeyForSameProvider =
    Boolean(status?.hasApiKey) && status?.provider === provider && !replacingKey;

  const handleProviderChange = (next: AiProviderId) => {
    setProvider(next);
    setTestResult(null);
    setFeedback(null);
    setApiKeyDraft("");
    setCustomModelMode(false);
    const preset = presets.find((p) => p.id === next);
    if (preset) {
      setBaseUrl(preset.baseUrl);
      setModel(preset.defaultModel);
      setModels(preset.models);
    }
    setReplacingKey(!(status?.hasApiKey && status.provider === next));
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai-config/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          baseUrl,
          apiKey: apiKeyDraft.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.models) && data.models.length > 0) {
        setModels(data.models);
        setCustomModelMode(false);
        if (!data.models.some((m: { id: string }) => m.id === model)) {
          setModel(data.models[0].id);
        }
        setFeedback({
          tone: data.live ? "success" : "info",
          text: data.live
            ? `Berhasil memuat ${data.models.length} model aktif dari ${activePreset?.label || provider}.`
            : data.warning || "Menampilkan daftar model standar.",
        });
      }
    } catch {
      setFeedback({ tone: "error", text: "Gagal mengambil daftar model dari server." });
    } finally {
      setFetchingModels(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          baseUrl,
          model: model.trim(),
          apiKey: apiKeyDraft.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestResult({
          ok: true,
          message: `Koneksi berhasil ke ${activePreset?.label || provider} (${data.model}) dalam ${data.latencyMs} ms.`,
        });
      } else {
        setTestResult({
          ok: false,
          message: data.error || "Koneksi AI gagal. Periksa Base URL, API Key, dan Model.",
        });
      }
    } catch {
      setTestResult({ ok: false, message: "Tidak dapat menghubungi server untuk menguji koneksi." });
    } finally {
      setTesting(false);
    }
  };

  const canTest =
    model.trim().length > 0 &&
    (!requiresKey || apiKeyDraft.trim().length > 0 || hasStoredKeyForSameProvider);

  const canSave =
    Boolean(testResult?.ok) || (webhookChanged && hasStoredKeyForSameProvider && !apiKeyDraft.trim());

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai-config/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          baseUrl,
          model: model.trim(),
          apiKey: apiKeyDraft.trim() || undefined,
          keepExistingKey: hasStoredKeyForSameProvider && !apiKeyDraft.trim(),
          webhookUrl: webhookChanged ? webhookUrl.trim() : undefined,
          verified: Boolean(testResult?.ok),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", text: data.error || "Gagal menyimpan kredensial AI." });
        return;
      }
      setStatus(data.status);
      onStatusChange(data.status);
      setApiKeyDraft("");
      setReplacingKey(false);
      setWebhookChanged(false);
      setFeedback({
        tone: "success",
        text: "Konfigurasi AI berhasil dienkripsi (AES-256-GCM) dan dikunci di server.",
      });
    } catch {
      setFeedback({ tone: "error", text: "Gagal menyimpan konfigurasi AI." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/ai-config", { method: "DELETE" });
      const data = await res.json();
      if (data.status) {
        setStatus(data.status);
        onStatusChange(data.status);
      }
      setApiKeyDraft("");
      setReplacingKey(true);
      setTestResult(null);
      setFeedback({ tone: "info", text: "Kredensial vault AI telah dihapus dari server." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-provider-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-600/10 text-blue-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="ai-provider-modal-title" className="text-sm font-bold text-slate-900">
                Pengaturan Provider, API Key &amp; Model AI
              </h2>
              <p className="text-[11px] text-slate-500">
                Enkripsi AES-256-GCM write-only — kunci tidak pernah terbaca atau bisa disalin kembali.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan AI"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} autoComplete="off" className="p-5 overflow-y-auto space-y-4">
          {/* Provider */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Provider AI
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {presets.map((p) => {
                const active = provider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleProviderChange(p.id)}
                    className={`px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer truncate ${
                      active
                        ? "bg-blue-600 border-blue-600 text-white"
                        : "bg-white border-slate-200 text-slate-700 hover:border-blue-400"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Base URL */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Base URL
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => {
                setBaseUrl(e.target.value);
                setTestResult(null);
              }}
              placeholder="https://api.openai.com/v1"
              className="w-full h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
            />
          </div>

          {/* API Key (Zero-Exposure Write-Only) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                <span>API Key {!requiresKey && "(Opsional untuk lokal)"}</span>
              </label>
              {status?.hasApiKey && status.provider === provider ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Lock className="w-3 h-3" />
                  Terkunci ({status.keyFingerprint})
                </span>
              ) : (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  Belum Diatur
                </span>
              )}
            </div>

            {hasStoredKeyForSameProvider ? (
              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                <div className="text-emerald-800">
                  <div className="font-semibold">
                    {status?.source === "vault"
                      ? "Kredensial Terenkripsi di Server (Neon Vault)"
                      : "Aktif Global (Env Server)"}
                  </div>
                  <div className="text-[11px] font-mono text-emerald-700">
                    {status?.keyFingerprint} · {status?.keyLength} karakter · Sumber:{" "}
                    {status?.source === "vault" ? "Vault Terenkripsi" : "Env Server (Global)"}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingKey(true);
                      setTestResult(null);
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-emerald-300 text-emerald-800 rounded-md hover:bg-emerald-100 cursor-pointer"
                  >
                    Ganti
                  </button>
                  {status?.source === "vault" && (
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      className="p-1.5 text-red-600 bg-white border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                      title="Hapus kunci dari vault"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className="relative">
                  <input
                    type="text"
                    name="launchtrack-secret-key"
                    autoComplete="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-form-type="other"
                    value={apiKeyDraft}
                    onChange={(e) => {
                      setApiKeyDraft(e.target.value);
                      setTestResult(null);
                    }}
                    onCopy={(e) => e.preventDefault()}
                    onCut={(e) => e.preventDefault()}
                    onContextMenu={(e) => e.preventDefault()}
                    placeholder={
                      requiresKey
                        ? "Tempel (paste) API key Anda di sini..."
                        : "Opsional (kosongkan untuk Ollama lokal)"
                    }
                    className="masked-secret-input w-full h-10 pl-3 pr-9 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  />
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Salin, potong, dan klik kanan dinonaktifkan pada kolom ini demi keamanan.
                </p>
              </div>
            )}
          </div>

          {/* Model Selector + Live Fetch */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Model AI
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={fetchingModels}
                  onClick={() => void handleFetchModels()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer disabled:opacity-50"
                >
                  {fetchingModels ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>Fetch Model</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomModelMode((v) => !v)}
                  className="text-[11px] font-medium text-slate-600 hover:text-blue-600 underline cursor-pointer"
                >
                  {customModelMode ? "Pilih daftar" : "ID kustom"}
                </button>
              </div>
            </div>

            {customModelMode ? (
              <input
                type="text"
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setTestResult(null);
                }}
                placeholder="Contoh: gemini-2.5-flash atau gpt-4o-mini"
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
            ) : (
              <select
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setTestResult(null);
                }}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Push Webhook URL */}
          <div className="pt-2 border-t border-slate-100 space-y-1">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Webhook className="w-3.5 h-3.5 text-slate-500" />
              <span>Push Webhook URL (Opsional — Slack / Discord / Teams)</span>
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => {
                setWebhookUrl(e.target.value);
                setWebhookChanged(true);
              }}
              placeholder={
                status?.webhookConfigured
                  ? `Tersimpan (${status.webhookHost}) — isi untuk mengganti`
                  : "https://hooks.slack.com/services/..."
              }
              className="w-full h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
            />
          </div>

          {/* Feedback & Test Result Banners */}
          {testResult && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                testResult.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {feedback && (
            <div
              className={`p-2.5 rounded-lg border text-xs ${
                feedback.tone === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : feedback.tone === "error"
                  ? "bg-red-50 border-red-200 text-red-700"
                  : "bg-blue-50 border-blue-200 text-blue-800"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
            <button
              type="button"
              disabled={!canTest || testing}
              onClick={() => void handleTest()}
              className="h-9 px-3.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {testing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>Uji Koneksi AI</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={!canSave || saving}
                title={
                  !canSave
                    ? "Klik Uji Koneksi AI hingga berhasil sebelum menyimpan"
                    : "Simpan & enkripsi konfigurasi AI"
                }
                className="h-9 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>Simpan &amp; Kunci</span>
              </button>
            </div>
          </div>
          {!canSave && (
            <p className="text-[10px] text-amber-700 text-right">
              Wajib klik <strong>Uji Koneksi AI</strong> terlebih dahulu hingga berhasil sebelum menyimpan.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
