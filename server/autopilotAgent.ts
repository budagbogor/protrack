import crypto from "crypto";
import { generateAiCompletion, getAiConfigStatus } from "./aiProvider.js";
import {
  buildProjectIntelligence,
  recordAgentReminderSent,
  type ProjectIntelligenceReport,
} from "./agentIntelligence.js";
import {
  buildProfessionalEmailHtml,
  computeEmailFingerprint,
  getEmailConfigStatus,
  getManagerEmail,
  hasSentFingerprint,
  isValidEmail,
  recordEmailDispatchLog,
  sendResendEmail,
} from "./emailService.js";
import { getNeonPool } from "./neonRoutes.js";
import {
  computeWhatsappFingerprint,
  formatWhatsappReminderMessage,
  getDefaultWhatsappGroupId,
  getWhatsappConfigStatus,
  hasSentWhatsappFingerprint,
  normalizeWhatsappTarget,
  recordWhatsappDispatchLog,
  sendFonnteMessage,
} from "./whatsappService.js";

export interface EnhancedCommentPayload {
  authorName: string;
  kind?: string;
  message: string;
  createdAt?: string;
}

export interface EnhancedTaskPayload {
  id: string;
  title: string;
  department: string;
  phase?: string;
  pic: string;
  startDate: string;
  deadline: string;
  baselineStartDate?: string;
  baselineDeadline?: string;
  progress: number;
  status: string;
  priority: string;
  lastUpdateNote: string;
  lastUpdatedAt?: string;
  blockerNote?: string;
  comments?: EnhancedCommentPayload[];
}

export interface ServerTeamMember {
  id?: string;
  name?: string;
  role?: string;
  department?: string;
  email?: string;
  phone?: string;
  capacityPct?: number;
}

export interface ServerProjectConfig {
  projectTitle?: string;
  projectCode?: string;
  projectLead?: string;
  sponsorName?: string;
  startDate?: string;
  endDate?: string;
  goLiveDate?: string;
  dueSoonDays?: number;
  behindTolerancePct?: number;
  whatsappGroupId?: string;
}

export interface ServerDiagnostics {
  missedStart: EnhancedTaskPayload[];
  behindSchedule: EnhancedTaskPayload[];
  dueSoonOrOverdue: EnhancedTaskPayload[];
  shouldBeDone: EnhancedTaskPayload[];
  baselineSlipped: Array<EnhancedTaskPayload & { slipDays: number }>;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getLocalTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  if (!ISO_DATE_RE.test(fromIso) || !ISO_DATE_RE.test(toIso)) return 0;
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function computeBaselineSlipDays(baselineDeadline?: string, currentDeadline?: string): number {
  if (!baselineDeadline || !currentDeadline) return 0;
  if (!ISO_DATE_RE.test(baselineDeadline) || !ISO_DATE_RE.test(currentDeadline)) return 0;
  return diffDaysIso(baselineDeadline, currentDeadline);
}

export function formatEnhancedTaskLine(t: EnhancedTaskPayload): string {
  const slipDays = computeBaselineSlipDays(t.baselineDeadline, t.deadline);
  const baselinePart =
    t.baselineDeadline && ISO_DATE_RE.test(t.baselineDeadline) && slipDays !== 0
      ? ` | Pergeseran Baseline: ${slipDays > 0 ? `+${slipDays}` : slipDays} hari (awal ${t.baselineDeadline})`
      : "";
  const blockerPart = t.blockerNote ? ` | Kendala/Blocker: ${t.blockerNote}` : "";
  const commentsPart =
    Array.isArray(t.comments) && t.comments.length > 0
      ? ` | Diskusi terbaru: ${t.comments
          .slice(-2)
          .map((c) => `${c.authorName || "Tim"} (${c.kind || "note"}): ${c.message}`)
          .join(" ; ")}`
      : "";
  return `- [${t.id}] "${t.title}" | Dept: ${t.department} | Fase: ${t.phase || "Eksekusi"} | PIC: ${t.pic} | Jadwal: ${t.startDate} s.d. ${t.deadline}${baselinePart} | Progress: ${t.progress}% | Status: ${t.status} | Prioritas: ${t.priority} | Catatan: ${t.lastUpdateNote || "-"}${blockerPart}${commentsPart}`;
}

export function computeServerDiagnostics(
  tasks: EnhancedTaskPayload[],
  todayIso: string,
  config?: ServerProjectConfig
): ServerDiagnostics {
  const dueSoonDays = Math.min(60, Math.max(1, Number(config?.dueSoonDays) || 3));
  const behindTolerancePct = Math.min(50, Math.max(0, Number(config?.behindTolerancePct) || 15));

  const missedStart: EnhancedTaskPayload[] = [];
  const behindSchedule: EnhancedTaskPayload[] = [];
  const dueSoonOrOverdue: EnhancedTaskPayload[] = [];
  const shouldBeDone: EnhancedTaskPayload[] = [];
  const baselineSlipped: Array<EnhancedTaskPayload & { slipDays: number }> = [];

  for (const t of tasks) {
    const isCompleted = t.status === "Completed" || t.progress >= 100;
    const slipDays = computeBaselineSlipDays(t.baselineDeadline, t.deadline);
    if (slipDays > 0) {
      baselineSlipped.push({ ...t, slipDays });
    }
    if (isCompleted) continue;

    const hasStart = ISO_DATE_RE.test(t.startDate);
    const hasDeadline = ISO_DATE_RE.test(t.deadline);

    if (hasStart && t.progress === 0 && diffDaysIso(t.startDate, todayIso) > 0) {
      missedStart.push(t);
    }

    if (hasStart && hasDeadline) {
      const elapsedFromStart = diffDaysIso(t.startDate, todayIso);
      const daysUntilDeadline = diffDaysIso(todayIso, t.deadline);
      if (elapsedFromStart >= 0 && daysUntilDeadline >= 0) {
        const totalDuration = Math.max(1, diffDaysIso(t.startDate, t.deadline));
        const expectedPct = Math.min(100, Math.round((elapsedFromStart / totalDuration) * 100));
        if (t.progress < expectedPct - behindTolerancePct) {
          behindSchedule.push(t);
        }
      }
    }

    if (hasDeadline) {
      const remaining = diffDaysIso(todayIso, t.deadline);
      if (remaining < 0) {
        shouldBeDone.push(t);
        dueSoonOrOverdue.push(t);
      } else if (remaining <= dueSoonDays) {
        dueSoonOrOverdue.push(t);
      }
    }
  }

  return {
    missedStart,
    behindSchedule,
    dueSoonOrOverdue,
    shouldBeDone,
    baselineSlipped,
  };
}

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

interface AgentAnalysisOutput {
  mode: "ai" | "rule-based";
  healthStatus: "Sehat" | "Perlu Perhatian" | "Kritis";
  executiveSummary: string;
  warnings: AgentWarning[];
  pushMessages: AgentPushMessage[];
  recommendations: string[];
}

function buildRuleBasedAnalysis(
  projTitle: string,
  todayIso: string,
  tasks: EnhancedTaskPayload[],
  diagnostics: ServerDiagnostics,
  intelligence?: ProjectIntelligenceReport
): AgentAnalysisOutput {
  const warnings: AgentWarning[] = [];
  const byPic = new Map<string, EnhancedTaskPayload[]>();
  const escalationMap = new Map<string, 1 | 2 | 3>();
  if (intelligence) {
    for (const e of intelligence.escalations) {
      escalationMap.set(e.taskId, e.escalationLevel);
    }
  }

  const registerPic = (t: EnhancedTaskPayload) => {
    const key = `${t.pic}::${t.department}`;
    const list = byPic.get(key) || [];
    if (!list.some((x) => x.id === t.id)) byPic.set(key, [...list, t]);
  };

  for (const t of diagnostics.dueSoonOrOverdue) {
    warnings.push({
      severity: "critical",
      title: `Tenggat Kritis: ${t.title}`,
      detail: `PIC ${t.pic} (${t.department}) — progres ${t.progress}%, tenggat ${t.deadline}.${t.blockerNote ? ` Kendala: ${t.blockerNote}` : ""}`,
      department: t.department,
      pic: t.pic,
      taskIds: [t.id],
    });
    registerPic(t);
  }
  for (const t of diagnostics.missedStart) {
    warnings.push({
      severity: "warning",
      title: `Belum Dimulai Lewat Jadwal: ${t.title}`,
      detail: `Dijadwalkan mulai ${t.startDate} namun progres masih 0% (${t.pic} - ${t.department}).`,
      department: t.department,
      pic: t.pic,
      taskIds: [t.id],
    });
    registerPic(t);
  }
  for (const t of diagnostics.behindSchedule) {
    if (warnings.some((w) => w.taskIds.includes(t.id))) continue;
    warnings.push({
      severity: "warning",
      title: `Progres Tertinggal: ${t.title}`,
      detail: `Saat ini ${t.progress}% (PIC: ${t.pic}, tenggat ${t.deadline}). Perlu percepatan.`,
      department: t.department,
      pic: t.pic,
      taskIds: [t.id],
    });
    registerPic(t);
  }
  for (const t of diagnostics.baselineSlipped) {
    if (warnings.some((w) => w.taskIds.includes(t.id))) continue;
    warnings.push({
      severity: "info",
      title: `Pergeseran Baseline (+${t.slipDays} hari): ${t.title}`,
      detail: `Tenggat mundur dari ${t.baselineDeadline} ke ${t.deadline} (PIC: ${t.pic}).`,
      department: t.department,
      pic: t.pic,
      taskIds: [t.id],
    });
  }

  const pushMessages: AgentPushMessage[] = Array.from(byPic.entries()).map(([key, items]) => {
    const [recipientName, department] = key.split("::");
    const hasCritical = items.some((it) =>
      diagnostics.dueSoonOrOverdue.some((d) => d.id === it.id)
    );
    const maxEscalation = items.reduce<1 | 2 | 3>((acc, it) => {
      const lv = escalationMap.get(it.id) || 1;
      return lv > acc ? lv : acc;
    }, 1);
    const urgency: "Tinggi" | "Sedang" | "Rendah" =
      maxEscalation === 3 || hasCritical ? "Tinggi" : "Sedang";
    const prefix =
      maxEscalation === 3
        ? "[ESKALASI L3 - KRITIS] "
        : maxEscalation === 2
        ? "[PERINGATAN L2] "
        : "";
    return {
      recipientName: recipientName || "Tim",
      department: department || "Umum",
      urgency,
      escalationLevel: maxEscalation,
      taskIds: items.map((it) => it.id),
      title: `${prefix}Pengingat ${projTitle}: ${items.length} aktivitas perlu pembaruan`,
      message: `Halo ${recipientName},\n\n${
        maxEscalation === 3
          ? "Aktivitas berikut telah melewati beberapa peringatan/tenggat dan memerlukan tindakan eskalasi segera hari ini."
          : maxEscalation === 2
          ? "Aktivitas berikut memerlukan perhatian tegas karena terdeteksi stagnan, mundur dari baseline, atau sudah pernah diingatkan."
          : `Mohon pembaruan status pada proyek ${projTitle} per ${todayIso} untuk aktivitas berikut:`
      }\n${items
        .map((it) => {
          const slip = computeBaselineSlipDays(it.baselineDeadline, it.deadline);
          const slipText = slip > 0 ? `, geser baseline +${slip} hari` : "";
          return `- [${it.id}] ${it.title} (${it.progress}%, tenggat ${it.deadline}${slipText})`;
        })
        .join("\n")}\n\nMohon sampaikan kendala apabila memerlukan bantuan lintas divisi.`,
    };
  });

  const criticalCount = warnings.filter((w) => w.severity === "critical").length;
  const healthStatus: AgentAnalysisOutput["healthStatus"] =
    criticalCount > 0 ? "Kritis" : warnings.length > 0 ? "Perlu Perhatian" : "Sehat";

  return {
    mode: "rule-based",
    healthStatus,
    executiveSummary:
      warnings.length === 0
        ? `Seluruh ${tasks.length} aktivitas proyek ${projTitle} berada dalam pantauan normal per ${todayIso}.`
        : `Ditemukan ${warnings.length} peringatan (${criticalCount} kritis) pada proyek ${projTitle} per ${todayIso} yang memerlukan tindak lanjut dari ${pushMessages.length} PIC.`,
    warnings: warnings.slice(0, 12),
    pushMessages,
    recommendations:
      warnings.length > 0
        ? [
            "Tindak lanjuti tugas berstatus kritis/overdue hari ini bersama PIC terkait.",
            "Lakukan check-in singkat pada aktivitas yang belum dimulai melewati jadwal.",
            "Pantau tugas yang mengalami pergeseran baseline agar tidak mengganggu target Go-Live.",
          ]
        : ["Pertahankan ritme pembaruan rutin setiap PIC di LaunchTrack."],
  };
}

async function analyzeProjectWithAiOrRules(params: {
  projTitle: string;
  projLead: string;
  todayIso: string;
  tasks: EnhancedTaskPayload[];
  diagnostics: ServerDiagnostics;
  intelligence?: ProjectIntelligenceReport;
}): Promise<AgentAnalysisOutput> {
  const aiStatus = getAiConfigStatus();
  if (!aiStatus.configured) {
    return buildRuleBasedAnalysis(
      params.projTitle,
      params.todayIso,
      params.tasks,
      params.diagnostics,
      params.intelligence
    );
  }
  try {
    const taskSummary = params.tasks.slice(0, 150).map(formatEnhancedTaskLine).join("\n");
    const systemInstruction = `Anda adalah Agen Manajer Proyek AI senior untuk "${params.projTitle}" (PIC Utama: ${params.projLead}). Analisis risiko jadwal, pergeseran baseline, prediksi dampak Go-Live, aktivitas stagnan/eskalasi bertingkat (L1/L2/L3), beban kerja tim (overload & saran realokasi), serta diskusi terbaru tim. Susun peringatan, rekomendasi strategis, dan pesan pengingat personal yang formal, sopan, dan tegas sesuai level eskalasinya dalam Bahasa Indonesia tanpa emoji.`;
    const prompt = `Tanggal Acuan: ${params.todayIso}

${params.intelligence?.promptContextBlock || ""}

Data Tugas:
${taskSummary}

Diagnostik Otomatis:
- Belum mulai lewat jadwal: ${params.diagnostics.missedStart.length}
- Progres tertinggal: ${params.diagnostics.behindSchedule.length}
- Mendekati/lewat tenggat: ${params.diagnostics.dueSoonOrOverdue.length}
- Belum tuntas lewat tenggat: ${params.diagnostics.shouldBeDone.length}
- Pergeseran baseline (mundur): ${params.diagnostics.baselineSlipped.length}

Balas JSON valid persis dengan struktur:
{
  "healthStatus": "Sehat" | "Perlu Perhatian" | "Kritis",
  "executiveSummary": "ringkasan 2-3 kalimat mencakup prediksi Go-Live",
  "warnings": [{ "severity": "critical" | "warning" | "info", "title": "...", "detail": "...", "department": "...", "pic": "...", "taskIds": ["..."] }],
  "pushMessages": [{ "recipientName": "...", "department": "...", "urgency": "Tinggi" | "Sedang" | "Rendah", "escalationLevel": 1 | 2 | 3, "taskIds": ["..."], "title": "...", "message": "pesan sopan & tegas sesuai level eskalasi" }],
  "recommendations": ["rekomendasi 1", "rekomendasi 2", "rekomendasi 3"]
}`;

    const raw = await generateAiCompletion({ systemInstruction, prompt, jsonMode: true });
    const parsed = JSON.parse(raw || "{}");
    const fallback = buildRuleBasedAnalysis(
      params.projTitle,
      params.todayIso,
      params.tasks,
      params.diagnostics,
      params.intelligence
    );
    return {
      mode: "ai",
      healthStatus:
        parsed.healthStatus === "Kritis" || parsed.healthStatus === "Perlu Perhatian"
          ? parsed.healthStatus
          : fallback.healthStatus,
      executiveSummary:
        typeof parsed.executiveSummary === "string" && parsed.executiveSummary.trim()
          ? parsed.executiveSummary.trim()
          : fallback.executiveSummary,
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings : fallback.warnings,
      pushMessages: Array.isArray(parsed.pushMessages) ? parsed.pushMessages : fallback.pushMessages,
      recommendations: Array.isArray(parsed.recommendations)
        ? parsed.recommendations
        : fallback.recommendations,
    };
  } catch (err) {
    console.error("[Autopilot AI] Fallback ke mode aturan:", err instanceof Error ? err.message : err);
    return buildRuleBasedAnalysis(
      params.projTitle,
      params.todayIso,
      params.tasks,
      params.diagnostics,
      params.intelligence
    );
  }
}

function findTeamMemberEmail(members: ServerTeamMember[], name: string): string | null {
  const q = name.trim().toLowerCase();
  if (!q) return null;
  const exact = members.find((m) => (m.name || "").trim().toLowerCase() === q);
  if (exact?.email && isValidEmail(exact.email)) return exact.email.trim();
  const partial = members.find((m) => {
    const mn = (m.name || "").trim().toLowerCase();
    return mn && (mn.includes(q) || q.includes(mn));
  });
  if (partial?.email && isValidEmail(partial.email)) return partial.email.trim();
  return null;
}

function findTeamMemberPhone(members: ServerTeamMember[], name: string): string | null {
  const q = name.trim().toLowerCase();
  if (!q) return null;
  const exact = members.find((m) => (m.name || "").trim().toLowerCase() === q);
  if (exact?.phone && normalizeWhatsappTarget(exact.phone).ok) return exact.phone.trim();
  const partial = members.find((m) => {
    const mn = (m.name || "").trim().toLowerCase();
    return mn && (mn.includes(q) || q.includes(mn));
  });
  if (partial?.phone && normalizeWhatsappTarget(partial.phone).ok) return partial.phone.trim();
  return null;
}

export interface AutopilotProjectDetail {
  projectId: string;
  projectTitle: string;
  healthStatus: string;
  analysisMode: "ai" | "rule-based";
  warningsCount: number;
  plannedMessages: number;
  emailsSent: number;
  emailsSkipped: number;
  emailsFailed: number;
  missingEmailPics: string[];
  managerDigestSent: boolean;
  waSent: number;
  waSkipped: number;
  waFailed: number;
  missingPhonePics: string[];
  waGroupDigestSent: boolean;
  note?: string;
}

export interface AutopilotCycleResult {
  ok: boolean;
  ranAt: string;
  dateIso: string;
  dryRun: boolean;
  triggerMode: "autopilot" | "manual";
  projectsScanned: number;
  emailsSent: number;
  emailsPlanned: number;
  emailsSkipped: number;
  emailsFailed: number;
  missingEmailPics: string[];
  emailConfigured: boolean;
  waSent: number;
  waSkipped: number;
  waFailed: number;
  missingPhonePics: string[];
  waConfigured: boolean;
  error?: string;
  details: AutopilotProjectDetail[];
}

export async function runAutopilotCycle(options: {
  triggerMode: "autopilot" | "manual";
  projectIdFilter?: string;
  dryRun?: boolean;
  forceBypassAntiSpam?: boolean;
}): Promise<AutopilotCycleResult> {
  const ranAt = new Date().toISOString();
  const dateIso = getLocalTodayIso();
  const dryRun = Boolean(options.dryRun);
  const emailCfg = getEmailConfigStatus();
  const waCfg = getWhatsappConfigStatus();
  const managerEmail = getManagerEmail();

  const pool = getNeonPool();
  if (!pool) {
    return {
      ok: false,
      ranAt,
      dateIso,
      dryRun,
      triggerMode: options.triggerMode,
      projectsScanned: 0,
      emailsSent: 0,
      emailsPlanned: 0,
      emailsSkipped: 0,
      emailsFailed: 0,
      missingEmailPics: [],
      emailConfigured: emailCfg.configured,
      waSent: 0,
      waSkipped: 0,
      waFailed: 0,
      missingPhonePics: [],
      waConfigured: waCfg.configured,
      error: "Database Neon belum terhubung (DATABASE_URL kosong).",
      details: [],
    };
  }

  try {
    const projQuery = options.projectIdFilter
      ? pool.query(
          "SELECT id, config, team_members, notifications FROM projects WHERE id = $1",
          [options.projectIdFilter]
        )
      : pool.query(
          "SELECT id, config, team_members, notifications FROM projects WHERE id <> 'prj-placeholder' ORDER BY updated_at DESC"
        );
    const [projRes, taskRes] = await Promise.all([
      projQuery,
      pool.query("SELECT project_id, data FROM tasks ORDER BY updated_at ASC"),
    ]);

    const tasksByProject = new Map<string, EnhancedTaskPayload[]>();
    for (const row of taskRes.rows) {
      const data = row.data as Partial<EnhancedTaskPayload> | null;
      if (!data || typeof data !== "object") continue;
      const list = tasksByProject.get(row.project_id) || [];
      list.push({
        id: String(data.id || "TSK"),
        title: String(data.title || "Rencana Kerja"),
        department: String(data.department || "Umum"),
        phase: data.phase ? String(data.phase) : "Eksekusi",
        pic: String(data.pic || "-"),
        startDate: String(data.startDate || ""),
        deadline: String(data.deadline || ""),
        baselineStartDate: data.baselineStartDate ? String(data.baselineStartDate) : undefined,
        baselineDeadline: data.baselineDeadline ? String(data.baselineDeadline) : undefined,
        progress: Number.isFinite(Number(data.progress)) ? Number(data.progress) : 0,
        status: String(data.status || "Not Started"),
        priority: String(data.priority || "Sedang"),
        lastUpdateNote: String(data.lastUpdateNote || ""),
        lastUpdatedAt: data.lastUpdatedAt ? String(data.lastUpdatedAt) : undefined,
        blockerNote: data.blockerNote ? String(data.blockerNote) : undefined,
        comments: Array.isArray(data.comments) ? data.comments.slice(-3) : undefined,
      });
      tasksByProject.set(row.project_id, list);
    }

    let totalSent = 0;
    let totalPlanned = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    let totalWaSent = 0;
    let totalWaSkipped = 0;
    let totalWaFailed = 0;
    const allMissingPics = new Set<string>();
    const allMissingPhonePics = new Set<string>();
    const details: AutopilotProjectDetail[] = [];

    for (const proj of projRes.rows) {
      const projectId = String(proj.id);
      const config = (proj.config || {}) as ServerProjectConfig;
      const projTitle = String(config.projectTitle || projectId);
      const projLead = String(config.projectLead || "-");
      const teamMembers = Array.isArray(proj.team_members)
        ? (proj.team_members as ServerTeamMember[])
        : [];
      const existingNotifs = Array.isArray(proj.notifications) ? [...proj.notifications] : [];
      const tasks = tasksByProject.get(projectId) || [];

      if (tasks.length === 0) {
        details.push({
          projectId,
          projectTitle: projTitle,
          healthStatus: "Sehat",
          analysisMode: "rule-based",
          warningsCount: 0,
          plannedMessages: 0,
          emailsSent: 0,
          emailsSkipped: 0,
          emailsFailed: 0,
          missingEmailPics: [],
          managerDigestSent: false,
          waSent: 0,
          waSkipped: 0,
          waFailed: 0,
          missingPhonePics: [],
          waGroupDigestSent: false,
          note: "Belum ada rencana kerja di proyek ini.",
        });
        continue;
      }

      const diagnostics = computeServerDiagnostics(tasks, dateIso, config);
      const intelligence = await buildProjectIntelligence(
        projectId,
        tasks,
        teamMembers,
        dateIso,
        config
      );
      const hasAnySignal =
        diagnostics.missedStart.length > 0 ||
        diagnostics.behindSchedule.length > 0 ||
        diagnostics.dueSoonOrOverdue.length > 0 ||
        diagnostics.baselineSlipped.length > 0 ||
        intelligence.staleTasks.length > 0 ||
        intelligence.escalations.length > 0 ||
        intelligence.overloadedMembers.length > 0;

      if (!hasAnySignal && !options.projectIdFilter) {
        details.push({
          projectId,
          projectTitle: projTitle,
          healthStatus: "Sehat",
          analysisMode: "rule-based",
          warningsCount: 0,
          plannedMessages: 0,
          emailsSent: 0,
          emailsSkipped: 0,
          emailsFailed: 0,
          missingEmailPics: [],
          managerDigestSent: false,
          waSent: 0,
          waSkipped: 0,
          waFailed: 0,
          missingPhonePics: [],
          waGroupDigestSent: false,
          note: "Seluruh aktivitas berjalan sesuai jadwal.",
        });
        continue;
      }

      const analysis = await analyzeProjectWithAiOrRules({
        projTitle,
        projLead,
        todayIso: dateIso,
        tasks,
        diagnostics,
        intelligence,
      });

      let projSent = 0;
      let projSkipped = 0;
      let projFailed = 0;
      let managerDigestSent = false;
      let projWaSent = 0;
      let projWaSkipped = 0;
      let projWaFailed = 0;
      let waGroupDigestSent = false;
      const projMissingPics: string[] = [];
      const projMissingPhonePics: string[] = [];
      const newNotifs: unknown[] = [];

      for (const msg of analysis.pushMessages) {
        totalPlanned += 1;
        const email = findTeamMemberEmail(teamMembers, msg.recipientName);
        const phone = findTeamMemberPhone(teamMembers, msg.recipientName);

        // --- Email channel (Resend) ---
        if (!email) {
          projMissingPics.push(msg.recipientName);
          allMissingPics.add(`${msg.recipientName} (${projTitle})`);
        } else {
          const fingerprint = computeEmailFingerprint({
            projectId,
            recipientEmail: email,
            urgency: msg.urgency,
            taskIds: msg.taskIds,
            dateIso,
            scopeTag: "pic",
          });

          if (!options.forceBypassAntiSpam && (await hasSentFingerprint(fingerprint))) {
            projSkipped += 1;
            totalSkipped += 1;
          } else if (!dryRun) {
            const html = buildProfessionalEmailHtml({
              projectTitle: projTitle,
              recipientName: msg.recipientName,
              department: msg.department,
              urgency: msg.urgency,
              title: msg.title,
              message: msg.message,
              taskIds: msg.taskIds,
            });

            const sendRes = await sendResendEmail({
              to: email,
              subject: `[LaunchTrack] ${msg.title}`,
              text: msg.message,
              html,
            });

            await recordEmailDispatchLog({
              projectId,
              projectTitle: projTitle,
              recipientName: msg.recipientName,
              recipientEmail: email,
              department: msg.department,
              subject: `[LaunchTrack] ${msg.title}`,
              urgency: msg.urgency,
              taskIds: msg.taskIds,
              fingerprint,
              triggerMode: options.triggerMode,
              status: sendRes.ok ? "sent" : "failed",
              providerMessageId: sendRes.messageId ?? null,
              errorMessage: sendRes.error ?? null,
            });

            if (sendRes.ok) {
              projSent += 1;
              totalSent += 1;
              await recordAgentReminderSent(projectId, msg.taskIds);
              newNotifs.push({
                id: `ntf-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
                createdAt: new Date().toISOString(),
                severity:
                  msg.urgency === "Tinggi" ? "critical" : msg.urgency === "Sedang" ? "warning" : "info",
                recipientName: msg.recipientName,
                recipientEmail: email,
                recipientPhone: phone || undefined,
                department: msg.department,
                taskIds: msg.taskIds,
                title: msg.title,
                message: msg.message,
                read: false,
                channels: ["in-app", "email"],
              });
            } else {
              projFailed += 1;
              totalFailed += 1;
            }
          }
        }

        // --- WhatsApp channel (Fonnte) ---
        if (!phone) {
          projMissingPhonePics.push(msg.recipientName);
          allMissingPhonePics.add(`${msg.recipientName} (${projTitle})`);
        } else if (waCfg.configured) {
          const normalized = normalizeWhatsappTarget(phone, waCfg.countryCode);
          if (normalized.ok) {
            const waFp = computeWhatsappFingerprint({
              projectId,
              recipientTarget: normalized.target,
              urgency: msg.urgency,
              taskIds: msg.taskIds,
              dateIso,
              scopeTag: "pic",
            });
            if (!options.forceBypassAntiSpam && (await hasSentWhatsappFingerprint(waFp))) {
              projWaSkipped += 1;
              totalWaSkipped += 1;
            } else if (!dryRun) {
              const waText = formatWhatsappReminderMessage({
                projectTitle: projTitle,
                recipientName: msg.recipientName,
                department: msg.department,
                urgency: msg.urgency,
                title: msg.title,
                message: msg.message,
                taskIds: msg.taskIds,
              });
              const waRes = await sendFonnteMessage({
                target: normalized.target,
                message: waText,
                delay: "2-5",
              });
              await recordWhatsappDispatchLog({
                projectId,
                projectTitle: projTitle,
                recipientName: msg.recipientName,
                recipientTarget: normalized.target,
                targetType: normalized.targetType,
                department: msg.department,
                urgency: msg.urgency,
                taskIds: msg.taskIds,
                fingerprint: waFp,
                triggerMode: options.triggerMode,
                status: waRes.ok ? "sent" : "failed",
                providerMessageId: waRes.messageId ?? null,
                errorMessage: waRes.error ?? null,
              });
              if (waRes.ok) {
                projWaSent += 1;
                totalWaSent += 1;
                await recordAgentReminderSent(projectId, msg.taskIds);
                newNotifs.push({
                  id: `ntf-wa-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
                  createdAt: new Date().toISOString(),
                  severity:
                    msg.urgency === "Tinggi" ? "critical" : msg.urgency === "Sedang" ? "warning" : "info",
                  recipientName: msg.recipientName,
                  recipientPhone: normalized.target,
                  department: msg.department,
                  taskIds: msg.taskIds,
                  title: msg.title,
                  message: msg.message,
                  read: false,
                  channels: ["in-app", "whatsapp"],
                });
              } else {
                projWaFailed += 1;
                totalWaFailed += 1;
              }
            }
          }
        }
      }

      // Optional daily executive digest to MANAGER_EMAIL
      if (managerEmail && analysis.warnings.length > 0 && !dryRun) {
        const digestFp = computeEmailFingerprint({
          projectId,
          recipientEmail: managerEmail,
          urgency: analysis.healthStatus,
          taskIds: analysis.warnings.flatMap((w) => w.taskIds).slice(0, 20),
          dateIso,
          scopeTag: "manager-digest",
        });
        const alreadySentDigest =
          !options.forceBypassAntiSpam && (await hasSentFingerprint(digestFp));
        if (!alreadySentDigest) {
          const digestLines = [
            `Ringkasan Eksekutif Harian (${dateIso}) — Status: ${analysis.healthStatus}`,
            `Prediksi Go-Live: ${intelligence.goLiveForecast.riskLevel} — ${intelligence.goLiveForecast.summary}`,
            "",
            analysis.executiveSummary,
            "",
            ...(intelligence.escalations.length > 0
              ? [
                  `Eskalasi Bertingkat (${intelligence.escalations.length}):`,
                  ...intelligence.escalations
                    .slice(0, 5)
                    .map((e) => `- [L${e.escalationLevel}] ${e.taskId} ${e.title} (${e.pic}): ${e.reason}`),
                  "",
                ]
              : []),
            `Peringatan Aktif (${analysis.warnings.length}):`,
            ...analysis.warnings.slice(0, 8).map((w) => `- [${w.severity.toUpperCase()}] ${w.title}: ${w.detail}`),
            ...(intelligence.reallocationSuggestions.length > 0
              ? [
                  "",
                  "Saran Realokasi Beban Kerja:",
                  ...intelligence.reallocationSuggestions.map(
                    (r) => `- [${r.taskId}] ${r.taskTitle}: ${r.fromPic} (${r.fromLoadPct}%) -> ${r.toPic} (${r.toLoadPct}%)`
                  ),
                ]
              : []),
            "",
            "Rekomendasi Utama:",
            ...analysis.recommendations.slice(0, 5).map((r, i) => `${i + 1}. ${r}`),
          ].join("\n");
          const digestTitle = `Ringkasan Harian ${projTitle} — ${analysis.healthStatus}`;
          const html = buildProfessionalEmailHtml({
            projectTitle: projTitle,
            recipientName: "Manajer / PMO",
            urgency: analysis.healthStatus === "Kritis" ? "Tinggi" : "Info",
            title: digestTitle,
            message: digestLines,
            isDigest: true,
          });
          const res = await sendResendEmail({
            to: managerEmail,
            subject: `[LaunchTrack Digest] ${digestTitle}`,
            text: digestLines,
            html,
          });
          await recordEmailDispatchLog({
            projectId,
            projectTitle: projTitle,
            recipientName: "Manajer / PMO",
            recipientEmail: managerEmail,
            department: "Manajemen",
            subject: `[LaunchTrack Digest] ${digestTitle}`,
            urgency: analysis.healthStatus,
            taskIds: [],
            fingerprint: digestFp,
            triggerMode: options.triggerMode,
            status: res.ok ? "sent" : "failed",
            providerMessageId: res.messageId ?? null,
            errorMessage: res.error ?? null,
          });
          if (res.ok) {
            managerDigestSent = true;
            projSent += 1;
            totalSent += 1;
          } else {
            projFailed += 1;
            totalFailed += 1;
          }
        }
      }

      // Optional daily summary to Project WhatsApp Group (Fonnte)
      const projectGroupId =
        typeof config.whatsappGroupId === "string" && config.whatsappGroupId.trim()
          ? config.whatsappGroupId.trim()
          : getDefaultWhatsappGroupId();
      if (waCfg.configured && projectGroupId && analysis.warnings.length > 0 && !dryRun) {
        const normalizedGroup = normalizeWhatsappTarget(projectGroupId, waCfg.countryCode);
        if (normalizedGroup.ok && normalizedGroup.targetType === "group") {
          const groupFp = computeWhatsappFingerprint({
            projectId,
            recipientTarget: normalizedGroup.target,
            urgency: analysis.healthStatus,
            taskIds: analysis.warnings.flatMap((w) => w.taskIds).slice(0, 20),
            dateIso,
            scopeTag: "wa-group-digest",
          });
          const alreadySentGroup =
            !options.forceBypassAntiSpam && (await hasSentWhatsappFingerprint(groupFp));
          if (!alreadySentGroup) {
            const groupBody = [
              `Status Kesehatan: *${analysis.healthStatus}* (${dateIso})`,
              `Prediksi Go-Live: *${intelligence.goLiveForecast.riskLevel}* (${intelligence.goLiveForecast.projectedGoLiveDate})`,
              analysis.executiveSummary,
              "",
              ...(intelligence.escalations.length > 0
                ? [
                    `Eskalasi Aktif (${intelligence.escalations.length}):`,
                    ...intelligence.escalations
                      .slice(0, 4)
                      .map((e) => `- [L${e.escalationLevel}] ${e.taskId} ${e.title} (${e.pic})`),
                    "",
                  ]
                : []),
              `Peringatan Aktif (${analysis.warnings.length}):`,
              ...analysis.warnings
                .slice(0, 6)
                .map((w) => `- [${w.severity.toUpperCase()}] ${w.title} (PIC: ${w.pic})`),
              ...(intelligence.reallocationSuggestions.length > 0
                ? [
                    "",
                    `Saran Realokasi: ${intelligence.reallocationSuggestions
                      .slice(0, 2)
                      .map((r) => `${r.taskId} (${r.fromPic} -> ${r.toPic})`)
                      .join(", ")}`,
                  ]
                : []),
              "",
              "Rekomendasi:",
              ...analysis.recommendations.slice(0, 3).map((r, i) => `${i + 1}. ${r}`),
            ].join("\n");
            const waText = formatWhatsappReminderMessage({
              projectTitle: projTitle,
              recipientName: "Grup Proyek",
              urgency: analysis.healthStatus === "Kritis" ? "Tinggi" : "Info",
              title: `Ringkasan Harian ${projTitle}`,
              message: groupBody,
              isGroupDigest: true,
            });
            const groupRes = await sendFonnteMessage({
              target: normalizedGroup.target,
              message: waText,
            });
            await recordWhatsappDispatchLog({
              projectId,
              projectTitle: projTitle,
              recipientName: "Grup WhatsApp Proyek",
              recipientTarget: normalizedGroup.target,
              targetType: "group",
              department: "Semua",
              urgency: analysis.healthStatus,
              taskIds: [],
              fingerprint: groupFp,
              triggerMode: options.triggerMode,
              status: groupRes.ok ? "sent" : "failed",
              providerMessageId: groupRes.messageId ?? null,
              errorMessage: groupRes.error ?? null,
            });
            if (groupRes.ok) {
              waGroupDigestSent = true;
              projWaSent += 1;
              totalWaSent += 1;
            } else {
              projWaFailed += 1;
              totalWaFailed += 1;
            }
          }
        }
      }

      if (newNotifs.length > 0 && !dryRun) {
        const merged = [...newNotifs, ...existingNotifs].slice(0, 100);
        await pool.query("UPDATE projects SET notifications = $1::jsonb WHERE id = $2", [
          JSON.stringify(merged),
          projectId,
        ]);
      }

      details.push({
        projectId,
        projectTitle: projTitle,
        healthStatus: analysis.healthStatus,
        analysisMode: analysis.mode,
        warningsCount: analysis.warnings.length,
        plannedMessages: analysis.pushMessages.length,
        emailsSent: projSent,
        emailsSkipped: projSkipped,
        emailsFailed: projFailed,
        missingEmailPics: projMissingPics,
        managerDigestSent,
        waSent: projWaSent,
        waSkipped: projWaSkipped,
        waFailed: projWaFailed,
        missingPhonePics: projMissingPhonePics,
        waGroupDigestSent,
      });
    }

    return {
      ok: true,
      ranAt,
      dateIso,
      dryRun,
      triggerMode: options.triggerMode,
      projectsScanned: projRes.rows.length,
      emailsSent: totalSent,
      emailsPlanned: totalPlanned,
      emailsSkipped: totalSkipped,
      emailsFailed: totalFailed,
      missingEmailPics: Array.from(allMissingPics),
      emailConfigured: emailCfg.configured,
      waSent: totalWaSent,
      waSkipped: totalWaSkipped,
      waFailed: totalWaFailed,
      missingPhonePics: Array.from(allMissingPhonePics),
      waConfigured: waCfg.configured,
      details,
    };
  } catch (err) {
    return {
      ok: false,
      ranAt,
      dateIso,
      dryRun,
      triggerMode: options.triggerMode,
      projectsScanned: 0,
      emailsSent: 0,
      emailsPlanned: 0,
      emailsSkipped: 0,
      emailsFailed: 0,
      missingEmailPics: [],
      emailConfigured: emailCfg.configured,
      waSent: 0,
      waSkipped: 0,
      waFailed: 0,
      missingPhonePics: [],
      waConfigured: waCfg.configured,
      error: err instanceof Error ? err.message : "Gagal menjalankan autopilot.",
      details: [],
    };
  }
}
