import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Check,
  Clock,
  Copy,
  ListChecks,
  Loader2,
  MessageSquare,
  Send,
  ShieldAlert,
} from "lucide-react";
import { ActionTask, ProjectConfig, RoleScope } from "../types/actionPlan";
import { computeDiagnostics, formatDateIndo } from "../utils/trackerAnalytics";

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

interface AiMonitoringPanelProps {
  tasks: ActionTask[];
  activeScope: RoleScope;
  simulatedDate: string;
  projectConfig: ProjectConfig;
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
  "Dampak keterlambatan Supply Chain & Engineering terhadap Go-Live",
  "Ringkasan eksekutif kesiapan proyek untuk Direksi",
];

export function AiMonitoringPanel({
  tasks,
  activeScope,
  simulatedDate,
  projectConfig,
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
    "audit" | "reminders" | "next_actions" | "chat"
  >("audit");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [auditText, setAuditText] = useState<string>("");
  const [nextActionsText, setNextActionsText] = useState<string>("");
  const [remindersData, setRemindersData] =
    useState<RemindersResponseData | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);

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
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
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
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Analisis & Pengingat Program
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Gagal Memproses Permintaan</p>
                <p className="mt-0.5 text-red-700">{errorMsg}</p>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin mb-2.5" />
              <p className="text-xs font-medium text-slate-700">
                Memproses analisis data per {formatDateIndo(simulatedDate, true)}...
              </p>
            </div>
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
