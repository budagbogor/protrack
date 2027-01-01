import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BellRing,
  Bot,
  Check,
  Clock,
  Copy,
  FlaskConical,
  KeyRound,
  ListChecks,
  Loader2,
  Mail,
  MailCheck,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Webhook,
} from "lucide-react";
import {
  ActionTask,
  ProjectConfig,
  RoleScope,
  TeamMember,
  TeamNotification,
} from "../types/actionPlan";
import type { PublicAiConfigStatus } from "./AiProviderModal";
import { computeDiagnostics, formatDateIndo } from "../utils/trackerAnalytics";

interface AgentWarning {
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  department: string;
  pic: string;
  taskIds: string[];
}

interface AgentPushMessage {
  recipientName: string;
  department: string;
  urgency: "Tinggi" | "Sedang" | "Rendah";
  escalationLevel?: 1 | 2 | 3;
  taskIds: string[];
  title: string;
  message: string;
}

interface GoLiveForecast {
  targetGoLiveDate: string;
  projectedGoLiveDate: string;
  estimatedDelayDays: number;
  riskLevel: "Tepat Waktu" | "Berisiko Mundur" | "Kritis Mundur";
  actualPct: number;
  expectedPct: number;
  velocityRatio: number;
  overdueCount: number;
  slippedBaselineCount: number;
  summary: string;
}

interface MemberWorkloadItem {
  name: string;
  department: string;
  role: string;
  capacityPct: number;
  activeTaskCount: number;
  criticalTaskCount: number;
  utilizationPct: number;
  status: "Overload" | "Optimal" | "Tersedia";
}

interface ReallocationSuggestion {
  taskId: string;
  taskTitle: string;
  department: string;
  fromPic: string;
  toPic: string;
  fromLoadPct: number;
  toLoadPct: number;
  reason: string;
}

interface StaleTaskAlert {
  taskId: string;
  title: string;
  pic: string;
  department: string;
  progress: number;
  deadline: string;
  stagnantDays: number;
  reminderCount: number;
  escalationLevel: 1 | 2 | 3;
  reason: string;
}

interface ProjectIntelligencePublic {
  goLiveForecast: GoLiveForecast;
  workloadSummary: MemberWorkloadItem[];
  overloadedMembers: MemberWorkloadItem[];
  reallocationSuggestions: ReallocationSuggestion[];
  staleTasks: StaleTaskAlert[];
  escalations: StaleTaskAlert[];
}

interface AgentManageResult {
  mode: "ai" | "rule-based";
  provider?: string;
  model?: string;
  healthStatus: "Sehat" | "Perlu Perhatian" | "Kritis";
  executiveSummary: string;
  warnings: AgentWarning[];
  pushMessages: AgentPushMessage[];
  recommendations: string[];
  warningNote?: string;
  intelligence?: ProjectIntelligencePublic;
}

interface ReminderDraft {
  department: string;
  pic: string;
  urgency: string;
  taskTitles: string[];
  whatsappMessage: string;
}

interface RemindersResponseData {
  summary: string;
  reminders: ReminderDraft[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface PublicEmailConfigStatus {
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

interface EmailDispatchLogRow {
  id: string;
  projectId: string;
  projectTitle: string;
  recipientName: string;
  recipientEmail: string;
  department: string;
  subject: string;
  urgency: string;
  triggerMode: "manual" | "batch" | "autopilot" | "test";
  status: "sent" | "failed" | "skipped";
  errorMessage: string | null;
  createdAt: string;
}

interface PublicWhatsappConfigStatus {
  configured: boolean;
  provider: "fonnte";
  countryCode: string;
  defaultGroupConfigured: boolean;
  defaultGroupMasked: string | null;
}

interface WhatsappDispatchLogRow {
  id: string;
  projectId: string;
  projectTitle: string;
  recipientName: string;
  recipientTarget: string;
  targetType: "personal" | "group";
  department: string;
  urgency: string;
  triggerMode: "manual" | "batch" | "autopilot" | "test";
  status: "sent" | "failed" | "skipped";
  errorMessage: string | null;
  createdAt: string;
}

interface AutopilotCycleSummary {
  ok: boolean;
  dryRun: boolean;
  projectsScanned: number;
  emailsSent: number;
  emailsPlanned: number;
  emailsSkipped: number;
  emailsFailed: number;
  missingEmailPics: string[];
  waSent?: number;
  waSkipped?: number;
  waFailed?: number;
  missingPhonePics?: string[];
  waConfigured?: boolean;
  error?: string;
}

interface AiMonitoringPanelProps {
  projectId?: string;
  tasks: ActionTask[];
  activeScope: RoleScope;
  simulatedDate: string;
  projectConfig: ProjectConfig;
  teamMembers?: TeamMember[];
  aiConfigStatus?: PublicAiConfigStatus | null;
  onOpenAiProviderModal?: () => void;
  onPushNotification?: (notif: Omit<TeamNotification, "id" | "createdAt" | "read">) => void;
  onReassignTask?: (taskId: string, newPic: string) => void;
  onOpenUpdateModal: (task: ActionTask) => void;
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMarkdown({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith("### ")) {
          return (
            <h4
              key={idx}
              className="text-sm font-semibold text-slate-900 pt-2"
            >
              {renderInlineBold(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith("## ") || line.startsWith("# ")) {
          const clean = line.replace(/^#+\s+/, "");
          return (
            <h3
              key={idx}
              className="text-base font-bold text-slate-900 pt-2 border-b border-slate-100 pb-1"
            >
              {renderInlineBold(clean)}
            </h3>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-blue-700 font-bold mt-0.5">•</span>
              <span>{renderInlineBold(line.replace(/^[-*•]\s+/, ""))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-mono font-semibold text-blue-700 shrink-0">
                {match?.[1]}
              </span>
              <span>{renderInlineBold(match?.[2] || line)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

const SUGGESTED_QUESTIONS = [
  "Departemen dengan risiko keterlambatan tertinggi minggu ini",
  "Susun agenda rapat koordinasi berdasarkan kendala aktif",
  "Dampak keterlambatan divisi tertinggal terhadap target Go-Live",
  "Ringkasan eksekutif kesiapan proyek untuk Direksi",
];

export function AiMonitoringPanel({
  projectId,
  tasks,
  activeScope,
  simulatedDate,
  projectConfig,
  teamMembers = [],
  aiConfigStatus,
  onOpenAiProviderModal,
  onPushNotification,
  onReassignTask,
  onOpenUpdateModal,
}: AiMonitoringPanelProps) {
  const scopedTasks = useMemo(
    () =>
      activeScope === "ALL"
        ? tasks
        : tasks.filter((t) => t.department === activeScope),
    [tasks, activeScope]
  );

  const diagnostics = useMemo(
    () => computeDiagnostics(scopedTasks, simulatedDate, projectConfig),
    [scopedTasks, simulatedDate, projectConfig]
  );

  const [activeBucket, setActiveBucket] = useState<
    "missedStart" | "behindSchedule" | "dueSoonOrOverdue" | "shouldBeDone" | null
  >(null);

  const [activeMode, setActiveMode] = useState<
    "agent" | "audit" | "reminders" | "next_actions" | "chat"
  >("agent");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [agentData, setAgentData] = useState<AgentManageResult | null>(null);
  const [webhookSendingIdx, setWebhookSendingIdx] = useState<number | null>(null);
  const [pushedMsgNote, setPushedMsgNote] = useState<string | null>(null);
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [emailConfig, setEmailConfig] = useState<PublicEmailConfigStatus | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailDispatchLogRow[]>([]);
  const [testEmailAddress, setTestEmailAddress] = useState("");
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [emailPanelNotice, setEmailPanelNotice] = useState<{
    tone: "ok" | "err" | "info";
    text: string;
  } | null>(null);
  const [emailSendingIdx, setEmailSendingIdx] = useState<number | null>(null);
  const [emailSentIndices, setEmailSentIndices] = useState<Record<number, boolean>>({});
  const [isBatchEmailSending, setIsBatchEmailSending] = useState(false);
  const [isAutopilotRunning, setIsAutopilotRunning] = useState(false);
  const [autopilotSummary, setAutopilotSummary] = useState<AutopilotCycleSummary | null>(null);
  const [waConfig, setWaConfig] = useState<PublicWhatsappConfigStatus | null>(null);
  const [waLogs, setWaLogs] = useState<WhatsappDispatchLogRow[]>([]);
  const [testWaTarget, setTestWaTarget] = useState("");
  const [isTestingWa, setIsTestingWa] = useState(false);
  const [waGroups, setWaGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [isFetchingGroups, setIsFetchingGroups] = useState(false);
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [waSendingIdx, setWaSendingIdx] = useState<number | null>(null);
  const [waSentIndices, setWaSentIndices] = useState<Record<number, boolean>>({});
  const [isBatchWaSending, setIsBatchWaSending] = useState(false);
  const [appliedReallocs, setAppliedReallocs] = useState<Record<string, boolean>>({});
  const [logTab, setLogTab] = useState<"email" | "whatsapp">("email");
  const [auditText, setAuditText] = useState<string>("");
  const [nextActionsText, setNextActionsText] = useState<string>("");
  const [remindersData, setRemindersData] =
    useState<RemindersResponseData | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState<"checking" | "ready" | "unconfigured" | "offline">("checking");

  const refreshEmailStatus = async () => {
    try {
      const [emailRes, waRes] = await Promise.all([
        fetch("/api/email/status").catch(() => null),
        fetch("/api/whatsapp/status").catch(() => null),
      ]);
      if (emailRes?.ok) {
        const data = await emailRes.json();
        if (data?.config) setEmailConfig(data.config as PublicEmailConfigStatus);
        if (Array.isArray(data?.recentLogs)) {
          setEmailLogs(data.recentLogs as EmailDispatchLogRow[]);
        }
      }
      if (waRes?.ok) {
        const waData = await waRes.json();
        if (waData?.config) setWaConfig(waData.config as PublicWhatsappConfigStatus);
        if (Array.isArray(waData?.recentLogs)) {
          setWaLogs(waData.recentLogs as WhatsappDispatchLogRow[]);
        }
      }
    } catch {
      // Ignore transient network failure
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("offline"))))
      .then((data) => {
        if (!active) return;
        setAiStatus(data?.aiConfigured ? "ready" : "unconfigured");
      })
      .catch(() => {
        if (!active) return;
        setAiStatus("offline");
      });
    void refreshEmailStatus();
    return () => {
      active = false;
    };
  }, []);

  const runAgentManage = async () => {
    setActiveMode("agent");
    setErrorMsg(null);
    setPushedMsgNote(null);
    setEmailSentIndices({});
    setWaSentIndices({});
    setAppliedReallocs({});
    setIsLoading(true);
    try {
      const response = await fetch("/api/ai/agent-manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || "active-project",
          simulatedDate,
          activeDepartment: activeScope,
          tasks: scopedTasks,
          diagnostics,
          projectConfig,
          teamMembers,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal menjalankan Agen AI.");
      setAgentData(data as AgentManageResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menjalankan Agen AI.");
    } finally {
      setIsLoading(false);
    }
  };

  const findMemberContact = (name: string) => {
    const q = name.trim().toLowerCase();
    return teamMembers.find(
      (m) => m.name.toLowerCase() === q || m.name.toLowerCase().includes(q)
    );
  };

  const dispatchSinglePush = (msg: AgentPushMessage, channels: TeamNotification["channels"]) => {
    if (!onPushNotification) return;
    const member = findMemberContact(msg.recipientName);
    const severity: TeamNotification["severity"] =
      msg.urgency === "Tinggi" ? "critical" : msg.urgency === "Sedang" ? "warning" : "info";
    onPushNotification({
      severity,
      recipientName: msg.recipientName,
      recipientEmail: member?.email,
      recipientPhone: member?.phone,
      department: msg.department,
      taskIds: msg.taskIds,
      title: msg.title,
      message: msg.message,
      channels,
    });
    setPushedMsgNote(`Push notifikasi dikirim ke ${msg.recipientName}.`);
    setTimeout(() => setPushedMsgNote(null), 2600);
  };

  const sendToWebhook = async (msg: AgentPushMessage, idx: number) => {
    setWebhookSendingIdx(idx);
    try {
      const res = await fetch("/api/ai/push-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: msg.title,
          message: msg.message,
          severity: msg.urgency === "Tinggi" ? "critical" : "warning",
          recipientName: msg.recipientName,
          department: msg.department,
          taskIds: msg.taskIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Webhook gagal.");
      dispatchSinglePush(msg, ["in-app", "webhook"]);
      setPushedMsgNote(`Pesan berhasil diteruskan ke Webhook untuk ${msg.recipientName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim webhook.");
    } finally {
      setWebhookSendingIdx(null);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = testEmailAddress.trim();
    if (!target) return;
    setIsTestingEmail(true);
    setEmailPanelNotice(null);
    try {
      const res = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim email tes.");
      setEmailPanelNotice({
        tone: "ok",
        text: `Email tes berhasil dikirim ke ${target} via Resend.`,
      });
      await refreshEmailStatus();
    } catch (err) {
      setEmailPanelNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim email tes.",
      });
      await refreshEmailStatus();
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleRunAutopilot = async (dryRun: boolean) => {
    setIsAutopilotRunning(true);
    setEmailPanelNotice(null);
    setAutopilotSummary(null);
    try {
      const res = await fetch("/api/email/autopilot-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = (await res.json()) as AutopilotCycleSummary;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menjalankan autopilot.");
      }
      setAutopilotSummary(data);
      setEmailPanelNotice({
        tone: "ok",
        text: dryRun
          ? `Simulasi selesai: ${data.projectsScanned} proyek dipindai, ${data.emailsPlanned} draf pengingat terdeteksi.`
          : `Autopilot selesai: Email ${data.emailsSent} terkirim (${data.emailsSkipped} skip, ${data.emailsFailed} gagal) | WA ${data.waSent || 0} terkirim (${data.waSkipped || 0} skip, ${data.waFailed || 0} gagal).`,
      });
      await refreshEmailStatus();
    } catch (err) {
      setEmailPanelNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal menjalankan autopilot.",
      });
    } finally {
      setIsAutopilotRunning(false);
    }
  };

  const sendSingleResendEmail = async (msg: AgentPushMessage, idx: number, toEmail: string) => {
    setEmailSendingIdx(idx);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || "active-project",
          projectTitle: projectConfig.projectTitle || "LaunchTrack",
          recipientName: msg.recipientName,
          recipientEmail: toEmail,
          department: msg.department,
          subject: msg.title,
          message: msg.message,
          urgency: msg.urgency,
          taskIds: msg.taskIds,
          force: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim email.");
      setEmailSentIndices((prev) => ({ ...prev, [idx]: true }));
      dispatchSinglePush(msg, ["in-app", "email"]);
      setPushedMsgNote(`Email otomatis berhasil dikirim ke ${msg.recipientName} (${toEmail}).`);
      await refreshEmailStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim email via Resend.");
      await refreshEmailStatus();
    } finally {
      setEmailSendingIdx(null);
    }
  };

  const sendAllResendEmails = async () => {
    if (!agentData || agentData.pushMessages.length === 0) return;
    setIsBatchEmailSending(true);
    setErrorMsg(null);
    try {
      const items = agentData.pushMessages.map((msg) => {
        const contact = findMemberContact(msg.recipientName);
        return {
          recipientName: msg.recipientName,
          recipientEmail: contact?.email || "",
          department: msg.department,
          subject: msg.title,
          message: msg.message,
          urgency: msg.urgency,
          taskIds: msg.taskIds,
        };
      });
      const res = await fetch("/api/email/send-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || "active-project",
          projectTitle: projectConfig.projectTitle || "LaunchTrack",
          items,
          force: false,
        }),
      });
      const data = await res.json();
      if (!res.ok && data.error) throw new Error(data.error);
      const sentMap: Record<number, boolean> = {};
      if (Array.isArray(data.results)) {
        data.results.forEach((r: { status?: string }, i: number) => {
          if (r.status === "sent") {
            sentMap[i] = true;
            dispatchSinglePush(agentData.pushMessages[i], ["in-app", "email"]);
          }
        });
      }
      setEmailSentIndices((prev) => ({ ...prev, ...sentMap }));
      const missingCount = Array.isArray(data.missingEmail) ? data.missingEmail.length : 0;
      setPushedMsgNote(
        `Ringkasan email batch: ${data.sent || 0} terkirim, ${data.skipped || 0} dilewati (anti-spam), ${missingCount} belum ada email, ${data.failed || 0} gagal.`
      );
      await refreshEmailStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim email massal.");
    } finally {
      setIsBatchEmailSending(false);
    }
  };

  const handleSendTestWa = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = testWaTarget.trim();
    if (!target) return;
    setIsTestingWa(true);
    setEmailPanelNotice(null);
    try {
      const res = await fetch("/api/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim WA tes.");
      setEmailPanelNotice({
        tone: "ok",
        text: `Pesan WhatsApp tes berhasil dikirim ke ${data.target} via Fonnte.`,
      });
      setLogTab("whatsapp");
      await refreshEmailStatus();
    } catch (err) {
      setEmailPanelNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim WA tes.",
      });
      await refreshEmailStatus();
    } finally {
      setIsTestingWa(false);
    }
  };

  const handleFetchWaGroups = async () => {
    setIsFetchingGroups(true);
    setEmailPanelNotice(null);
    try {
      const res = await fetch("/api/whatsapp/groups", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengambil daftar grup WA.");
      const groups = Array.isArray(data.groups) ? data.groups : [];
      setWaGroups(groups);
      setEmailPanelNotice({
        tone: groups.length > 0 ? "ok" : "info",
        text:
          groups.length > 0
            ? `Ditemukan ${groups.length} grup WhatsApp dari perangkat Fonnte.`
            : "Belum ada grup ditemukan. Pastikan nomor bot sudah dimasukkan ke Grup WA.",
      });
    } catch (err) {
      setEmailPanelNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Gagal mengambil daftar grup WA.",
      });
    } finally {
      setIsFetchingGroups(false);
    }
  };

  const sendSingleFonnteWa = async (msg: AgentPushMessage, idx: number, phone: string) => {
    setWaSendingIdx(idx);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || "active-project",
          projectTitle: projectConfig.projectTitle || "LaunchTrack",
          recipientName: msg.recipientName,
          target: phone,
          department: msg.department,
          title: msg.title,
          message: msg.message,
          urgency: msg.urgency,
          taskIds: msg.taskIds,
          force: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim WhatsApp.");
      setWaSentIndices((prev) => ({ ...prev, [idx]: true }));
      dispatchSinglePush(msg, ["in-app", "whatsapp"]);
      setPushedMsgNote(`WhatsApp otomatis berhasil dikirim ke ${msg.recipientName} (${phone}).`);
      await refreshEmailStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim WhatsApp via Fonnte.");
      await refreshEmailStatus();
    } finally {
      setWaSendingIdx(null);
    }
  };

  const sendAllFonnteWa = async () => {
    if (!agentData || agentData.pushMessages.length === 0) return;
    setIsBatchWaSending(true);
    setErrorMsg(null);
    try {
      const items = agentData.pushMessages.map((msg) => {
        const contact = findMemberContact(msg.recipientName);
        return {
          recipientName: msg.recipientName,
          target: contact?.phone || "",
          department: msg.department,
          title: msg.title,
          message: msg.message,
          urgency: msg.urgency,
          taskIds: msg.taskIds,
        };
      });
      const res = await fetch("/api/whatsapp/send-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || "active-project",
          projectTitle: projectConfig.projectTitle || "LaunchTrack",
          items,
          force: false,
        }),
      });
      const data = await res.json();
      if (!res.ok && data.error) throw new Error(data.error);
      const sentMap: Record<number, boolean> = {};
      if (Array.isArray(data.results)) {
        data.results.forEach((r: { status?: string }, i: number) => {
          if (r.status === "sent") {
            sentMap[i] = true;
            dispatchSinglePush(agentData.pushMessages[i], ["in-app", "whatsapp"]);
          }
        });
      }
      setWaSentIndices((prev) => ({ ...prev, ...sentMap }));
      const missingCount = Array.isArray(data.missingPhone) ? data.missingPhone.length : 0;
      setPushedMsgNote(
        `Ringkasan WA batch: ${data.sent || 0} terkirim, ${data.skipped || 0} dilewati (anti-spam), ${missingCount} belum ada no. WA, ${data.failed || 0} gagal.`
      );
      await refreshEmailStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim WhatsApp massal.");
    } finally {
      setIsBatchWaSending(false);
    }
  };

  const runQuickAction = async (
    mode: "audit" | "reminders" | "next_actions"
  ) => {
    setActiveMode(mode);
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          simulatedDate,
          activeDepartment: activeScope,
          tasks: scopedTasks,
          diagnostics,
          projectConfig,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal memproses analisis.");
      }

      if (mode === "audit") {
        setAuditText(data.text || "");
      } else if (mode === "next_actions") {
        setNextActionsText(data.text || "");
      } else if (mode === "reminders") {
        setRemindersData(data.data || null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses permintaan."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const sendChatMessage = async (promptText?: string) => {
    const question = (promptText ?? chatInput).trim();
    if (!question || isChatLoading) return;

    setActiveMode("chat");
    setErrorMsg(null);
    if (!promptText) setChatInput("");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: question,
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setIsChatLoading(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          simulatedDate,
          activeDepartment: activeScope,
          tasks: scopedTasks,
          projectConfig,
          history: chatHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal memperoleh respons.");
      }

      setChatHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply || "Tidak ada respons.",
        },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengirim permintaan."
      );
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleCopyWhatsApp = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2200);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2200);
    }
  };

  const diagnosticCards = [
    {
      key: "missedStart" as const,
      title: "Belum Dimulai (Lewat Jadwal)",
      count: diagnostics.missedStart.length,
      tasks: diagnostics.missedStart,
      tone: "text-red-700",
      border: "border-red-200 bg-red-50/40",
      icon: AlertCircle,
    },
    {
      key: "behindSchedule" as const,
      title: "Progres Tertinggal",
      count: diagnostics.behindSchedule.length,
      tasks: diagnostics.behindSchedule,
      tone: "text-amber-700",
      border: "border-amber-200 bg-amber-50/40",
      icon: Clock,
    },
    {
      key: "dueSoonOrOverdue" as const,
      title: `H-${projectConfig.dueSoonDays} Tenggat / Overdue`,
      count: diagnostics.dueSoonOrOverdue.length,
      tasks: diagnostics.dueSoonOrOverdue,
      tone: "text-red-700",
      border: "border-red-200 bg-red-50/40",
      icon: AlertTriangle,
    },
    {
      key: "shouldBeDone" as const,
      title: "Belum Tuntas (Lewat Tenggat)",
      count: diagnostics.shouldBeDone.length,
      tasks: diagnostics.shouldBeDone,
      tone: "text-slate-800",
      border: "border-slate-200 bg-slate-50",
      icon: ShieldAlert,
    },
  ];

  const activeBucketTasks =
    activeBucket === "missedStart"
      ? diagnostics.missedStart
      : activeBucket === "behindSchedule"
      ? diagnostics.behindSchedule
      : activeBucket === "dueSoonOrOverdue"
      ? diagnostics.dueSoonOrOverdue
      : activeBucket === "shouldBeDone"
      ? diagnostics.shouldBeDone
      : [];

  return (
    <div className="space-y-6">
      {/* Diagnostic Radar Strip */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Deviasi Jadwal per{" "}
            <span className="font-mono text-blue-700">
              {formatDateIndo(simulatedDate, true)}
            </span>
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {activeScope === "ALL" ? "Semua Departemen" : activeScope} ·{" "}
            {scopedTasks.length} rencana kerja
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {diagnosticCards.map((card) => {
            const Icon = card.icon;
            const isSelected = activeBucket === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() =>
                  setActiveBucket(isSelected ? null : card.key)
                }
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  isSelected
                    ? "ring-2 ring-blue-500/40 border-blue-600 bg-white"
                    : card.count > 0
                    ? `${card.border} hover:border-slate-300`
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    {card.title}
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      card.count > 0 ? card.tone : "text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      card.count > 0 ? card.tone : "text-slate-400"
                    }`}
                  >
                    {card.count}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {isSelected ? "Tutup" : "Rincian"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {activeBucket && (
          <div className="pt-3 border-t border-slate-200">
            {activeBucketTasks.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Tidak ada deviasi pada kategori ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {activeBucketTasks.map((t) => (
                  <div
                    key={t.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        <span className="font-mono text-slate-500 mr-2">
                          {t.id}
                        </span>
                        {t.title}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {t.department} · PIC: {t.pic} · {formatDateIndo(t.startDate)} – {formatDateIndo(t.deadline)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {t.progress}%
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenUpdateModal(t)}
                        className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                      >
                        Perbarui
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* AI Analysis & Reminder Controls */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Activity className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Analisis & Pengingat Program
            </h2>
            {aiStatus !== "checking" && (
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded-full border ${
                  aiStatus === "ready"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : aiStatus === "unconfigured"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    aiStatus === "ready"
                      ? "bg-emerald-500"
                      : aiStatus === "unconfigured"
                      ? "bg-amber-500"
                      : "bg-slate-400"
                  }`}
                />
                {aiConfigStatus?.configured
                  ? `${aiConfigStatus.providerLabel} · ${aiConfigStatus.model}`
                  : aiStatus === "ready"
                  ? "AI Siap"
                  : aiStatus === "unconfigured"
                  ? "Mode Aturan (Atur AI Key)"
                  : "Server Offline"}
              </span>
            )}
            {onOpenAiProviderModal && (
              <button
                type="button"
                onClick={onOpenAiProviderModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 cursor-pointer"
              >
                <KeyRound className="w-3 h-3" />
                <span>Provider &amp; Key</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowEmailPanel((prev) => !prev);
                void refreshEmailStatus();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                emailConfig?.configured
                  ? "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100"
                  : "text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100"
              }`}
            >
              <MailCheck className="w-3 h-3" />
              <span>
                {emailConfig?.configured ? "Resend Siap" : "Resend / Email"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEmailPanel((prev) => !prev);
                setLogTab("whatsapp");
                void refreshEmailStatus();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                waConfig?.configured
                  ? "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100"
                  : "text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100"
              }`}
            >
              <MessageCircle className="w-3 h-3" />
              <span>
                {waConfig?.configured ? "Fonnte Siap" : "Fonnte / WA"}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void runAgentManage()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeMode === "agent"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Agen AI Manajer</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => runQuickAction("audit")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeMode === "audit"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Audit Risiko</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => runQuickAction("reminders")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeMode === "reminders"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Draf Pengingat PIC</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => runQuickAction("next_actions")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeMode === "next_actions"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rekomendasi Tindak Lanjut</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode("chat")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeMode === "chat"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Konsultasi Data</span>
            </button>
          </div>
        </div>

        <div className="p-5">
          {showEmailPanel && (
            <div className="mb-5 p-4 rounded-xl border border-slate-200 bg-slate-50/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-blue-700 shrink-0" />
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    Email (Resend), WhatsApp (Fonnte) &amp; Autopilot Lintas Proyek
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshEmailStatus()}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Segarkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEmailPanel(false)}
                    className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Status Resend</div>
                  <div className={`font-semibold ${emailConfig?.configured ? "text-emerald-700" : "text-amber-700"}`}>
                    {emailConfig?.configured ? "API Key Aktif" : "RESEND_API_KEY Belum Diisi"}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {emailConfig?.fromName || "LaunchTrack AI Manager"} &lt;{emailConfig?.fromAddress || "onboarding@resend.dev"}&gt;
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Status Fonnte (WA)</div>
                  <div className={`font-semibold ${waConfig?.configured ? "text-emerald-700" : "text-amber-700"}`}>
                    {waConfig?.configured ? "Token Aktif" : "FONNTE_TOKEN Belum Diisi"}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {projectConfig.whatsappGroupId
                      ? "Grup proyek diatur"
                      : waConfig?.defaultGroupConfigured
                      ? `Grup default: ${waConfig.defaultGroupMasked}`
                      : `Kode negara: +${waConfig?.countryCode || "62"}`}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Ringkasan Manajer</div>
                  <div className="font-semibold text-slate-800">
                    {emailConfig?.managerEmailConfigured
                      ? `Aktif (${emailConfig.managerEmailMasked})`
                      : "Belum Diatur (Opsional)"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Atur MANAGER_EMAIL di file .env
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Jadwal Autopilot</div>
                  <div className="font-semibold text-slate-800">
                    {emailConfig?.autopilotEnabled
                      ? `Aktif (Sen–Jum >= ${String(emailConfig.autopilotSendHour).padStart(2, "0")}:00)`
                      : "Manual / Siap Cron Vercel"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {emailConfig?.cronSecretConfigured ? "CRON_SECRET aktif" : "Anti-spam 1x/hari aktif di Neon DB"}
                  </div>
                </div>
              </div>

              {emailConfig?.isSandboxSender && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                  <strong>Info Sandbox Resend:</strong> Pengirim saat ini memakai{" "}
                  <code className="font-mono bg-amber-100 px-1 rounded">onboarding@resend.dev</code>.
                  Tanpa domain terverifikasi, Resend hanya mengizinkan pengiriman tes ke alamat email pemilik akun Resend Anda.
                  Untuk mengirim ke seluruh email PIC, verifikasi domain di dashboard Resend lalu ubah{" "}
                  <code className="font-mono bg-amber-100 px-1 rounded">EMAIL_FROM_ADDRESS</code> di file <code className="font-mono">.env</code>.
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <form
                  onSubmit={(e) => void handleSendTestEmail(e)}
                  className="p-3 rounded-lg bg-white border border-slate-200 space-y-2"
                >
                  <div className="text-xs font-semibold text-slate-800">Uji Kirim Email (Resend)</div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      required
                      value={testEmailAddress}
                      onChange={(e) => setTestEmailAddress(e.target.value)}
                      placeholder="Email tujuan uji coba..."
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                    <button
                      type="submit"
                      disabled={isTestingEmail}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isTestingEmail ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Tes Email
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={(e) => void handleSendTestWa(e)}
                  className="p-3 rounded-lg bg-white border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">Uji Kirim WA (Fonnte)</span>
                    <button
                      type="button"
                      disabled={isFetchingGroups}
                      onClick={() => void handleFetchWaGroups()}
                      className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {isFetchingGroups ? "Memuat..." : "Ambil Daftar Grup WA"}
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={testWaTarget}
                      onChange={(e) => setTestWaTarget(e.target.value)}
                      placeholder="62812... atau ID @g.us"
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                    <button
                      type="submit"
                      disabled={isTestingWa}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isTestingWa ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MessageCircle className="w-3.5 h-3.5" />
                      )}
                      Tes WA
                    </button>
                  </div>
                </form>

                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">
                    Autopilot Lintas Proyek (Neon DB)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isAutopilotRunning}
                      onClick={() => void handleRunAutopilot(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {isAutopilotRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FlaskConical className="w-3.5 h-3.5" />
                      )}
                      Dry Run
                    </button>
                    <button
                      type="button"
                      disabled={
                        isAutopilotRunning ||
                        (!emailConfig?.configured && !waConfig?.configured)
                      }
                      onClick={() => void handleRunAutopilot(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {isAutopilotRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Jalankan &amp; Kirim
                    </button>
                  </div>
                </div>
              </div>

              {waGroups.length > 0 && (
                <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-900">
                    Daftar Grup WhatsApp Terdeteksi ({waGroups.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                    {waGroups.map((g) => (
                      <div
                        key={g.id}
                        className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-md flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 truncate">{g.name}</div>
                          <div className="font-mono text-[10px] text-slate-500 truncate">{g.id}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(g.id);
                            setTestWaTarget(g.id);
                            setCopiedGroupId(g.id);
                            setTimeout(() => setCopiedGroupId(null), 1800);
                          }}
                          className="px-2 py-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 shrink-0 cursor-pointer"
                        >
                          {copiedGroupId === g.id ? "Tersalin" : "Salin ID"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {emailPanelNotice && (
                <div
                  className={`p-2.5 rounded-lg border text-xs font-medium ${
                    emailPanelNotice.tone === "ok"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : emailPanelNotice.tone === "err"
                      ? "bg-red-50 border-red-200 text-red-800"
                      : "bg-blue-50 border-blue-200 text-blue-800"
                  }`}
                >
                  {emailPanelNotice.text}
                </div>
              )}

              {autopilotSummary && (
                <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                  <span>Proyek dipindai: <strong>{autopilotSummary.projectsScanned}</strong></span>
                  <span>Draf: <strong>{autopilotSummary.emailsPlanned}</strong></span>
                  <span>Email terkirim: <strong className="text-emerald-700">{autopilotSummary.emailsSent}</strong> (skip {autopilotSummary.emailsSkipped}, gagal {autopilotSummary.emailsFailed})</span>
                  <span>WA terkirim: <strong className="text-emerald-700">{autopilotSummary.waSent || 0}</strong> (skip {autopilotSummary.waSkipped || 0}, gagal {autopilotSummary.waFailed || 0})</span>
                  {autopilotSummary.missingEmailPics.length > 0 && (
                    <span className="text-amber-700 w-full">
                      PIC belum punya email: {autopilotSummary.missingEmailPics.join(", ")}
                    </span>
                  )}
                  {(autopilotSummary.missingPhonePics?.length || 0) > 0 && (
                    <span className="text-amber-700 w-full">
                      PIC belum punya no. WA: {autopilotSummary.missingPhonePics!.join(", ")}
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5">
                  <button
                    type="button"
                    onClick={() => setLogTab("email")}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                      logTab === "email"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    Log Email ({emailLogs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogTab("whatsapp")}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                      logTab === "whatsapp"
                        ? "bg-emerald-600 text-white"
                        : "text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    Log WhatsApp ({waLogs.length})
                  </button>
                </div>

                {logTab === "email" ? (
                  emailLogs.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Belum ada riwayat pengiriman email tercatat di Neon DB.
                    </p>
                  ) : (
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                      {emailLogs.slice(0, 10).map((log) => (
                        <div
                          key={log.id}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-slate-800 truncate">
                              {log.recipientName}{" "}
                              <span className="font-normal text-slate-500">
                                &lt;{log.recipientEmail}&gt;
                              </span>
                            </div>
                            <div className="text-slate-500 truncate">{log.subject}</div>
                            {log.errorMessage && (
                              <div className="text-red-600 truncate">{log.errorMessage}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase text-[10px] font-mono">
                              {log.triggerMode}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                log.status === "sent"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : log.status === "failed"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {log.status === "sent"
                                ? "Terkirim"
                                : log.status === "failed"
                                ? "Gagal"
                                : "Dilewati"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : waLogs.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Belum ada riwayat pengiriman WhatsApp tercatat di Neon DB.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                    {waLogs.slice(0, 10).map((log) => (
                      <div
                        key={log.id}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate">
                            {log.recipientName}{" "}
                            <span className="font-mono font-normal text-slate-500">
                              ({log.recipientTarget})
                            </span>
                          </div>
                          <div className="text-slate-500 truncate">
                            {log.projectTitle} · {log.targetType === "group" ? "Grup WA" : "Personal"}
                          </div>
                          {log.errorMessage && (
                            <div className="text-red-600 truncate">{log.errorMessage}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase text-[10px] font-mono">
                            {log.triggerMode}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              log.status === "sent"
                                ? "bg-emerald-100 text-emerald-700"
                                : log.status === "failed"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {log.status === "sent"
                              ? "Terkirim"
                              : log.status === "failed"
                              ? "Gagal"
                              : "Dilewati"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Gagal Memproses Permintaan</p>
                <p className="mt-0.5 text-red-700">{errorMsg}</p>
              </div>
            </div>
          )}

          {pushedMsgNote && (
            <div className="mb-4 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{pushedMsgNote}</span>
            </div>
          )}

          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin mb-2.5" />
              <p className="text-xs font-medium text-slate-700">
                Memproses analisis data per {formatDateIndo(simulatedDate, true)}...
              </p>
            </div>
          ) : activeMode === "agent" ? (
            agentData ? (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          agentData.healthStatus === "Kritis"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : agentData.healthStatus === "Perlu Perhatian"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {agentData.healthStatus}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {agentData.mode === "ai"
                          ? `Ditenagai ${agentData.provider || "AI"} (${agentData.model || ""})`
                          : "Mode Analisis Otomatis Berbasis Aturan"}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 font-medium leading-relaxed">
                      {agentData.executiveSummary}
                    </p>
                    {agentData.warningNote && (
                      <p className="text-[11px] text-amber-700">{agentData.warningNote}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void runAgentManage()}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 shrink-0 cursor-pointer"
                  >
                    Pindai Ulang
                  </button>
                </div>

                {/* Prediksi Dampak Go-Live */}
                {agentData.intelligence?.goLiveForecast && (() => {
                  const fc = agentData.intelligence.goLiveForecast;
                  return (
                    <div
                      className={`p-4 rounded-xl border space-y-2.5 ${
                        fc.riskLevel === "Kritis Mundur"
                          ? "bg-red-50/70 border-red-200"
                          : fc.riskLevel === "Berisiko Mundur"
                          ? "bg-amber-50/70 border-amber-200"
                          : "bg-emerald-50/60 border-emerald-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-800">
                          Prediksi Dampak Go-Live
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                            fc.riskLevel === "Kritis Mundur"
                              ? "bg-red-100 text-red-800 border-red-300"
                              : fc.riskLevel === "Berisiko Mundur"
                              ? "bg-amber-100 text-amber-800 border-amber-300"
                              : "bg-emerald-100 text-emerald-800 border-emerald-300"
                          }`}
                        >
                          {fc.riskLevel}
                          {fc.estimatedDelayDays > 0 ? ` (+${fc.estimatedDelayDays} hari)` : ""}
                        </span>
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed">{fc.summary}</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                        <div className="p-2 rounded-lg bg-white/90 border border-slate-200/80">
                          <div className="text-[10px] text-slate-500">Target Go-Live</div>
                          <div className="font-mono font-bold text-slate-900">
                            {formatDateIndo(fc.targetGoLiveDate, true)}
                          </div>
                        </div>
                        <div className="p-2 rounded-lg bg-white/90 border border-slate-200/80">
                          <div className="text-[10px] text-slate-500">Proyeksi Realistis</div>
                          <div
                            className={`font-mono font-bold ${
                              fc.estimatedDelayDays > 0 ? "text-red-700" : "text-emerald-700"
                            }`}
                          >
                            {formatDateIndo(fc.projectedGoLiveDate, true)}
                          </div>
                        </div>
                        <div className="p-2 rounded-lg bg-white/90 border border-slate-200/80">
                          <div className="text-[10px] text-slate-500">Aktual vs Target</div>
                          <div className="font-mono font-bold text-slate-900">
                            {fc.actualPct}% / {fc.expectedPct}%
                          </div>
                        </div>
                        <div className="p-2 rounded-lg bg-white/90 border border-slate-200/80">
                          <div className="text-[10px] text-slate-500">Velocity / Overdue</div>
                          <div className="font-mono font-bold text-slate-900">
                            {fc.velocityRatio}x · {fc.overdueCount} lewat
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Stagnansi & Eskalasi Bertingkat */}
                {(agentData.intelligence?.escalations?.length || 0) > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Memori Stagnansi &amp; Eskalasi Bertingkat ({agentData.intelligence!.escalations.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {agentData.intelligence!.escalations.map((esc) => {
                        const targetTask = tasks.find((t) => t.id === esc.taskId);
                        return (
                          <div
                            key={esc.taskId}
                            className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                              esc.escalationLevel === 3
                                ? "bg-red-50/70 border-red-200"
                                : "bg-amber-50/70 border-amber-200"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-slate-900 min-w-0">
                                <span className="font-mono mr-1.5 text-slate-500">
                                  {esc.taskId}
                                </span>
                                {esc.title}
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                  esc.escalationLevel === 3
                                    ? "bg-red-600 text-white"
                                    : "bg-amber-500 text-white"
                                }`}
                              >
                                L{esc.escalationLevel}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-700 leading-relaxed">
                              PIC: <strong>{esc.pic}</strong> ({esc.department}) · Progres{" "}
                              <span className="font-mono">{esc.progress}%</span> · {esc.reason}
                            </p>
                            {targetTask && (
                              <div className="flex items-center justify-between pt-0.5">
                                <span className="text-[10px] font-mono text-slate-500">
                                  Stagnan {esc.stagnantDays}h · Reminder {esc.reminderCount}x
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenUpdateModal(targetTask)}
                                  className="px-2 py-0.5 text-[10px] font-semibold text-blue-700 bg-white border border-blue-200 rounded hover:bg-blue-50 cursor-pointer"
                                >
                                  Perbarui Tugas
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Beban Kerja Overload & Saran Realokasi */}
                {((agentData.intelligence?.overloadedMembers?.length || 0) > 0 ||
                  (agentData.intelligence?.reallocationSuggestions?.length || 0) > 0) && (
                  <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Analisis Beban Kerja &amp; Saran Realokasi Otomatis
                      </h3>
                      <span className="text-[11px] font-mono text-red-700 font-semibold">
                        {agentData.intelligence?.overloadedMembers.length || 0} PIC Overload
                      </span>
                    </div>

                    {(agentData.intelligence?.overloadedMembers?.length || 0) > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {agentData.intelligence!.overloadedMembers.map((m) => (
                          <span
                            key={m.name}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[11px] font-semibold text-red-800"
                          >
                            {m.name} ({m.department}) · {m.activeTaskCount} aktif /{" "}
                            {m.utilizationPct}%
                          </span>
                        ))}
                      </div>
                    )}

                    {(agentData.intelligence?.reallocationSuggestions?.length || 0) > 0 && (
                      <div className="space-y-2">
                        {agentData.intelligence!.reallocationSuggestions.map((rec) => {
                          const isApplied = Boolean(appliedReallocs[rec.taskId]);
                          return (
                            <div
                              key={rec.taskId}
                              className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-bold text-slate-900">
                                  <span className="font-mono text-blue-700 mr-1.5">
                                    {rec.taskId}
                                  </span>
                                  {rec.taskTitle}
                                </div>
                                <div className="text-[11px] text-slate-700">
                                  Pindahkan:{" "}
                                  <strong className="text-red-700">
                                    {rec.fromPic} ({rec.fromLoadPct}%)
                                  </strong>{" "}
                                  →{" "}
                                  <strong className="text-emerald-700">
                                    {rec.toPic} ({rec.toLoadPct}%)
                                  </strong>
                                </div>
                                <div className="text-[10px] text-slate-500">{rec.reason}</div>
                              </div>
                              {onReassignTask && (
                                <button
                                  type="button"
                                  disabled={isApplied}
                                  onClick={() => {
                                    onReassignTask(rec.taskId, rec.toPic);
                                    setAppliedReallocs((prev) => ({
                                      ...prev,
                                      [rec.taskId]: true,
                                    }));
                                  }}
                                  className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg shrink-0 cursor-pointer disabled:cursor-default ${
                                    isApplied
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-blue-600 text-white hover:bg-blue-700"
                                  }`}
                                >
                                  {isApplied ? "Diterapkan" : "Terapkan Realokasi"}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Warnings */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Peringatan &amp; Deteksi Risiko ({agentData.warnings.length})
                  </h3>
                  {agentData.warnings.length === 0 ? (
                    <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                      Tidak ada peringatan kritis terdeteksi.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {agentData.warnings.map((w, i) => (
                        <div
                          key={i}
                          className={`p-3 rounded-lg border text-xs space-y-1 ${
                            w.severity === "critical"
                              ? "bg-red-50/60 border-red-200"
                              : w.severity === "warning"
                              ? "bg-amber-50/60 border-amber-200"
                              : "bg-blue-50/50 border-blue-200"
                          }`}
                        >
                          <div className="font-bold text-slate-900">{w.title}</div>
                          <p className="text-slate-700 leading-relaxed">{w.detail}</p>
                          <div className="text-[10px] font-mono text-slate-500">
                            {w.department} · PIC: {w.pic}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Push Messages */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Push Message &amp; Reminder Anggota Tim ({agentData.pushMessages.length})
                    </h3>
                    {agentData.pushMessages.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {emailConfig?.configured && (
                          <button
                            type="button"
                            disabled={isBatchEmailSending}
                            onClick={() => void sendAllResendEmails()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            {isBatchEmailSending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Mail className="w-3.5 h-3.5" />
                            )}
                            <span>Kirim Email ke Semua PIC</span>
                          </button>
                        )}
                        {waConfig?.configured && (
                          <button
                            type="button"
                            disabled={isBatchWaSending}
                            onClick={() => void sendAllFonnteWa()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            {isBatchWaSending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <MessageCircle className="w-3.5 h-3.5" />
                            )}
                            <span>Kirim WA ke Semua PIC</span>
                          </button>
                        )}
                        {onPushNotification && (
                          <button
                            type="button"
                            onClick={() => {
                              agentData.pushMessages.forEach((m) =>
                                dispatchSinglePush(m, ["in-app", "browser"])
                              );
                              setPushedMsgNote(
                                `${agentData.pushMessages.length} push notifikasi dikirim ke panel notifikasi tim.`
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            <span>Push Semua ke Tim</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {agentData.pushMessages.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Tidak ada pesan pengingat mendesak saat ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {agentData.pushMessages.map((msg, idx) => {
                        const contact = findMemberContact(msg.recipientName);
                        const waPhone = (contact?.phone || "").replace(/[^0-9]/g, "");
                        const waHref = waPhone
                          ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg.message)}`
                          : `https://wa.me/?text=${encodeURIComponent(msg.message)}`;
                        const mailHref = `mailto:${encodeURIComponent(contact?.email || "")}?subject=${encodeURIComponent(msg.title)}&body=${encodeURIComponent(msg.message)}`;
                        return (
                          <div
                            key={idx}
                            className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-slate-900">
                                  {msg.recipientName}{" "}
                                  <span className="font-normal text-slate-500">
                                    ({msg.department})
                                  </span>
                                </div>
                                <div className="text-[11px] font-medium text-slate-600">
                                  {msg.title}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap gap-x-2">
                                  {contact?.email ? (
                                    <span>Email: {contact.email}</span>
                                  ) : (
                                    <span className="text-amber-700">
                                      Email belum diisi (Member Proyek)
                                    </span>
                                  )}
                                  <span>·</span>
                                  {contact?.phone ? (
                                    <span className="font-mono">WA: {contact.phone}</span>
                                  ) : (
                                    <span className="text-amber-700">
                                      WA belum diisi
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {msg.escalationLevel && msg.escalationLevel >= 2 && (
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      msg.escalationLevel === 3
                                        ? "bg-red-600 text-white"
                                        : "bg-amber-500 text-white"
                                    }`}
                                  >
                                    {msg.escalationLevel === 3
                                      ? "Eskalasi L3 — Kritis"
                                      : "Eskalasi L2"}
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    msg.urgency === "Tinggi"
                                      ? "bg-red-100 text-red-700"
                                      : msg.urgency === "Sedang"
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  Urgensi: {msg.urgency}
                                </span>
                              </div>
                            </div>

                            <pre className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                              {msg.message}
                            </pre>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {onPushNotification && (
                                <button
                                  type="button"
                                  onClick={() => dispatchSinglePush(msg, ["in-app", "browser"])}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
                                >
                                  <BellRing className="w-3 h-3" />
                                  Push Notifikasi
                                </button>
                              )}
                              {waConfig?.configured && contact?.phone ? (
                                <button
                                  type="button"
                                  disabled={waSendingIdx === idx}
                                  onClick={() =>
                                    void sendSingleFonnteWa(msg, idx, contact.phone!)
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border cursor-pointer disabled:opacity-50 ${
                                    waSentIndices[idx]
                                      ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                                      : "text-white bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                                  }`}
                                >
                                  {waSendingIdx === idx ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : waSentIndices[idx] ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <MessageCircle className="w-3 h-3" />
                                  )}
                                  {waSentIndices[idx] ? "WA Terkirim" : "Kirim WA (Fonnte)"}
                                </button>
                              ) : (
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  Buka WhatsApp
                                </a>
                              )}
                              {emailConfig?.configured && contact?.email ? (
                                <button
                                  type="button"
                                  disabled={emailSendingIdx === idx}
                                  onClick={() =>
                                    void sendSingleResendEmail(msg, idx, contact.email!)
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border cursor-pointer disabled:opacity-50 ${
                                    emailSentIndices[idx]
                                      ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                                      : "text-white bg-blue-600 border-blue-600 hover:bg-blue-700"
                                  }`}
                                >
                                  {emailSendingIdx === idx ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : emailSentIndices[idx] ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Mail className="w-3 h-3" />
                                  )}
                                  {emailSentIndices[idx] ? "Terkirim" : "Kirim Email (Resend)"}
                                </button>
                              ) : (
                                <a
                                  href={mailHref}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                                >
                                  <Mail className="w-3 h-3" />
                                  Buka Mail App
                                </a>
                              )}
                              {aiConfigStatus?.webhookConfigured && (
                                <button
                                  type="button"
                                  disabled={webhookSendingIdx === idx}
                                  onClick={() => void sendToWebhook(msg, idx)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                                >
                                  {webhookSendingIdx === idx ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Webhook className="w-3 h-3" />
                                  )}
                                  Push Webhook
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleCopyWhatsApp(msg.message, idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                              >
                                {copiedIndex === idx ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedIndex === idx ? "Tersalin" : "Salin"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recommendations */}
                {agentData.recommendations.length > 0 && (
                  <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-blue-900">
                      Rekomendasi Agen AI
                    </h3>
                    <ul className="space-y-1 text-xs text-blue-950">
                      {agentData.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono font-bold text-blue-700">{i + 1}.</span>
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-sm font-bold text-slate-900">
                    Agen AI Manajer Proyek
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Memindai seluruh detail rencana kerja, baseline, dan beban tim untuk menghasilkan peringatan dini, rekomendasi tindak lanjut, dan push message siap kirim ke setiap anggota tim.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void runAgentManage()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Jalankan Pemindaian Agen</span>
                </button>
              </div>
            )
          ) : activeMode === "audit" ? (
            auditText ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Laporan Audit Risiko · {formatDateIndo(simulatedDate, true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => runQuickAction("audit")}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    Perbarui
                  </button>
                </div>
                <FormattedMarkdown content={auditText} />
              </div>
            ) : (
              <div className="py-10 flex flex-col items-center justify-center text-center">
                <ShieldAlert className="w-7 h-7 text-slate-400 mb-2.5" />
                <p className="text-sm font-semibold text-slate-900">
                  Audit Kesiapan & Risiko Program
                </p>
                <button
                  type="button"
                  onClick={() => runQuickAction("audit")}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Jalankan Audit
                </button>
              </div>
            )
          ) : activeMode === "reminders" ? (
            remindersData ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <p className="text-sm text-slate-700">{remindersData.summary}</p>
                  <button
                    type="button"
                    onClick={() => runQuickAction("reminders")}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 shrink-0"
                  >
                    Perbarui
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {remindersData.reminders.map((rem, idx) => (
                    <div
                      key={`${rem.department}-${idx}`}
                      className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3 bg-slate-50/40"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {rem.department}
                            </div>
                            <div className="text-xs text-slate-500">
                              PIC: {rem.pic}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                              rem.urgency.toLowerCase().includes("kritis")
                                ? "bg-red-50 text-red-700 border-red-200"
                                : rem.urgency.toLowerCase().includes("tinggi")
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-blue-50 text-blue-700 border-blue-200"
                            }`}
                          >
                            {rem.urgency}
                          </span>
                        </div>

                        {rem.taskTitles.length > 0 && (
                          <div className="text-xs text-slate-600">
                            <span className="font-medium text-slate-700">
                              Item:{" "}
                            </span>
                            {rem.taskTitles.join(" · ")}
                          </div>
                        )}

                        <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                          {rem.whatsappMessage}
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyWhatsApp(rem.whatsappMessage, idx)
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            copiedIndex === idx
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          {copiedIndex === idx ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Salin Pesan</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-10 flex flex-col items-center justify-center text-center">
                <Copy className="w-7 h-7 text-slate-400 mb-2.5" />
                <p className="text-sm font-semibold text-slate-900">
                  Draf Pengingat per Departemen & PIC
                </p>
                <button
                  type="button"
                  onClick={() => runQuickAction("reminders")}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Buat Draf Pengingat
                </button>
              </div>
            )
          ) : activeMode === "next_actions" ? (
            nextActionsText ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Rekomendasi Tindak Lanjut · {formatDateIndo(simulatedDate, true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => runQuickAction("next_actions")}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    Perbarui
                  </button>
                </div>
                <FormattedMarkdown content={nextActionsText} />
              </div>
            ) : (
              <div className="py-10 flex flex-col items-center justify-center text-center">
                <ListChecks className="w-7 h-7 text-slate-400 mb-2.5" />
                <p className="text-sm font-semibold text-slate-900">
                  Rekomendasi Tindak Lanjut Prioritas
                </p>
                <button
                  type="button"
                  onClick={() => runQuickAction("next_actions")}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Susun Rekomendasi
                </button>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendChatMessage(q)}
                    className="px-3 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="border border-slate-200 rounded-lg bg-slate-50/50 p-4 min-h-[240px] max-h-[420px] overflow-y-auto space-y-3">
                {chatHistory.length === 0 ? (
                  <div className="h-44 flex flex-col items-center justify-center text-center text-slate-400">
                    <MessageSquare className="w-6 h-6 mb-2" />
                    <p className="text-xs font-medium text-slate-600">
                      Ajukan pertanyaan terkait progres, kendala, atau proyeksi jadwal proyek.
                    </p>
                  </div>
                ) : (
                  chatHistory.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-lg px-4 py-3 ${
                          msg.role === "user"
                            ? "bg-blue-600 text-white text-sm"
                            : "bg-white border border-slate-200 text-slate-800"
                        }`}
                      >
                        {msg.role === "user" ? (
                          <p className="leading-relaxed">{msg.content}</p>
                        ) : (
                          <FormattedMarkdown content={msg.content} />
                        )}
                      </div>
                    </div>
                  ))
                )}

                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center gap-2 text-xs text-slate-600">
                      <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                      <span>Memproses...</span>
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendChatMessage();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Masukkan pertanyaan analisis atau permintaan draf koordinasi..."
                  className="flex-1 px-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={isChatLoading || !chatInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Kirim</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
