import React, { useEffect, useState } from "react";
import { NumericInput } from "./NumericInput";
import {
  AlertTriangle,
  Building2,
  Check,
  FileSpreadsheet,
  Flag,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  ALL_TEAM_DEPARTMENT,
  ActionTask,
  DEPENDENCY_TYPE_DESCRIPTIONS,
  DEPENDENCY_TYPE_LABELS,
  DEPENDENCY_TYPE_OPTIONS,
  Department,
  PMBOK_PHASES,
  PRIORITY_OPTIONS,
  PmbokPhase,
  ProjectConfig,
  ProjectWorkspace,
  TaskComment,
  TaskCommentKind,
  TaskDependencyType,
  TaskPriority,
  TaskStatus,
  TeamMember,
  WorkdaysMode,
} from "../types/actionPlan";
import {
  addDaysToDate,
  clampDateToRange,
  formatDateIndo,
  getBaselineVarianceDays,
} from "../utils/trackerAnalytics";
import {
  addWorkdaysSkippingHolidays,
  countWorkdaysExcludingHolidays,
} from "../utils/idHolidays";
import {
  computeDependentSchedule,
  wouldCreateDependencyCycle,
} from "../utils/taskDependencies";
import { StatusIndicator } from "./StatusBadge";

interface UpdateProgressModalProps {
  task: ActionTask | null;
  simulatedDate: string;
  currentActorName?: string;
  currentActorRole?: string;
  teamMembers?: TeamMember[];
  workdaysMode?: WorkdaysMode;
  initialTab?: "progress" | "intervention" | "discussion" | "history";
  canIssueIntervention?: boolean;
  onIssueIntervention?: (
    taskId: string,
    payload: { level: "attention" | "red_flag"; directive: string; notifyTeam: boolean }
  ) => void;
  onSubmitRecoveryPlan?: (
    taskId: string,
    payload: { recoveryPlan: string; recoveryTargetDate: string }
  ) => void;
  onResolveIntervention?: (taskId: string) => void;
  onAddComment?: (
    taskId: string,
    comment: Omit<TaskComment, "id" | "createdAt">
  ) => void;
  onClose: () => void;
  onSave: (
    taskId: string,
    payload: {
      progress: number;
      status: TaskStatus;
      note: string;
      blockerNote: string;
      updatedBy: string;
      startDate?: string;
      deadline?: string;
    }
  ) => void;
}

export function UpdateProgressModal({
  task,
  simulatedDate,
  currentActorName,
  currentActorRole,
  teamMembers = [],
  workdaysMode = "mon-fri",
  initialTab = "progress",
  canIssueIntervention = false,
  onIssueIntervention,
  onSubmitRecoveryPlan,
  onResolveIntervention,
  onAddComment,
  onClose,
  onSave,
}: UpdateProgressModalProps) {
  const [tab, setTab] = useState<"progress" | "intervention" | "discussion" | "history">(initialTab);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<TaskStatus>("In Progress");
  const [note, setNote] = useState("");
  const [blockerNote, setBlockerNote] = useState("");
  const [updatedBy, setUpdatedBy] = useState("");
  const [adjStart, setAdjStart] = useState("");
  const [adjDeadline, setAdjDeadline] = useState("");
  const [adjDuration, setAdjDuration] = useState(1);

  const [commentAuthor, setCommentAuthor] = useState("");
  const [commentKind, setCommentKind] = useState<TaskCommentKind>("response");
  const [commentText, setCommentText] = useState("");

  const [intvLevel, setIntvLevel] = useState<"attention" | "red_flag">("red_flag");
  const [intvDirective, setIntvDirective] = useState("");
  const [intvNotify, setIntvNotify] = useState(true);
  const [recPlan, setRecPlan] = useState("");
  const [recDate, setRecDate] = useState("");

  useEffect(() => {
    if (task) {
      setTab(initialTab || "progress");
      setProgress(task.progress);
      setStatus(task.status);
      setNote(task.lastUpdateNote || "");
      setBlockerNote(task.blockerNote || "");
      setUpdatedBy(currentActorName && currentActorName !== "Manajemen / PMO" ? currentActorName : task.pic);
      setAdjStart(task.startDate);
      setAdjDeadline(task.deadline);
      setAdjDuration(
        Math.max(1, countWorkdaysExcludingHolidays(task.startDate, task.deadline, workdaysMode))
      );
      setCommentAuthor(currentActorName || task.pic || "Tim");
      setCommentKind("response");
      setCommentText("");
      setIntvLevel(task.intervention?.level || "red_flag");
      setIntvDirective(task.intervention?.active ? task.intervention.directive : "");
      setIntvNotify(true);
      setRecPlan(task.intervention?.recoveryPlan || "");
      setRecDate(task.intervention?.recoveryTargetDate || task.deadline);
    }
    // Only reset tab and unsaved fields when opening a DIFFERENT task or requested tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id, initialTab]);

  if (!task) return null;

  const comments = task.comments || [];
  const baseStart = task.baselineStartDate || task.startDate;
  const baseEnd = task.baselineDeadline || task.deadline;
  const previewVariance = getBaselineVarianceDays({
    ...task,
    baselineDeadline: baseEnd,
    deadline: adjDeadline || task.deadline,
  });

  const handleProgressChange = (val: number) => {
    setProgress(val);
    if (val === 100) {
      setStatus("Completed");
    } else if (val === 0 && status === "Completed") {
      setStatus("Not Started");
    } else if (val > 0 && status === "Not Started") {
      setStatus("In Progress");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(task.id, {
      progress,
      status,
      note: note.trim() || "Pembaruan progres rencana kerja.",
      blockerNote: blockerNote.trim(),
      updatedBy: updatedBy.trim() || task.pic,
      startDate: adjStart || task.startDate,
      deadline: adjDeadline || task.deadline,
    });
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddComment || !commentText.trim()) return;
    onAddComment(task.id, {
      authorName: commentAuthor.trim() || currentActorName || "Anggota Tim",
      authorRole: currentActorRole || undefined,
      kind: commentKind,
      message: commentText.trim(),
    });
    setCommentText("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-update-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">{task.id}</span>
              <span aria-hidden="true">·</span>
              <span>{task.department}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">{task.phase}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Tenggat {formatDateIndo(task.deadline, true)}
              </span>
            </div>
            <h2
              id="modal-update-title"
              className="mt-1 text-base font-semibold text-slate-900 leading-snug"
            >
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors shrink-0"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Tab Header */}
        <div className="px-6 pt-2.5 border-b border-slate-200 flex items-center gap-4 text-xs font-semibold bg-white shrink-0">
          <button
            type="button"
            onClick={() => setTab("progress")}
            className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
              tab === "progress"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Progres &amp; Jadwal
          </button>
          <button
            type="button"
            onClick={() => setTab("intervention")}
            className={`pb-2.5 border-b-2 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "intervention"
                ? "border-red-600 text-red-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Intervensi &amp; Pemulihan</span>
            {task.intervention?.active && (
              <span className="w-2 h-2 rounded-full bg-red-600" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("discussion")}
            className={`pb-2.5 border-b-2 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "discussion"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Diskusi &amp; Saran ({comments.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`pb-2.5 border-b-2 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "history"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat ({task.logs.length})</span>
          </button>
        </div>

        {tab === "progress" && (
          <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="progress-range"
                  className="text-sm font-medium text-slate-800"
                >
                  Persentase Realisasi
                </label>
                <span className="font-mono text-xl font-bold text-blue-700 tabular-nums">
                  {progress}%
                </span>
              </div>
              <input
                id="progress-range"
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(e) => handleProgressChange(Number(e.target.value))}
                className="w-full progress-slider"
              />
              <div className="flex flex-wrap items-center gap-2">
                {[0, 25, 50, 75, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleProgressChange(preset)}
                    className={`px-3 py-1 text-xs font-mono font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      progress === preset
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="task-status-select"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Status Pelaksanaan
                </label>
                <select
                  id="task-status-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  <option value="Not Started">Belum Mulai (Not Started)</option>
                  <option value="In Progress">Sedang Berjalan (In Progress)</option>
                  <option value="At Risk">Berisiko / Tertunda (At Risk)</option>
                  <option value="Overdue">Terlambat / Terkendala (Overdue)</option>
                  <option value="Completed">Selesai (Completed)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="updated-by-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Diperbarui Oleh (PIC)
                </label>
                <input
                  id="updated-by-input"
                  type="text"
                  list="team-members-datalist"
                  value={updatedBy}
                  onChange={(e) => setUpdatedBy(e.target.value)}
                  placeholder="Nama penanggung jawab"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  required
                />
                <datalist id="team-members-datalist">
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.role} — {m.department}
                    </option>
                  ))}
                </datalist>
              </div>
            </div>

            {/* Flexible Schedule Adjustment with Baseline Comparison */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  Penyesuaian Jadwal (Baseline Tetap Terjaga)
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    previewVariance > 0
                      ? "bg-red-50 text-red-700 border-red-200"
                      : previewVariance < 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  {previewVariance > 0
                    ? `+${previewVariance} hari dari baseline`
                    : previewVariance < 0
                    ? `${previewVariance} hari lebih cepat`
                    : "Sesuai baseline"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Mulai</label>
                  <input
                    type="date"
                    value={adjStart}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAdjStart(next);
                      if (next) {
                        setAdjDeadline(
                          addWorkdaysSkippingHolidays(next, adjDuration || 1, workdaysMode)
                        );
                      }
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Durasi (Hari Kerja)</label>
                  <NumericInput
                    integer
                    min={1}
                    max={730}
                    value={adjDuration}
                    fallbackValue={1}
                    placeholder="1"
                    onValueChange={(next) => {
                      const safe = Math.max(1, Math.min(730, next || 1));
                      setAdjDuration(safe);
                      if (adjStart) {
                        setAdjDeadline(addWorkdaysSkippingHolidays(adjStart, safe, workdaysMode));
                      }
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Target Selesai</label>
                  <input
                    type="date"
                    min={adjStart || undefined}
                    value={adjDeadline}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAdjDeadline(next);
                      if (next && adjStart && next >= adjStart) {
                        setAdjDuration(
                          Math.max(1, countWorkdaysExcludingHolidays(adjStart, next, workdaysMode))
                        );
                      }
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                Baseline awal: {formatDateIndo(baseStart, true)} – {formatDateIndo(baseEnd, true)}
              </div>
            </div>

            <div>
              <label
                htmlFor="update-note-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Catatan Realisasi Terkini
              </label>
              <textarea
                id="update-note-input"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ringkasan pencapaian terkini"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="blocker-note-input"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-700 mb-1.5"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Kendala / Hambatan (Opsional)</span>
              </label>
              <textarea
                id="blocker-note-input"
                rows={2}
                value={blockerNote}
                onChange={(e) => setBlockerNote(e.target.value)}
                placeholder="Catat kendala teknis atau operasional apabila ada"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Tanggal acuan: {formatDateIndo(simulatedDate, true)}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {tab === "discussion" && (
          <div className="overflow-y-auto px-6 py-5 space-y-4">
            {comments.length === 0 ? (
              <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
                Belum ada tanggapan atau saran tim. Tulis komentar pertama di bawah.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">{c.authorName}</span>
                        {c.authorRole && (
                          <span className="text-[10px] text-slate-500">({c.authorRole})</span>
                        )}
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                            c.kind === "escalation"
                              ? "bg-red-100 text-red-700"
                              : c.kind === "suggestion"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {c.kind === "escalation"
                            ? "Eskalasi"
                            : c.kind === "suggestion"
                            ? "Saran"
                            : "Tanggapan"}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(c.createdAt).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {c.message}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handlePostComment}
              className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  list="team-members-datalist-comment"
                  value={commentAuthor}
                  onChange={(e) => setCommentAuthor(e.target.value)}
                  placeholder="Nama pengirim"
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                />
                <datalist id="team-members-datalist-comment">
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
                <select
                  value={commentKind}
                  onChange={(e) => setCommentKind(e.target.value as TaskCommentKind)}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="response">Tanggapan Tim</option>
                  <option value="suggestion">Saran / Masukan</option>
                  <option value="escalation">Eskalasi Risiko</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Tulis respon, saran perbaikan, atau eskalasi untuk rencana kerja ini..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!commentText.trim() || !onAddComment}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Komentar</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === "intervention" && (
          <div className="overflow-y-auto px-6 py-5 space-y-5 text-xs">
            {task.intervention?.active ? (
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  task.intervention.level === "red_flag"
                    ? "bg-red-50 border-red-200 text-red-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wide text-[11px]">
                    <Flag className="w-3.5 h-3.5" />
                    {task.intervention.level === "red_flag"
                      ? "Red Flag Intervensi Aktif"
                      : "Arahan Perhatian Leader"}
                  </span>
                  <span className="font-mono text-[10px] opacity-80">
                    {task.intervention.requestedBy} · {task.intervention.requestedAt}
                  </span>
                </div>
                <p className="leading-relaxed whitespace-pre-line">
                  {task.intervention.directive}
                </p>
                {canIssueIntervention && onResolveIntervention && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onResolveIntervention(task.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Tandai Intervensi Selesai</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
                Tidak ada intervensi aktif pada rencana kerja ini.
                {task.intervention?.resolvedAt && (
                  <span className="block text-[11px] text-emerald-700 mt-1">
                    Intervensi terakhir diselesaikan oleh {task.intervention.resolvedBy || "-"} ({task.intervention.resolvedAt}).
                  </span>
                )}
              </div>
            )}

            {canIssueIntervention && onIssueIntervention && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!intvDirective.trim()) return;
                  onIssueIntervention(task.id, {
                    level: intvLevel,
                    directive: intvDirective.trim(),
                    notifyTeam: intvNotify,
                  });
                }}
                className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
              >
                <div className="font-bold text-slate-900">
                  {task.intervention?.active
                    ? "Perbarui Arahan Intervensi Leader"
                    : "Kirim Intervensi / Red Flag Leader"}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setIntvLevel("attention")}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      intvLevel === "attention"
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    Perhatian
                  </button>
                  <button
                    type="button"
                    onClick={() => setIntvLevel("red_flag")}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      intvLevel === "red_flag"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    Red Flag Kritis
                  </button>
                </div>
                <textarea
                  rows={3}
                  required
                  value={intvDirective}
                  onChange={(e) => setIntvDirective(e.target.value)}
                  placeholder="Tuliskan arahan konkret, prioritas percepatan, atau permintaan recovery plan kepada PIC & Kepala Divisi..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={intvNotify}
                      onChange={(e) => setIntvNotify(e.target.checked)}
                      className="rounded border-slate-300 text-red-600"
                    />
                    <span>Kirim peringatan otomatis (In-App + Email/WA jika aktif)</span>
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Kirim Intervensi</span>
                  </button>
                </div>
              </form>
            )}

            {onSubmitRecoveryPlan && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!recPlan.trim()) return;
                  onSubmitRecoveryPlan(task.id, {
                    recoveryPlan: recPlan.trim(),
                    recoveryTargetDate: recDate || task.deadline,
                  });
                }}
                className="p-4 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-blue-950">
                    Rencana Pemulihan (Recovery Plan)
                  </span>
                  {task.intervention?.recoverySubmittedAt && (
                    <span className="text-[10px] font-mono text-blue-700">
                      Diisi oleh {task.intervention.recoverySubmittedBy || "-"} ({task.intervention.recoverySubmittedAt})
                    </span>
                  )}
                </div>
                <textarea
                  rows={2}
                  required
                  value={recPlan}
                  onChange={(e) => setRecPlan(e.target.value)}
                  placeholder="Jelaskan langkah konkret untuk mengejar keterlambatan / menjaga target Go-Live..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Target Tanggal Pemulihan
                    </label>
                    <input
                      type="date"
                      value={recDate}
                      onChange={(e) => setRecDate(e.target.value)}
                      className="h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 h-9 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    Simpan Recovery Plan
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {tab === "history" && (
          <div className="overflow-y-auto px-6 py-5 space-y-5">
            {task.auditTrail && task.auditTrail.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Jejak Audit Perubahan, Persetujuan &amp; Intervensi ({task.auditTrail.length})
                </div>
                {task.auditTrail.map((aud) => (
                  <div
                    key={aud.id}
                    className="py-2 px-3 bg-indigo-50/50 border border-indigo-100 rounded-lg text-xs space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-indigo-900">
                        {aud.action} · {aud.actorName}
                        {aud.actorRole ? ` (${aud.actorRole})` : ""}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {aud.timestamp}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{aud.detail}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Riwayat Progres ({task.logs.length})
              </div>
              {task.logs.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Belum ada riwayat pembaruan progres.
                </p>
              ) : (
                task.logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 py-2.5 px-3 bg-slate-50 border border-slate-200/80 rounded-lg text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-slate-700 font-medium">
                        <span>{log.updatedBy}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {log.timestamp}
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{log.note}</p>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {log.previousProgress}% → {log.newProgress}%
                      </span>
                      <div>
                        <StatusIndicator status={log.status} />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface TaskFormModalProps {
  isOpen: boolean;
  editingTask: ActionTask | null;
  projects?: ProjectWorkspace[];
  activeProjectId?: string;
  existingTasks?: ActionTask[];
  departments: string[];
  teamMembers?: TeamMember[];
  defaultDepartment: Department;
  projectConfig: ProjectConfig;
  lockedDepartment?: string;
  onQuickAddDepartment: (name: string, targetProjectId?: string) => boolean;
  onQuickAddMember?: (member: Omit<TeamMember, "id">, targetProjectId?: string) => void;
  onClose: () => void;
  onSubmit: (
    data: Omit<ActionTask, "id" | "logs" | "lastUpdatedAt" | "lastUpdatedBy">,
    existingId?: string,
    targetProjectId?: string
  ) => void;
}

export function TaskFormModal({
  isOpen,
  editingTask,
  projects = [],
  activeProjectId = "",
  existingTasks = [],
  departments,
  teamMembers = [],
  defaultDepartment,
  projectConfig,
  lockedDepartment = "",
  onQuickAddDepartment,
  onQuickAddMember,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(activeProjectId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState<Department>(defaultDepartment);
  const [involvedDepartments, setInvolvedDepartments] = useState<string[]>([]);
  const [phase, setPhase] = useState<PmbokPhase>("Eksekusi");
  const [pic, setPic] = useState("");
  const [startDate, setStartDate] = useState(projectConfig.startDate);
  const [deadline, setDeadline] = useState(projectConfig.endDate);
  const [durationDays, setDurationDays] = useState(10);
  const [dependencyType, setDependencyType] = useState<TaskDependencyType>("MANUAL");
  const [predecessorId, setPredecessorId] = useState("");
  const [lagDays, setLagDays] = useState(0);
  const [priority, setPriority] = useState<TaskPriority>(projectConfig.defaultPriority);
  const [status, setStatus] = useState<TaskStatus>("Not Started");
  const [progress, setProgress] = useState(0);
  const [weight, setWeight] = useState(1);
  const [kpiId, setKpiId] = useState("");
  const [lastUpdateNote, setLastUpdateNote] = useState("");
  const [blockerNote, setBlockerNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [addingDeptInline, setAddingDeptInline] = useState(false);
  const [newDeptName, setNewDeptName] = useState("");
  const [addingPicInline, setAddingPicInline] = useState(false);
  const [newPicName, setNewPicName] = useState("");
  const [newPicRole, setNewPicRole] = useState("");
  const [newPicEmail, setNewPicEmail] = useState("");
  const [newPicPhone, setNewPicPhone] = useState("");

  useEffect(() => {
    if (isOpen) {
      setErrorMsg("");
      setAddingDeptInline(false);
      setNewDeptName("");
      setAddingPicInline(false);
      setNewPicName("");
      setNewPicRole("");
      setNewPicEmail("");
      setNewPicPhone("");
      const initProjectId =
        activeProjectId && projects.some((p) => p.id === activeProjectId)
          ? activeProjectId
          : projects[0]?.id || "";
      setSelectedProjectId(initProjectId);
      const targetProj = projects.find((p) => p.id === initProjectId);
      const initCfg = targetProj?.config ?? projectConfig;
      const initDepts = targetProj?.departments ?? departments;
      if (editingTask) {
        setTitle(editingTask.title);
        setDescription(editingTask.description);
        setDepartment(editingTask.department);
        setInvolvedDepartments(
          editingTask.department === ALL_TEAM_DEPARTMENT
            ? []
            : (editingTask.involvedDepartments || []).filter(
                (d) => d !== editingTask.department
              )
        );
        setPhase(editingTask.phase || "Eksekusi");
        setPic(editingTask.pic);
        setStartDate(editingTask.startDate);
        setDeadline(editingTask.deadline);
        setDurationDays(
          Math.max(
            1,
            countWorkdaysExcludingHolidays(
              editingTask.startDate,
              editingTask.deadline,
              initCfg.workdays
            )
          )
        );
        setDependencyType(editingTask.dependencyType || "MANUAL");
        setPredecessorId(editingTask.predecessorId || "");
        setLagDays(editingTask.dependencyLagDays || 0);
        setPriority(editingTask.priority);
        setStatus(editingTask.status);
        setProgress(editingTask.progress);
        setWeight(editingTask.weight || 1);
        setKpiId(editingTask.kpiId || "");
        setLastUpdateNote(editingTask.lastUpdateNote);
        setBlockerNote(editingTask.blockerNote || "");
      } else {
        const initStart = clampDateToRange(
          initCfg.startDate,
          initCfg.startDate,
          initCfg.endDate
        );
        const initEnd = clampDateToRange(
          addDaysToDate(initCfg.startDate, 30),
          initCfg.startDate,
          initCfg.endDate
        );
        setTitle("");
        setDescription("");
        setDepartment(
          lockedDepartment
            ? lockedDepartment
            : initDepts.includes(defaultDepartment)
            ? defaultDepartment
            : initDepts[0] || "Operation"
        );
        setInvolvedDepartments([]);
        setPhase("Perencanaan");
        setPic("");
        setStartDate(initStart);
        setDeadline(initEnd);
        setDurationDays(
          Math.max(
            1,
            countWorkdaysExcludingHolidays(initStart, initEnd, initCfg.workdays)
          )
        );
        setDependencyType("MANUAL");
        setPredecessorId("");
        setLagDays(0);
        setPriority(initCfg.defaultPriority);
        setStatus("Not Started");
        setProgress(0);
        setWeight(1);
        setKpiId("");
        setLastUpdateNote("Rencana kerja terdaftar.");
        setBlockerNote("");
      }
    }
    // Only reset draft when opening modal or switching edited task / active project
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingTask?.id, activeProjectId]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;
  const effectiveConfig = selectedProject?.config ?? projectConfig;
  const effectiveDepartments = selectedProject?.departments ?? departments;
  const effectiveMembers = selectedProject?.teamMembers ?? teamMembers;
  const effectiveTasks = selectedProject?.tasks ?? existingTasks;
  const noMainProjects = projects.length === 0 && !editingTask;

  const handleSelectProject = (nextProjectId: string) => {
    setSelectedProjectId(nextProjectId);
    setErrorMsg("");
    const nextProj = projects.find((p) => p.id === nextProjectId);
    if (!nextProj) return;
    const nextDepts = nextProj.departments || [];
    if (nextDepts.length > 0 && !nextDepts.includes(department) && department !== ALL_TEAM_DEPARTMENT) {
      setDepartment(nextDepts[0]);
    }
    setInvolvedDepartments([]);
    setDependencyType("MANUAL");
    setPredecessorId("");
    setLagDays(0);
    const nextStart = clampDateToRange(
      nextProj.config.startDate,
      nextProj.config.startDate,
      nextProj.config.endDate
    );
    const nextEnd = clampDateToRange(
      addDaysToDate(nextProj.config.startDate, 30),
      nextProj.config.startDate,
      nextProj.config.endDate
    );
    setStartDate(nextStart);
    setDeadline(nextEnd);
    setDurationDays(
      Math.max(
        1,
        countWorkdaysExcludingHolidays(nextStart, nextEnd, nextProj.config.workdays)
      )
    );
    setPriority(nextProj.config.defaultPriority);
  };

  const availablePredecessors = effectiveTasks.filter((t) => {
    if (editingTask && t.id === editingTask.id) return false;
    if (editingTask && wouldCreateDependencyCycle(effectiveTasks, editingTask.id, t.id)) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    if (!isOpen || dependencyType === "MANUAL") return;
    if (!predecessorId) return;
    const pred = effectiveTasks.find((t) => t.id === predecessorId);
    if (!pred) return;
    const computed = computeDependentSchedule(
      pred,
      dependencyType,
      durationDays || 1,
      effectiveConfig.workdays,
      lagDays
    );
    setStartDate(computed.startDate);
    setDeadline(computed.deadline);
  }, [isOpen, dependencyType, predecessorId, lagDays, durationDays, effectiveConfig.workdays, effectiveTasks]);

  if (!isOpen) return null;

  const handleInlineAddDept = () => {
    const trimmed = newDeptName.trim();
    if (!trimmed) {
      setErrorMsg("Nama departemen atau divisi wajib diisi.");
      return;
    }
    const created = onQuickAddDepartment(trimmed, selectedProjectId || undefined);
    if (created) {
      setDepartment(trimmed);
      setNewDeptName("");
      setAddingDeptInline(false);
      setErrorMsg("");
    } else {
      setErrorMsg(`Departemen "${trimmed}" sudah terdaftar.`);
    }
  };

  const handleInlineAddPic = () => {
    const trimmed = newPicName.trim();
    if (!trimmed) {
      setErrorMsg("Nama PIC baru wajib diisi.");
      return;
    }
    const trimmedEmail = newPicEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setErrorMsg("Format alamat email PIC tidak valid.");
      return;
    }
    if (onQuickAddMember) {
      const exists = effectiveMembers.some(
        (m) => m.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (!exists) {
        onQuickAddMember(
          {
            name: trimmed,
            role: newPicRole.trim() || "PIC Proyek",
            department: department || effectiveDepartments[0] || "Operation",
            email: trimmedEmail || undefined,
            phone: newPicPhone.trim() || undefined,
            capacityPct: 100,
          },
          selectedProjectId || undefined
        );
      }
    }
    setPic(trimmed);
    setNewPicName("");
    setNewPicRole("");
    setNewPicEmail("");
    setNewPicPhone("");
    setAddingPicInline(false);
    setErrorMsg("");
  };

  const matchedPicMember = effectiveMembers.find(
    (m) => m.name.trim().toLowerCase() === pic.trim().toLowerCase()
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (noMainProjects) {
      setErrorMsg("Belum ada proyek utama. Buat proyek terlebih dahulu melalui Mulai Project Baru.");
      return;
    }
    if (projects.length > 0 && !selectedProjectId) {
      setErrorMsg("Pilih proyek utama terlebih dahulu.");
      return;
    }
    if (!title.trim() || !pic.trim()) {
      setErrorMsg("Nama rencana kerja dan PIC penanggung jawab wajib diisi.");
      return;
    }
    if (dependencyType !== "MANUAL" && !predecessorId) {
      setErrorMsg("Pilih predecessor terlebih dahulu.");
      return;
    }
    if (startDate > deadline) {
      setErrorMsg("Tanggal mulai tidak boleh melebihi rencana selesai.");
      return;
    }
    const nextInvolved =
      department === ALL_TEAM_DEPARTMENT
        ? undefined
        : (() => {
            const clean = Array.from(
              new Set(involvedDepartments.filter((d) => d && d !== department))
            );
            return clean.length > 0 ? clean : undefined;
          })();

    onSubmit(
      {
        title: title.trim(),
        description:
          description.trim() ||
          `Persiapan operasional lintas departemen menuju Go-Live ${formatDateIndo(effectiveConfig.goLiveDate, true)}.`,
        department,
        involvedDepartments: nextInvolved,
        phase,
        pic: pic.trim(),
        startDate,
        deadline,
        dependencyType,
        predecessorId: dependencyType === "MANUAL" ? undefined : predecessorId,
        dependencyLagDays: dependencyType === "MANUAL" ? 0 : lagDays,
        weight: Math.min(10, Math.max(1, Math.round(Number(weight) || 1))),
        kpiId: kpiId || undefined,
        progress,
        status: progress === 100 ? "Completed" : status,
        priority,
        lastUpdateNote:
          lastUpdateNote.trim() || "Menunggu pembaruan progres dari PIC.",
        blockerNote: blockerNote.trim() || undefined,
      },
      editingTask?.id,
      selectedProjectId || undefined
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-task-form-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <h2
            id="modal-task-form-title"
            className="text-base font-semibold text-slate-900"
          >
            {editingTask
              ? `Ubah Rencana Kerja (${editingTask.id})`
              : "Tambah Rencana Kerja Departemen"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Tutup form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          {noMainProjects && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Belum ada proyek utama. Buat proyek terlebih dahulu melalui{" "}
                <strong>Mulai Project Baru</strong>.
              </span>
            </div>
          )}

          {projects.length > 0 && (
            <div>
              <label
                htmlFor="task-main-project-select"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Proyek Utama <span className="text-red-500">*</span>
              </label>
              <select
                id="task-main-project-select"
                required
                disabled={Boolean(editingTask)}
                value={selectedProjectId}
                onChange={(e) => handleSelectProject(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-600"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.config.projectCode ? `${p.config.projectCode} · ` : ""}
                    {p.config.projectTitle}
                  </option>
                ))}
              </select>
              {editingTask ? (
                <p className="mt-1 text-[11px] text-slate-500">
                  Proyek utama tidak dapat dipindahkan saat mengedit rencana kerja.
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  Rentang kalender proyek: {formatDateIndo(effectiveConfig.startDate, true)} –{" "}
                  {formatDateIndo(effectiveConfig.endDate, true)}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Nama Rencana Kerja
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Kurasi SKU Promo Pembukaan & Display Gerai"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Deskripsi & Target Keluaran
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan target keluaran utama"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  Departemen Utama (Lead)
                </label>
                {!lockedDepartment && (
                  <button
                    type="button"
                    onClick={() => setAddingDeptInline((v) => !v)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    {addingDeptInline ? "Batal" : "+ Divisi Baru"}
                  </button>
                )}
              </div>
              {addingDeptInline ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Nama divisi baru"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button
                    type="button"
                    onClick={handleInlineAddDept}
                    className="px-2.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shrink-0"
                  >
                    Tambah
                  </button>
                </div>
              ) : (
                <select
                  value={lockedDepartment || department}
                  disabled={Boolean(lockedDepartment)}
                  onChange={(e) => {
                    const nextDept = e.target.value;
                    setDepartment(nextDept);
                    if (nextDept === ALL_TEAM_DEPARTMENT) {
                      setInvolvedDepartments([]);
                    } else {
                      setInvolvedDepartments((prev) =>
                        prev.filter((d) => d !== nextDept)
                      );
                    }
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-600"
                >
                  {effectiveDepartments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                  <option value={ALL_TEAM_DEPARTMENT}>
                    All Team (Seluruh Divisi)
                  </option>
                </select>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  PIC (Penanggung Jawab)
                </label>
                {onQuickAddMember && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingPicInline((v) => !v);
                      if (!addingPicInline && pic.trim() && !matchedPicMember) {
                        setNewPicName(pic.trim());
                      }
                    }}
                    className="text-xs font-medium text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    {addingPicInline ? "Batal" : "+ PIC Baru"}
                  </button>
                )}
              </div>

              {addingPicInline ? (
                <div className="p-2.5 rounded-lg border border-blue-300 bg-blue-50/50 space-y-2">
                  <div className="grid grid-cols-1 gap-1.5">
                    <input
                      type="text"
                      value={newPicName}
                      onChange={(e) => setNewPicName(e.target.value)}
                      placeholder="Nama lengkap PIC *"
                      className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="text"
                      value={newPicRole}
                      onChange={(e) => setNewPicRole(e.target.value)}
                      placeholder="Jabatan / Peran (opsional)"
                      className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="email"
                      value={newPicEmail}
                      onChange={(e) => setNewPicEmail(e.target.value)}
                      placeholder="Email (untuk Resend)"
                      className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="text"
                      value={newPicPhone}
                      onChange={(e) => setNewPicPhone(e.target.value)}
                      placeholder="No. WhatsApp (62812... / 0812...)"
                      className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleInlineAddPic}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer"
                    >
                      Simpan PIC
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    list="task-pic-datalist"
                    value={pic}
                    onChange={(e) => setPic(e.target.value)}
                    placeholder="Ketik nama atau pilih dari member..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    required
                  />
                  <datalist id="task-pic-datalist">
                    {effectiveMembers.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.role} — {m.department}
                      </option>
                    ))}
                  </datalist>
                  {pic.trim() && (
                    matchedPicMember ? (
                      <div className="mt-1 text-[10px] text-emerald-700 font-mono truncate">
                        {matchedPicMember.email || "Tanpa email"} ·{" "}
                        {matchedPicMember.phone || "Tanpa WA"}
                      </div>
                    ) : (
                      <div className="mt-1 text-[10px] text-amber-700">
                        Kontak Email/WA belum tersimpan — klik &ldquo;+ PIC Baru&rdquo; atau lengkapi di menu Member Proyek.
                      </div>
                    )
                  )}
                  {effectiveMembers.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {effectiveMembers.slice(0, 8).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPic(m.name)}
                          className={`px-2 py-0.5 text-[10px] rounded-full border cursor-pointer ${
                            pic === m.name
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-400"
                          }`}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Divisi Terlibat / Kolaborator */}
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Divisi Terlibat / Kolaborator{" "}
                <span className="text-slate-400 font-normal">(Opsional)</span>
              </span>
              {department !== ALL_TEAM_DEPARTMENT && effectiveDepartments.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const others = effectiveDepartments.filter((d) => d !== department);
                    const allSelected =
                      others.length > 0 &&
                      others.every((d) => involvedDepartments.includes(d));
                    setInvolvedDepartments(allSelected ? [] : others);
                  }}
                  className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  {effectiveDepartments
                    .filter((d) => d !== department)
                    .every((d) => involvedDepartments.includes(d)) &&
                  involvedDepartments.length > 0
                    ? "Kosongkan"
                    : "Semua Divisi"}
                </button>
              )}
            </div>
            {department === ALL_TEAM_DEPARTMENT ? (
              <p className="text-xs text-teal-700 font-medium">
                Seluruh divisi proyek otomatis terlibat (All Team).
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {effectiveDepartments
                  .filter((d) => d !== department)
                  .map((d) => {
                    const selected = involvedDepartments.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setInvolvedDepartments((prev) =>
                            selected
                              ? prev.filter((item) => item !== d)
                              : [...prev, d]
                          )
                        }
                        className={`px-2.5 py-1 text-xs font-medium rounded-full border transition-colors cursor-pointer ${
                          selected
                            ? "bg-teal-600 text-white border-teal-600"
                            : "bg-white text-slate-600 border-slate-200 hover:border-teal-400 hover:text-teal-700"
                        }`}
                      >
                        {selected ? "✓ " : "+ "}
                        {d}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Fase Proyek
            </label>
            <select
              value={phase}
              onChange={(e) => setPhase(e.target.value as PmbokPhase)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              {PMBOK_PHASES.map((ph, idx) => (
                <option key={ph} value={ph}>
                  0{idx + 1}. {ph}
                </option>
              ))}
            </select>
          </div>

          {/* MS Project Dependency Controls */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Link2 className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              <span>Predecessor (MS Project)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tipe Predecessor
                </label>
                <select
                  value={dependencyType}
                  onChange={(e) => {
                    const nextType = e.target.value as TaskDependencyType;
                    setDependencyType(nextType);
                    if (nextType === "MANUAL") {
                      setPredecessorId("");
                      setLagDays(0);
                    } else if (!predecessorId && availablePredecessors.length > 0) {
                      setPredecessorId(
                        availablePredecessors[availablePredecessors.length - 1].id
                      );
                    }
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                >
                  {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
                    <option
                      key={opt}
                      value={opt}
                      disabled={opt !== "MANUAL" && availablePredecessors.length === 0}
                    >
                      {DEPENDENCY_TYPE_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label
                  className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap"
                  title="Positif = jeda (lag), Negatif = tumpang tindih (lead)"
                >
                  Lag / Lead (Hari Kerja)
                </label>
                <NumericInput
                  integer
                  min={-60}
                  max={120}
                  disabled={dependencyType === "MANUAL"}
                  value={lagDays}
                  fallbackValue={0}
                  placeholder="0"
                  onValueChange={setLagDays}
                  className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
              <div className="sm:col-span-12">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Predecessor
                </label>
                <select
                  value={predecessorId}
                  disabled={dependencyType === "MANUAL" || availablePredecessors.length === 0}
                  onChange={(e) => setPredecessorId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {availablePredecessors.length === 0
                      ? "Belum ada tugas lain"
                      : "Pilih predecessor..."}
                  </option>
                  {availablePredecessors.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} · {t.title} ({formatDateIndo(t.startDate)} – {formatDateIndo(t.deadline)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              {DEPENDENCY_TYPE_DESCRIPTIONS[dependencyType]}
              {dependencyType !== "MANUAL" && (
                <span> (Angka positif = jeda hari kerja, negatif = overlap.)</span>
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Waktu Mulai
                {dependencyType !== "MANUAL" && (
                  <span className="ml-1.5 text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                    Otomatis
                  </span>
                )}
              </label>
              <input
                type="date"
                readOnly={dependencyType !== "MANUAL"}
                min={dependencyType === "MANUAL" ? effectiveConfig.startDate : undefined}
                max={dependencyType === "MANUAL" ? effectiveConfig.endDate : undefined}
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (nextStart) {
                    setDeadline(
                      addWorkdaysSkippingHolidays(
                        nextStart,
                        durationDays || 1,
                        effectiveConfig.workdays
                      )
                    );
                  }
                }}
                className={`w-full px-3 py-2 text-sm font-mono border rounded-lg focus:outline-none ${
                  dependencyType !== "MANUAL"
                    ? "bg-blue-50/60 border-blue-200 text-blue-950"
                    : "border-slate-300 focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                }`}
                required
              />
            </div>

            <div>
              <label
                className="block text-sm font-medium text-slate-700 mb-1 whitespace-nowrap"
                title="Jumlah hari kerja (akhir pekan & tanggal merah dilewati otomatis)"
              >
                Durasi (Hari)
              </label>
              <NumericInput
                integer
                min={1}
                max={365}
                value={durationDays}
                fallbackValue={1}
                placeholder="1"
                onValueChange={(nextDays) => {
                  const safeDays = Math.max(1, Math.min(365, nextDays || 1));
                  setDurationDays(safeDays);
                  if (dependencyType === "MANUAL" && startDate) {
                    setDeadline(
                      addWorkdaysSkippingHolidays(
                        startDate,
                        safeDays,
                        effectiveConfig.workdays
                      )
                    );
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Rencana Selesai
                {dependencyType !== "MANUAL" && (
                  <span className="ml-1.5 text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                    Otomatis
                  </span>
                )}
              </label>
              <input
                type="date"
                readOnly={dependencyType !== "MANUAL"}
                min={dependencyType === "MANUAL" ? effectiveConfig.startDate : undefined}
                max={dependencyType === "MANUAL" ? effectiveConfig.endDate : undefined}
                value={deadline}
                onChange={(e) => {
                  const nextEnd = e.target.value;
                  setDeadline(nextEnd);
                  if (nextEnd && startDate && nextEnd >= startDate) {
                    setDurationDays(
                      Math.max(
                        1,
                        countWorkdaysExcludingHolidays(
                          startDate,
                          nextEnd,
                          effectiveConfig.workdays
                        )
                      )
                    );
                  }
                }}
                className={`w-full px-3 py-2 text-sm font-mono border rounded-lg focus:outline-none ${
                  dependencyType !== "MANUAL"
                    ? "bg-blue-50/60 border-blue-200 text-blue-950"
                    : "border-slate-300 focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                }`}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Prioritas
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                <option value="Not Started">Belum Mulai</option>
                <option value="In Progress">Sedang Berjalan</option>
                <option value="At Risk">Berisiko</option>
                <option value="Overdue">Terlambat</option>
                <option value="Completed">Selesai</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Progres Awal (%)
              </label>
              <NumericInput
                integer
                min={0}
                max={100}
                value={progress}
                fallbackValue={0}
                placeholder="0"
                onValueChange={(next) =>
                  setProgress(Math.min(100, Math.max(0, next || 0)))
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4">
              <label
                className="block text-sm font-medium text-slate-700 mb-1"
                title="Semakin besar bobot, semakin besar pengaruh tugas ini terhadap persentase kesiapan proyek."
              >
                Bobot Tugas (1–10)
              </label>
              <NumericInput
                integer
                min={1}
                max={10}
                value={weight}
                fallbackValue={1}
                placeholder="1"
                onValueChange={(next) =>
                  setWeight(Math.min(10, Math.max(1, next || 1)))
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div className="sm:col-span-8">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Terkait KPI Proyek <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <select
                value={kpiId}
                onChange={(e) => setKpiId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600"
              >
                <option value="">Tidak dikaitkan ke KPI</option>
                {(effectiveConfig.kpis || []).map((k) => (
                  <option key={k.id} value={k.id}>
                    [{k.scope === "SHARED" ? "KPI Bersama" : k.scope}] {k.title} ({k.currentValue}/{k.targetValue} {k.metricUnit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Catatan Terkini
            </label>
            <input
              type="text"
              value={lastUpdateNote}
              onChange={(e) => setLastUpdateNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Kendala / Hambatan (Opsional)
            </label>
            <input
              type="text"
              value={blockerNote}
              onChange={(e) => setBlockerNote(e.target.value)}
              placeholder="Kosongkan apabila tidak ada kendala"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={noMainProjects}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {editingTask ? "Simpan Perubahan" : "Simpan Rencana"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DepartmentModalProps {
  isOpen: boolean;
  departments: string[];
  tasks: ActionTask[];
  onClose: () => void;
  onAddDepartment: (name: string) => boolean;
  onRenameDepartment: (oldName: string, newName: string) => boolean;
  onRemoveDepartment: (name: string) => boolean;
}

export function DepartmentModal({
  isOpen,
  departments,
  tasks,
  onClose,
  onAddDepartment,
  onRenameDepartment,
  onRemoveDepartment,
}: DepartmentModalProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [editingDept, setEditingDept] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    if (isOpen) {
      setName("");
      setError("");
      setEditingDept(null);
      setEditValue("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Nama departemen atau divisi wajib diisi.");
      return;
    }
    const ok = onAddDepartment(trimmed);
    if (ok) {
      setName("");
      setError("");
    } else {
      setError(`Departemen "${trimmed}" sudah terdaftar.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-dept-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2
              id="modal-dept-title"
              className="text-base font-semibold text-slate-900"
            >
              Kelola Departemen & Divisi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Tutup modal departemen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <form onSubmit={handleAdd} className="space-y-2">
            <label
              htmlFor="new-dept-input"
              className="block text-sm font-medium text-slate-700"
            >
              Tambah Departemen / Divisi Baru
            </label>
            <div className="flex items-center gap-2">
              <input
                id="new-dept-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder="Contoh: Legal & Compliance, Finance"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah</span>
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </form>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500">
              Departemen Terdaftar ({departments.length})
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {departments.map((dept) => {
                const count = tasks.filter((t) => t.department === dept).length;
                const isEditing = editingDept === dept;
                return (
                  <div
                    key={dept}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 bg-white text-sm"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = editValue.trim();
                          if (!trimmed) {
                            setError("Nama departemen tidak boleh kosong.");
                            return;
                          }
                          if (trimmed === dept) {
                            setEditingDept(null);
                            return;
                          }
                          const ok = onRenameDepartment(dept, trimmed);
                          if (ok) {
                            setEditingDept(null);
                            setError("");
                          } else {
                            setError(`Departemen "${trimmed}" sudah terdaftar.`);
                          }
                        }}
                        className="flex items-center gap-1.5 flex-1 min-w-0"
                      >
                        <input
                          type="text"
                          value={editValue}
                          onChange={(e) => {
                            setEditValue(e.target.value);
                            setError("");
                          }}
                          autoFocus
                          className="flex-1 min-w-0 px-2.5 py-1 text-xs border border-blue-400 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                        <button
                          type="submit"
                          title="Simpan perubahan"
                          className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDept(null);
                            setError("");
                          }}
                          title="Batal"
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-slate-900">{dept}</span>
                          <span className="ml-2 text-xs font-mono text-slate-500 tabular-nums">
                            ({count} item)
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDept(dept);
                              setEditValue(dept);
                              setError("");
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                            title="Ubah nama departemen"
                            aria-label={`Ubah nama ${dept}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {count === 0 && departments.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => onRemoveDepartment(dept)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              title="Hapus departemen"
                              aria-label={`Hapus ${dept}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 px-1">
                              {count > 0 ? "Aktif" : "Default"}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DataManagementModalProps {
  isOpen: boolean;
  totalTasks: number;
  onClose: () => void;
  onExportExcel: () => void;
  onImportClick: () => void;
  onClearAll: (resetDepartments: boolean) => void;
}

export function DataManagementModal({
  isOpen,
  totalTasks,
  onClose,
  onExportExcel,
  onImportClick,
  onClearAll,
}: DataManagementModalProps) {
  const [resetDepts, setResetDepts] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setResetDepts(false);
      setConfirmClear(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-reset-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <h2
            id="modal-reset-title"
            className="text-base font-semibold text-slate-900"
          >
            Cadangan & Reset Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Tutup modal data"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Ekspor &amp; Impor Excel ({totalTasks} item)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportExcel}
                className="px-3.5 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100/80 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Ekspor Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={onImportClick}
                className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Impor Excel (.xlsx)</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Format <strong>.xlsx</strong> rapi kolom dan barisnya, siap dibuka di Microsoft Excel maupun Google Sheets.
            </p>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Pengaturan Ulang Basis Data
            </div>

            <div className="p-4 rounded-lg border border-red-200 bg-red-50/50 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-red-900">
                  Hapus &amp; Reset Total Project
                </h3>
                <p className="text-xs text-red-800/80 mt-1">
                  Menghapus seluruh rencana kerja ({totalTasks} item → 0), mereset judul &amp; target Go-Live lama, dan mengosongkan cache browser sepenuhnya.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetDepts}
                  onChange={(e) => setResetDepts(e.target.checked)}
                  className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span>Kembalikan daftar departemen ke konfigurasi awal (6 departemen)</span>
              </label>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset &amp; Kosongkan Semua Data</span>
                </button>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-red-900">
                    Konfirmasi: Yakin ingin mereset total project &amp; menghapus seluruh {totalTasks} rencana kerja?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onClearAll(resetDepts)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ya, Hapus Permanen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
