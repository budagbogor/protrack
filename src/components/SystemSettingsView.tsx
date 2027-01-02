import React, { useEffect, useState } from "react";
import { NumericInput } from "./NumericInput";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cloud,
  Database,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import type { AppSessionUser } from "../types/actionPlan";
import type { PublicAiConfigStatus } from "./AiProviderModal";
import type { NeonSessionUser } from "./NeonAuthModal";
import { UserManagementPanel } from "./UserManagementPanel";

interface EmailVaultStatus {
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
  source: "vault" | "env" | "none";
  keyFingerprint: string | null;
  keyLength: number;
}

interface WhatsappVaultStatus {
  configured: boolean;
  provider: "fonnte";
  countryCode: string;
  defaultGroupConfigured: boolean;
  defaultGroupMasked: string | null;
  source: "vault" | "env" | "none";
  keyFingerprint: string | null;
  keyLength: number;
}

interface EmailLogItem {
  id: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  triggerMode: string;
  status: string;
  errorMessage: string | null;
}

interface WaLogItem {
  id: string;
  recipientName: string;
  recipientTarget: string;
  projectTitle: string;
  targetType: string;
  triggerMode: string;
  status: string;
  errorMessage: string | null;
}

interface SystemSettingsViewProps {
  currentUser: AppSessionUser;
  departments: string[];
  aiConfigStatus: PublicAiConfigStatus | null;
  dbSyncState: "loading" | "synced" | "saving" | "error";
  neonUser: NeonSessionUser | null;
  realtimeStatus: string;
  neonSyncing: boolean;
  tasksCount: number;
  projectsCount: number;
  onOpenAiProviderModal: () => void;
  onOpenNeonModal: () => void;
  onSyncNeonNow: () => void;
  onExportPdf: () => void;
  onExportExcel: () => void;
  onImportExcelClick: () => void;
  onClearAllTasks: () => void;
}

type SettingsTab = "ai" | "messaging" | "users" | "neon" | "backup";

function maskEmailDisplay(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "••••••";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${local.slice(0, 2)}${"*".repeat(Math.max(3, local.length - 2))}@${domain}`;
}

export function SystemSettingsView({
  currentUser,
  departments,
  aiConfigStatus,
  dbSyncState,
  neonUser,
  realtimeStatus,
  neonSyncing,
  tasksCount,
  projectsCount,
  onOpenAiProviderModal,
  onOpenNeonModal,
  onSyncNeonNow,
  onExportPdf,
  onExportExcel,
  onImportExcelClick,
  onClearAllTasks,
}: SystemSettingsViewProps) {
  const isAdminOrAbove =
    currentUser.role === "super_admin" || currentUser.role === "admin";
  const [tab, setTab] = useState<SettingsTab>("ai");
  const activeTab: SettingsTab = isAdminOrAbove ? tab : "users";

  // Messaging Vault state (Resend + Fonnte + Autopilot)
  const [emailStatus, setEmailStatus] = useState<EmailVaultStatus | null>(null);
  const [waStatus, setWaStatus] = useState<WhatsappVaultStatus | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailLogItem[]>([]);
  const [waLogs, setWaLogs] = useState<WaLogItem[]>([]);
  const [loadingMsgCfg, setLoadingMsgCfg] = useState(false);

  // Email form
  const [resendKeyDraft, setResendKeyDraft] = useState("");
  const [replacingResendKey, setReplacingResendKey] = useState(false);
  const [fromName, setFromName] = useState("LaunchTrack AI Manager");
  const [fromAddress, setFromAddress] = useState("onboarding@resend.dev");
  const [managerEmail, setManagerEmail] = useState("");
  const [replacingManagerEmail, setReplacingManagerEmail] = useState(false);
  const [autopilotEnabled, setAutopilotEnabled] = useState(false);
  const [autopilotSendHour, setAutopilotSendHour] = useState(8);
  const [autopilotIntervalMinutes, setAutopilotIntervalMinutes] = useState(60);
  const [savingEmail, setSavingEmail] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{ tone: "ok" | "err" | "info"; text: string } | null>(null);

  // WhatsApp form
  const [fonnteTokenDraft, setFonnteTokenDraft] = useState("");
  const [replacingFonnteToken, setReplacingFonnteToken] = useState(false);
  const [waCountryCode, setWaCountryCode] = useState("62");
  const [waDefaultGroupId, setWaDefaultGroupId] = useState("");
  const [replacingGroupId, setReplacingGroupId] = useState(false);
  const [savingWa, setSavingWa] = useState(false);
  const [testWaTarget, setTestWaTarget] = useState("");
  const [testingWa, setTestingWa] = useState(false);
  const [fetchingGroups, setFetchingGroups] = useState(false);
  const [waGroups, setWaGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [waNotice, setWaNotice] = useState<{ tone: "ok" | "err" | "info"; text: string } | null>(null);

  // Autopilot trigger & logs
  const [runningAutopilot, setRunningAutopilot] = useState(false);
  const [autopilotNotice, setAutopilotNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [logView, setLogView] = useState<"email" | "whatsapp">("email");

  // Reset confirmation
  const [confirmReset, setConfirmReset] = useState(false);

  const loadMessagingStatus = async () => {
    setLoadingMsgCfg(true);
    try {
      const [cfgRes, eLogRes, wLogRes] = await Promise.all([
        fetch("/api/messaging-config/status").catch(() => null),
        fetch("/api/email/status").catch(() => null),
        fetch("/api/whatsapp/status").catch(() => null),
      ]);
      if (cfgRes?.ok) {
        const data = await cfgRes.json();
        if (data?.email) {
          const e = data.email as EmailVaultStatus;
          setEmailStatus(e);
          setFromName(e.fromName || "LaunchTrack AI Manager");
          setFromAddress(e.fromAddress || "onboarding@resend.dev");
          setReplacingManagerEmail(!e.managerEmailConfigured);
          setAutopilotEnabled(Boolean(e.autopilotEnabled));
          setAutopilotSendHour(e.autopilotSendHour ?? 8);
          setAutopilotIntervalMinutes(e.autopilotIntervalMinutes ?? 60);
          setReplacingResendKey(!e.configured);
        }
        if (data?.whatsapp) {
          const w = data.whatsapp as WhatsappVaultStatus;
          setWaStatus(w);
          setWaCountryCode(w.countryCode || "62");
          setReplacingGroupId(!w.defaultGroupConfigured);
          setReplacingFonnteToken(!w.configured);
        }
      }
      if (eLogRes?.ok) {
        const eData = await eLogRes.json();
        if (Array.isArray(eData?.recentLogs)) setEmailLogs(eData.recentLogs as EmailLogItem[]);
      }
      if (wLogRes?.ok) {
        const wData = await wLogRes.json();
        if (Array.isArray(wData?.recentLogs)) setWaLogs(wData.recentLogs as WaLogItem[]);
      }
    } finally {
      setLoadingMsgCfg(false);
    }
  };

  useEffect(() => {
    if (isAdminOrAbove) void loadMessagingStatus();
  }, [isAdminOrAbove]);

  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    setEmailNotice(null);
    try {
      const keepExisting = Boolean(emailStatus?.configured) && !replacingResendKey && !resendKeyDraft.trim();
      const keepExistingMgrEmail =
        Boolean(emailStatus?.managerEmailConfigured) && !replacingManagerEmail && !managerEmail.trim();
      const res = await fetch("/api/messaging-config/email/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: resendKeyDraft.trim() || undefined,
          keepExistingKey: keepExisting,
          fromName: fromName.trim(),
          fromAddress: fromAddress.trim(),
          managerEmail: managerEmail.trim(),
          keepExistingManagerEmail: keepExistingMgrEmail,
          autopilotEnabled,
          autopilotSendHour: Number(autopilotSendHour),
          autopilotIntervalMinutes: Number(autopilotIntervalMinutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan kredensial email.");
      if (data.email) setEmailStatus(data.email as EmailVaultStatus);
      setResendKeyDraft("");
      setManagerEmail("");
      setReplacingResendKey(!data.email?.configured);
      setReplacingManagerEmail(!data.email?.managerEmailConfigured);
      setEmailNotice({
        tone: "ok",
        text: "Kredensial Email (Resend) & jadwal Autopilot berhasil dienkripsi dan disimpan ke Neon DB.",
      });
    } catch (err) {
      setEmailNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan kredensial email.",
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleDeleteEmailVault = async () => {
    setSavingEmail(true);
    try {
      const res = await fetch("/api/messaging-config/email", { method: "DELETE" });
      const data = await res.json();
      if (data.email) setEmailStatus(data.email as EmailVaultStatus);
      setResendKeyDraft("");
      setReplacingResendKey(!data.email?.configured);
      setEmailNotice({ tone: "info", text: "Kredensial Email dari Neon Vault telah dihapus." });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailTo.trim()) return;
    setTestingEmail(true);
    setEmailNotice(null);
    try {
      const res = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: testEmailTo.trim(),
          apiKey: resendKeyDraft.trim() || undefined,
          fromName: fromName.trim() || undefined,
          fromAddress: fromAddress.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim email tes.");
      setEmailNotice({
        tone: "ok",
        text: `Email tes berhasil dikirim ke ${testEmailTo.trim()} via Resend!`,
      });
      void loadMessagingStatus();
    } catch (err) {
      setEmailNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim email tes.",
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleSaveWaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWa(true);
    setWaNotice(null);
    try {
      const keepExisting = Boolean(waStatus?.configured) && !replacingFonnteToken && !fonnteTokenDraft.trim();
      const keepExistingGroup =
        Boolean(waStatus?.defaultGroupConfigured) && !replacingGroupId && !waDefaultGroupId.trim();
      const res = await fetch("/api/messaging-config/whatsapp/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: fonnteTokenDraft.trim() || undefined,
          keepExistingToken: keepExisting,
          countryCode: waCountryCode.trim() || "62",
          defaultGroupId: waDefaultGroupId.trim(),
          keepExistingGroupId: keepExistingGroup,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan kredensial WhatsApp.");
      if (data.whatsapp) setWaStatus(data.whatsapp as WhatsappVaultStatus);
      setFonnteTokenDraft("");
      setWaDefaultGroupId("");
      setReplacingFonnteToken(!data.whatsapp?.configured);
      setReplacingGroupId(!data.whatsapp?.defaultGroupConfigured);
      setWaNotice({
        tone: "ok",
        text: "Kredensial WhatsApp (Fonnte) berhasil dienkripsi dan disimpan ke Neon DB.",
      });
    } catch (err) {
      setWaNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan kredensial WhatsApp.",
      });
    } finally {
      setSavingWa(false);
    }
  };

  const handleDeleteWaVault = async () => {
    setSavingWa(true);
    try {
      const res = await fetch("/api/messaging-config/whatsapp", { method: "DELETE" });
      const data = await res.json();
      if (data.whatsapp) setWaStatus(data.whatsapp as WhatsappVaultStatus);
      setFonnteTokenDraft("");
      setReplacingFonnteToken(!data.whatsapp?.configured);
      setWaNotice({ tone: "info", text: "Kredensial WhatsApp dari Neon Vault telah dihapus." });
    } finally {
      setSavingWa(false);
    }
  };

  const handleFetchGroups = async () => {
    setFetchingGroups(true);
    setWaNotice(null);
    try {
      const res = await fetch("/api/whatsapp/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: fonnteTokenDraft.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengambil daftar grup WA.");
      const list = Array.isArray(data.groups) ? data.groups : [];
      setWaGroups(list);
      setWaNotice({
        tone: list.length > 0 ? "ok" : "info",
        text:
          list.length > 0
            ? `Ditemukan ${list.length} grup WhatsApp dari perangkat Fonnte.`
            : "Belum ada grup ditemukan. Pastikan nomor bot sudah dimasukkan ke Grup WA.",
      });
    } catch (err) {
      setWaNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal mengambil daftar grup WA.",
      });
    } finally {
      setFetchingGroups(false);
    }
  };

  const handleTestWa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testWaTarget.trim()) return;
    setTestingWa(true);
    setWaNotice(null);
    try {
      const res = await fetch("/api/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: testWaTarget.trim(),
          token: fonnteTokenDraft.trim() || undefined,
          countryCode: waCountryCode.trim() || "62",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim WA tes.");
      setWaNotice({
        tone: "ok",
        text: `Pesan WhatsApp tes berhasil dikirim ke ${data.target} via Fonnte!`,
      });
      setLogView("whatsapp");
      void loadMessagingStatus();
    } catch (err) {
      setWaNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim WA tes.",
      });
    } finally {
      setTestingWa(false);
    }
  };

  const handleRunAutopilot = async (dryRun: boolean) => {
    setRunningAutopilot(true);
    setAutopilotNotice(null);
    try {
      const res = await fetch("/api/email/autopilot-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Gagal menjalankan autopilot.");
      setAutopilotNotice({
        tone: "ok",
        text: dryRun
          ? `Simulasi selesai: ${data.projectsScanned} proyek dipindai, ${data.emailsPlanned} draf pengingat terdeteksi.`
          : `Autopilot selesai: Email ${data.emailsSent} terkirim (${data.emailsSkipped} skip, ${data.emailsFailed} gagal) | WA ${data.waSent || 0} terkirim (${data.waSkipped || 0} skip, ${data.waFailed || 0} gagal).`,
      });
      void loadMessagingStatus();
    } catch (err) {
      setAutopilotNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal menjalankan autopilot.",
      });
    } finally {
      setRunningAutopilot(false);
    }
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeOk?: boolean;
  }> = [
    {
      id: "ai",
      label: "AI Provider & Model",
      icon: Sparkles,
      badge: aiConfigStatus?.configured ? "Aktif" : "Atur",
      badgeOk: Boolean(aiConfigStatus?.configured),
    },
    {
      id: "messaging",
      label: "Email & WhatsApp (Auto)",
      icon: Mail,
      badge:
        emailStatus?.configured || waStatus?.configured
          ? `${emailStatus?.configured ? "Email" : ""}${emailStatus?.configured && waStatus?.configured ? "+" : ""}${waStatus?.configured ? "WA" : ""}`
          : "Belum",
      badgeOk: Boolean(emailStatus?.configured || waStatus?.configured),
    },
    {
      id: "users",
      label: "Pengguna & Akses",
      icon: Users,
    },
    {
      id: "neon",
      label: "Neon DB & Cloud",
      icon: Cloud,
      badge: dbSyncState === "synced" ? "Tersinkron" : dbSyncState === "error" ? "Offline" : "Proses",
      badgeOk: dbSyncState === "synced",
    },
    {
      id: "backup",
      label: "Cadangan & Reset Data",
      icon: Database,
    },
  ];

  const visibleTabs = isAdminOrAbove
    ? tabs
    : tabs.filter((item) => item.id === "users" || item.id === "backup");

  return (
    <div className="w-full space-y-6">
      {/* Header Summary */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">
              Pusat Pengaturan Sistem &amp; Kredensial
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh kredensial disamarkan, terenkripsi (AES-256-GCM) di Neon DB, dan tidak dapat disalin. Pengaturan jadwal proyek ada di menu <strong>Konfigurasi Proyek</strong>.
            </p>
          </div>
        </div>
        {isAdminOrAbove && (
          <button
            type="button"
            onClick={() => void loadMessagingStatus()}
            disabled={loadingMsgCfg}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200/90 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingMsgCfg ? "animate-spin" : ""}`} />
            <span>Muat Ulang Status</span>
          </button>
        )}
      </section>

      {/* Tabs */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-1 overflow-x-auto">
        {visibleTabs.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                    isActive
                      ? "bg-white/20 text-white"
                      : item.badgeOk
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI Provider & Model */}
      {isAdminOrAbove && activeTab === "ai" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-8 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-600" />
                  <span>Provider, Base URL, API Key &amp; Model AI</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Mendukung Google Gemini, OpenAI, OpenRouter, Anthropic Claude, DeepSeek, Groq, dan Custom / Ollama.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border shrink-0 ${
                  aiConfigStatus?.configured
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {aiConfigStatus?.configured ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>{aiConfigStatus?.configured ? "AI Aktif Global" : "Belum Dikonfigurasi"}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Provider Aktif</div>
                <div className="font-bold text-slate-900">
                  {aiConfigStatus?.providerLabel || "Google Gemini"}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Model AI</div>
                <div className="font-mono font-bold text-slate-900 truncate">
                  {aiConfigStatus?.model || "-"}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Sumber Kredensial</div>
                <div className="font-semibold text-slate-900">
                  {aiConfigStatus?.source === "vault"
                    ? "Neon Encrypted Vault"
                    : aiConfigStatus?.source === "env"
                    ? "Env Server (Global)"
                    : "Belum Ada"}
                </div>
              </div>
              <div
                className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1 select-none"
                onCopy={(e) => e.preventDefault()}
                onCut={(e) => e.preventDefault()}
              >
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Fingerprint &amp; Webhook</div>
                <div className="font-mono text-slate-700 truncate">
                  {aiConfigStatus?.keyFingerprint || "Tanpa Key"} ·{" "}
                  {aiConfigStatus?.webhookConfigured ? "Webhook Aktif" : "No Webhook"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenAiProviderModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer shadow-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Atur / Uji Koneksi Provider &amp; API Key AI</span>
              </button>
              <p className="text-[11px] text-slate-500">
                Wajib <strong>Uji Koneksi AI</strong> berhasil sebelum menyimpan kunci baru (write-only AES-256-GCM).
              </p>
            </div>
          </section>

          <aside className="xl:col-span-4 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">
                Arsitektur Keamanan &amp; Cakupan Global
              </h3>
            </div>
            <ul className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-900">Write-Only AES-256-GCM:</strong> API key dienkripsi sebelum disimpan ke Neon DB dan tidak pernah dikirim ulang ke browser.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-900">Berlaku Global &amp; Serverless:</strong> Satu konfigurasi aktif otomatis dipakai seluruh proyek, pengguna, dan instance Vercel.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-900">Multi-Provider Fleksibel:</strong> Bebas berpindah antara Gemini, OpenAI, OpenRouter, Claude, DeepSeek, Groq, atau Ollama lokal.
                </span>
              </li>
            </ul>
            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
              {["Gemini", "OpenAI", "OpenRouter", "Claude", "DeepSeek", "Groq", "Ollama"].map((name) => (
                <span
                  key={name}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 rounded-full"
                >
                  {name}
                </span>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: Email (Resend), WhatsApp (Fonnte) & Autopilot */}
      {isAdminOrAbove && activeTab === "messaging" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Email Resend Config */}
          <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Kredensial Email Otomatis (Resend) &amp; Autopilot
                </h3>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  emailStatus?.configured
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {emailStatus?.configured
                  ? `Aktif (${emailStatus.source === "vault" ? "Neon Vault" : "Env Server"})`
                  : "Belum Diatur"}
              </span>
            </div>

            <form onSubmit={(e) => void handleSaveEmailConfig(e)} className="space-y-3" autoComplete="off">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">RESEND_API_KEY</label>
                {emailStatus?.configured && !replacingResendKey ? (
                  <div
                    className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2 text-xs select-none"
                    onCopy={(e) => e.preventDefault()}
                    onCut={(e) => e.preventDefault()}
                  >
                    <div className="text-emerald-800">
                      <span className="font-semibold">Terkunci &amp; Terenkripsi</span>{" "}
                      <span className="font-mono text-[11px]">
                        ({emailStatus.keyFingerprint} · {emailStatus.keyLength} karakter)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReplacingResendKey(true)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-white border border-emerald-300 text-emerald-800 rounded cursor-pointer"
                      >
                        Ganti
                      </button>
                      {emailStatus.source === "vault" && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteEmailVault()}
                          className="p-1 text-red-600 bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                          title="Hapus kredensial email dari Neon Vault"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <input
                    type="text"
                    name="launchtrack-resend-key"
                    autoComplete="off"
                    value={resendKeyDraft}
                    onChange={(e) => setResendKeyDraft(e.target.value)}
                    onCopy={(e) => e.preventDefault()}
                    onCut={(e) => e.preventDefault()}
                    placeholder="Tempel RESEND_API_KEY (re_...) di sini..."
                    className="masked-secret-input select-none w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Pengirim
                  </label>
                  <input
                    type="text"
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Email Pengirim
                  </label>
                  <input
                    type="email"
                    value={fromAddress}
                    onChange={(e) => setFromAddress(e.target.value)}
                    placeholder="onboarding@resend.dev"
                    className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Email Manajer / PMO (Ringkasan Harian)
                  </label>
                  {emailStatus?.managerEmailConfigured && !replacingManagerEmail ? (
                    <div
                      className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs select-none"
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                    >
                      <span className="font-mono text-slate-700 truncate">
                        {emailStatus.managerEmailMasked}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplacingManagerEmail(true)}
                        className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer shrink-0"
                      >
                        Ganti
                      </button>
                    </div>
                  ) : (
                    <input
                      type="email"
                      value={managerEmail}
                      onChange={(e) => setManagerEmail(e.target.value)}
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                      placeholder="opsional: pmo@perusahaan.com"
                      className="masked-secret-input select-none w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autopilotEnabled}
                    onChange={(e) => setAutopilotEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Aktifkan Autopilot Otomatis</span>
                </label>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Jam Kirim Harian (0–23)
                  </label>
                  <NumericInput
                    integer
                    min={0}
                    max={23}
                    value={autopilotSendHour}
                    fallbackValue={8}
                    placeholder="8"
                    onValueChange={setAutopilotSendHour}
                    className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Interval Cek (menit)
                  </label>
                  <NumericInput
                    integer
                    min={15}
                    max={1440}
                    value={autopilotIntervalMinutes}
                    fallbackValue={60}
                    placeholder="60"
                    onValueChange={setAutopilotIntervalMinutes}
                    className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  {fromAddress.toLowerCase().endsWith("@resend.dev")
                    ? "Mode sandbox Resend: tes hanya masuk ke email pemilik akun Resend."
                    : "Menggunakan domain pengirim kustom."}
                </span>
                <button
                  type="submit"
                  disabled={savingEmail}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>Simpan Pengaturan Email</span>
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => void handleTestEmail(e)}
              className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="email"
                required
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="Masukkan email tujuan untuk uji kirim Resend..."
                className="flex-1 h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={testingEmail}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
              >
                {testingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Uji Kirim Email</span>
              </button>
            </form>

            {emailNotice && (
              <div
                className={`p-2.5 rounded-lg border text-xs font-medium ${
                  emailNotice.tone === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : emailNotice.tone === "err"
                    ? "bg-red-50 border-red-200 text-red-800"
                    : "bg-blue-50 border-blue-200 text-blue-800"
                }`}
              >
                {emailNotice.text}
              </div>
            )}
          </section>

          {/* WhatsApp Fonnte Config */}
          <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Kredensial WhatsApp Otomatis (Fonnte)
                </h3>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  waStatus?.configured
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {waStatus?.configured
                  ? `Aktif (${waStatus.source === "vault" ? "Neon Vault" : "Env Server"})`
                  : "Belum Diatur"}
              </span>
            </div>

            <form onSubmit={(e) => void handleSaveWaConfig(e)} className="space-y-3" autoComplete="off">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  FONNTE_TOKEN (dari dashboard fonnte.com setelah scan QR)
                </label>
                {waStatus?.configured && !replacingFonnteToken ? (
                  <div
                    className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2 text-xs select-none"
                    onCopy={(e) => e.preventDefault()}
                    onCut={(e) => e.preventDefault()}
                  >
                    <div className="text-emerald-800">
                      <span className="font-semibold">Terkunci &amp; Terenkripsi</span>{" "}
                      <span className="font-mono text-[11px]">
                        ({waStatus.keyFingerprint} · {waStatus.keyLength} karakter)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReplacingFonnteToken(true)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-white border border-emerald-300 text-emerald-800 rounded cursor-pointer"
                      >
                        Ganti
                      </button>
                      {waStatus.source === "vault" && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteWaVault()}
                          className="p-1 text-red-600 bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                          title="Hapus kredensial WhatsApp dari Neon Vault"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <input
                    type="text"
                    name="launchtrack-fonnte-token"
                    autoComplete="off"
                    value={fonnteTokenDraft}
                    onChange={(e) => setFonnteTokenDraft(e.target.value)}
                    onCopy={(e) => e.preventDefault()}
                    onCut={(e) => e.preventDefault()}
                    placeholder="Tempel Token perangkat Fonnte di sini..."
                    className="masked-secret-input select-none w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kode Negara Default
                  </label>
                  <input
                    type="text"
                    value={waCountryCode}
                    onChange={(e) => setWaCountryCode(e.target.value)}
                    placeholder="62"
                    className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-600">
                      ID Grup WhatsApp Default (Opsional)
                    </label>
                    <button
                      type="button"
                      disabled={fetchingGroups}
                      onClick={() => void handleFetchGroups()}
                      className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {fetchingGroups ? "Memuat..." : "Ambil Daftar Grup WA"}
                    </button>
                  </div>
                  {waStatus?.defaultGroupConfigured && !replacingGroupId ? (
                    <div
                      className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs select-none"
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                    >
                      <span className="font-mono text-slate-700 truncate">
                        {waStatus.defaultGroupMasked}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplacingGroupId(true)}
                        className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer shrink-0"
                      >
                        Ganti
                      </button>
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={waDefaultGroupId}
                      onChange={(e) => setWaDefaultGroupId(e.target.value)}
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                      placeholder="Contoh: 120363xxxxxx@g.us"
                      className="masked-secret-input select-none w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
              </div>

              {waGroups.length > 0 && (
                <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                  {waGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setReplacingGroupId(true);
                        setWaDefaultGroupId(g.id);
                        setTestWaTarget(g.id);
                      }}
                      className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded text-left hover:bg-emerald-100/50 cursor-pointer select-none"
                      onCopy={(e) => e.preventDefault()}
                    >
                      <div className="text-[11px] font-semibold text-slate-800 truncate">{g.name}</div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">
                        ••••{g.id.slice(-10)}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingWa}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingWa ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>Simpan Pengaturan WhatsApp</span>
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => void handleTestWa(e)}
              className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                required
                value={testWaTarget}
                onChange={(e) => setTestWaTarget(e.target.value)}
                placeholder="62812... / 0812... atau ID grup ...@g.us"
                className="flex-1 h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={testingWa}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
              >
                {testingWa ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageCircle className="w-3.5 h-3.5" />}
                <span>Uji Kirim WA</span>
              </button>
            </form>

            {waNotice && (
              <div
                className={`p-2.5 rounded-lg border text-xs font-medium ${
                  waNotice.tone === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : waNotice.tone === "err"
                    ? "bg-red-50 border-red-200 text-red-800"
                    : "bg-blue-50 border-blue-200 text-blue-800"
                }`}
              >
                {waNotice.text}
              </div>
            )}
          </section>
          </div>

          {/* Autopilot Execution & Logs */}
          <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Eksekusi Autopilot &amp; Riwayat Pengiriman
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={runningAutopilot}
                  onClick={() => void handleRunAutopilot(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {runningAutopilot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FlaskConical className="w-3.5 h-3.5" />}
                  <span>Simulasi (Dry Run)</span>
                </button>
                <button
                  type="button"
                  disabled={runningAutopilot || (!emailStatus?.configured && !waStatus?.configured)}
                  onClick={() => void handleRunAutopilot(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {runningAutopilot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Jalankan Autopilot &amp; Kirim</span>
                </button>
              </div>
            </div>

            {autopilotNotice && (
              <div
                className={`p-2.5 rounded-lg border text-xs font-medium ${
                  autopilotNotice.tone === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                {autopilotNotice.text}
              </div>
            )}

            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setLogView("email")}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                  logView === "email" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Log Email ({emailLogs.length})
              </button>
              <button
                type="button"
                onClick={() => setLogView("whatsapp")}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                  logView === "whatsapp" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Log WhatsApp ({waLogs.length})
              </button>
            </div>

            {logView === "email" ? (
              emailLogs.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada log email tercatat di Neon DB.</p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {emailLogs.slice(0, 10).map((log) => (
                    <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 truncate">
                          {log.recipientName} <span className="font-normal text-slate-500">&lt;{log.recipientEmail}&gt;</span>
                        </div>
                        <div className="text-slate-500 truncate">{log.subject}</div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          log.status === "sent" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {log.status === "sent" ? "Terkirim" : "Gagal"}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : waLogs.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada log WhatsApp tercatat di Neon DB.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                {waLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">
                        {log.recipientName} <span className="font-mono font-normal text-slate-500">({log.recipientTarget})</span>
                      </div>
                      <div className="text-slate-500 truncate">{log.projectTitle} · {log.targetType}</div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        log.status === "sent" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                      }`}
                    >
                      {log.status === "sent" ? "Terkirim" : "Gagal"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2.5: Pengguna & Hak Akses */}
      {activeTab === "users" && (
        <UserManagementPanel currentUser={currentUser} departments={departments} />
      )}

      {/* TAB 3: Neon DB & Cloud */}
      {isAdminOrAbove && activeTab === "neon" && (
        <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Cloud className="w-4 h-4 text-emerald-600" />
                <span>Neon Postgres, Auth &amp; Realtime Sync</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Seluruh data proyek, rencana kerja, member, diskusi, log pengiriman, dan kredensial terenkripsi tersimpan otomatis di Neon DB.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border ${
                dbSyncState === "synced"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : dbSyncState === "error"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {dbSyncState === "synced"
                  ? "Neon DB · Tersinkron"
                  : dbSyncState === "saving"
                  ? "Menyimpan..."
                  : dbSyncState === "loading"
                  ? "Memuat..."
                  : "Offline / Error"}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div
              className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 select-none"
              onCopy={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">Akun / Workspace</div>
              <div className="font-bold text-slate-900 truncate">
                {neonUser ? neonUser.name || maskEmailDisplay(neonUser.email) : "Workspace Default"}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {neonUser ? maskEmailDisplay(neonUser.email) : "Bisa login untuk workspace pribadi"}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-500">Status Realtime</div>
              <div className="font-bold text-slate-900">{realtimeStatus}</div>
              <div className="text-[11px] text-slate-500">Sinkronisasi antar tab &amp; perangkat</div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-500">Data Tersimpan</div>
              <div className="font-mono font-bold text-slate-900">
                {projectsCount} proyek · {tasksCount} rencana
              </div>
              <div className="text-[11px] text-slate-500">Di proyek aktif saat ini</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={neonSyncing}
              onClick={onSyncNeonNow}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${neonSyncing ? "animate-spin" : ""}`} />
              <span>Sinkronkan Sekarang</span>
            </button>
            <button
              type="button"
              onClick={onOpenNeonModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-emerald-600" />
              <span>{neonUser ? "Kelola Akun Neon Auth" : "Login / Daftar Akun Neon"}</span>
            </button>
          </div>
        </section>
      )}

      {/* TAB 4: Cadangan & Reset Data */}
      {activeTab === "backup" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-600" />
                <span>Cadangan &amp; Ekspor / Impor Data</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Simpan laporan eksekutif PDF atau cadangkan/impor rencana kerja dalam format Excel (.xlsx).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={onExportPdf}
                className="flex flex-col items-start gap-2.5 p-4 text-left bg-rose-50/50 border border-rose-200/80 hover:bg-rose-50 rounded-xl cursor-pointer transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-white border border-rose-200 text-rose-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Laporan PDF</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Ringkasan grafik &amp; analisa</div>
                </div>
              </button>
              <button
                type="button"
                onClick={onExportExcel}
                className="flex flex-col items-start gap-2.5 p-4 text-left bg-emerald-50/50 border border-emerald-200/80 hover:bg-emerald-50 rounded-xl cursor-pointer transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-white border border-emerald-200 text-emerald-600 flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Ekspor Excel</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Cadangan lengkap (.xlsx)</div>
                </div>
              </button>
              <button
                type="button"
                onClick={onImportExcelClick}
                className="flex flex-col items-start gap-2.5 p-4 text-left bg-slate-50/80 border border-slate-200/90 hover:bg-slate-100/80 rounded-xl cursor-pointer transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center">
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Impor Excel</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Pulihkan rencana (.xlsx)</div>
                </div>
              </button>
            </div>
          </section>

          <section className="xl:col-span-5 bg-red-50/70 border border-red-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-red-900">
                  Reset &amp; Hapus Seluruh Data Proyek
                </h3>
                <p className="text-xs text-red-800 mt-1 leading-relaxed">
                  Tindakan ini akan menghapus seluruh proyek dan rencana kerja ({projectsCount} proyek, {tasksCount} rencana aktif) secara permanen dari Neon DB. Pastikan Anda sudah mengekspor cadangan Excel/PDF bila diperlukan.
                </p>
              </div>
            </div>
            {confirmReset ? (
              <div className="flex flex-wrap items-center gap-2 pt-1 pl-7">
                <span className="text-xs font-bold text-red-900">
                  Yakin ingin mengosongkan seluruh data?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllTasks();
                    setConfirmReset(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Ya, Hapus Semua Sekarang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <div className="pl-7 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Kosongkan Seluruh Data</span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
