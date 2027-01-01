import { getNeonPool } from "./neonRoutes.js";

export interface IntelligenceTaskInput {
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
  lastUpdateNote?: string;
  lastUpdatedAt?: string;
  blockerNote?: string;
}

export interface IntelligenceMemberInput {
  id?: string;
  name?: string;
  role?: string;
  department?: string;
  capacityPct?: number;
}

export interface IntelligenceConfigInput {
  goLiveDate?: string;
  dueSoonDays?: number;
  behindTolerancePct?: number;
}

export interface GoLiveForecast {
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

export interface MemberWorkloadItem {
  name: string;
  department: string;
  role: string;
  capacityPct: number;
  activeTaskCount: number;
  criticalTaskCount: number;
  utilizationPct: number;
  status: "Overload" | "Optimal" | "Tersedia";
}

export interface ReallocationSuggestion {
  taskId: string;
  taskTitle: string;
  department: string;
  fromPic: string;
  toPic: string;
  fromLoadPct: number;
  toLoadPct: number;
  reason: string;
}

export interface StaleTaskAlert {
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

export interface ProjectIntelligenceReport {
  goLiveForecast: GoLiveForecast;
  workloadSummary: MemberWorkloadItem[];
  overloadedMembers: MemberWorkloadItem[];
  reallocationSuggestions: ReallocationSuggestion[];
  staleTasks: StaleTaskAlert[];
  escalations: StaleTaskAlert[];
  promptContextBlock: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
let _snapshotTableEnsured = false;

function diffDaysIso(fromIso: string, toIso: string): number {
  if (!ISO_DATE_RE.test(fromIso) || !ISO_DATE_RE.test(toIso)) return 0;
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function addDaysIso(baseIso: string, days: number): string {
  if (!ISO_DATE_RE.test(baseIso)) return baseIso;
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate()
  ).padStart(2, "0")}`;
}

function extractIsoFromTimestamp(raw?: string): string | null {
  if (!raw) return null;
  const match = String(raw).match(/(\d{4}-\d{2}-\d{2})/);
  return match && ISO_DATE_RE.test(match[1]) ? match[1] : null;
}

export function computeEscalationLevel(input: {
  isOverdue: boolean;
  isDueSoon: boolean;
  stagnantDays: number;
  reminderCount: number;
  baselineSlipDays: number;
  hasBlocker: boolean;
}): 1 | 2 | 3 {
  if (
    (input.isOverdue && input.reminderCount >= 1) ||
    input.reminderCount >= 2 ||
    (input.stagnantDays >= 7 && (input.hasBlocker || input.isOverdue || input.isDueSoon)) ||
    input.baselineSlipDays >= 7
  ) {
    return 3;
  }
  if (
    input.reminderCount >= 1 ||
    input.stagnantDays >= 5 ||
    input.baselineSlipDays >= 4 ||
    input.isOverdue
  ) {
    return 2;
  }
  return 1;
}

export function computeGoLiveForecast(
  tasks: IntelligenceTaskInput[],
  todayIso: string,
  config?: IntelligenceConfigInput
): GoLiveForecast {
  const validDeadlines = tasks
    .map((t) => t.deadline)
    .filter((d) => ISO_DATE_RE.test(d))
    .sort();
  const targetGoLiveDate =
    config?.goLiveDate && ISO_DATE_RE.test(config.goLiveDate)
      ? config.goLiveDate
      : validDeadlines[validDeadlines.length - 1] || todayIso;

  if (tasks.length === 0) {
    return {
      targetGoLiveDate,
      projectedGoLiveDate: targetGoLiveDate,
      estimatedDelayDays: 0,
      riskLevel: "Tepat Waktu",
      actualPct: 0,
      expectedPct: 0,
      velocityRatio: 1,
      overdueCount: 0,
      slippedBaselineCount: 0,
      summary: "Belum ada rencana kerja untuk menghitung proyeksi Go-Live.",
    };
  }

  let totalActual = 0;
  let totalExpected = 0;
  let overdueCount = 0;
  let slippedBaselineCount = 0;
  let maxOverdueSlipDays = 0;
  let maxDeadlinePastGoLive = 0;

  for (const t of tasks) {
    const progress = Math.min(100, Math.max(0, Number(t.progress) || 0));
    totalActual += progress;

    const isCompleted = t.status === "Completed" || progress >= 100;
    const hasStart = ISO_DATE_RE.test(t.startDate);
    const hasDeadline = ISO_DATE_RE.test(t.deadline);

    if (hasStart && hasDeadline) {
      const elapsed = diffDaysIso(t.startDate, todayIso);
      const duration = Math.max(1, diffDaysIso(t.startDate, t.deadline));
      const expected =
        elapsed <= 0 ? 0 : elapsed >= duration ? 100 : Math.round((elapsed / duration) * 100);
      totalExpected += expected;
    } else if (isCompleted) {
      totalExpected += 100;
    }

    if (
      t.baselineDeadline &&
      ISO_DATE_RE.test(t.baselineDeadline) &&
      hasDeadline &&
      diffDaysIso(t.baselineDeadline, t.deadline) > 0
    ) {
      slippedBaselineCount += 1;
    }

    if (!isCompleted && hasDeadline) {
      const overdueDays = diffDaysIso(t.deadline, todayIso);
      if (overdueDays > 0) {
        overdueCount += 1;
        const duration = hasStart ? Math.max(1, diffDaysIso(t.startDate, t.deadline)) : 7;
        const estRemainingDays = Math.ceil(((100 - progress) / 100) * Math.min(duration, 21));
        const taskProjectedSlip = overdueDays + estRemainingDays;
        if (taskProjectedSlip > maxOverdueSlipDays) {
          maxOverdueSlipDays = taskProjectedSlip;
        }
      }
      const pastGoLive = diffDaysIso(targetGoLiveDate, t.deadline);
      if (pastGoLive > maxDeadlinePastGoLive) {
        maxDeadlinePastGoLive = pastGoLive;
      }
    }
  }

  const actualPct = Math.round(totalActual / tasks.length);
  const expectedPct = Math.round(totalExpected / tasks.length);
  const velocityRatio =
    expectedPct > 0 ? Number((actualPct / expectedPct).toFixed(2)) : 1;

  const daysRemainingToGoLive = Math.max(0, diffDaysIso(todayIso, targetGoLiveDate));
  const lagPct = expectedPct - actualPct;
  const scheduleLagDays =
    lagPct >= 10
      ? Math.round((lagPct / 100) * Math.max(daysRemainingToGoLive, 14))
      : 0;

  const estimatedDelayDays = Math.max(maxOverdueSlipDays, maxDeadlinePastGoLive, scheduleLagDays);
  const projectedGoLiveDate = addDaysIso(targetGoLiveDate, estimatedDelayDays);
  const riskLevel: GoLiveForecast["riskLevel"] =
    estimatedDelayDays >= 7 || overdueCount >= 2
      ? "Kritis Mundur"
      : estimatedDelayDays >= 1 || overdueCount >= 1
      ? "Berisiko Mundur"
      : "Tepat Waktu";

  let summary = `Proyek berada di jalur aman menuju target Go-Live ${targetGoLiveDate} (progres ${actualPct}% vs target ${expectedPct}%).`;
  if (riskLevel === "Kritis Mundur") {
    summary = `BERISIKO KRITIS mundur ~${estimatedDelayDays} hari (proyeksi ${projectedGoLiveDate} dari target ${targetGoLiveDate}). Terdapat ${overdueCount} tugas overdue dan progres ${actualPct}% vs ekspektasi ${expectedPct}%.`;
  } else if (riskLevel === "Berisiko Mundur") {
    summary = `Berpotensi mundur ~${estimatedDelayDays} hari (proyeksi ${projectedGoLiveDate}) dengan ${overdueCount} tugas overdue dan ${slippedBaselineCount} tugas geser baseline. Perlu percepatan segera.`;
  }

  return {
    targetGoLiveDate,
    projectedGoLiveDate,
    estimatedDelayDays,
    riskLevel,
    actualPct,
    expectedPct,
    velocityRatio,
    overdueCount,
    slippedBaselineCount,
    summary,
  };
}

export function analyzeWorkloadAndReallocation(
  tasks: IntelligenceTaskInput[],
  teamMembers: IntelligenceMemberInput[] = []
): {
  workloadSummary: MemberWorkloadItem[];
  overloadedMembers: MemberWorkloadItem[];
  reallocationSuggestions: ReallocationSuggestion[];
} {
  const memberMap = new Map<
    string,
    {
      name: string;
      department: string;
      role: string;
      capacityPct: number;
      activeTasks: IntelligenceTaskInput[];
      criticalCount: number;
    }
  >();

  for (const m of teamMembers) {
    const cleanName = (m.name || "").trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    memberMap.set(key, {
      name: cleanName,
      department: (m.department || "Umum").trim(),
      role: (m.role || "PIC Proyek").trim(),
      capacityPct: Math.min(100, Math.max(10, Number(m.capacityPct) || 100)),
      activeTasks: [],
      criticalCount: 0,
    });
  }

  for (const t of tasks) {
    const isCompleted = t.status === "Completed" || Number(t.progress) >= 100;
    if (isCompleted) continue;
    const picName = (t.pic || "").trim();
    if (!picName || picName === "-") continue;
    const key = picName.toLowerCase();
    let entry = memberMap.get(key);
    if (!entry) {
      entry = {
        name: picName,
        department: (t.department || "Umum").trim(),
        role: "PIC",
        capacityPct: 100,
        activeTasks: [],
        criticalCount: 0,
      };
      memberMap.set(key, entry);
    }
    entry.activeTasks.push(t);
    if (
      t.priority === "Kritis" ||
      t.priority === "Tinggi" ||
      t.status === "Overdue" ||
      t.status === "At Risk"
    ) {
      entry.criticalCount += 1;
    }
  }

  const workloadSummary: MemberWorkloadItem[] = Array.from(memberMap.values())
    .map((m) => {
      const comfortableLoad = Math.max(1, Math.round(4 * (m.capacityPct / 100)));
      const utilizationPct = Math.round((m.activeTasks.length / comfortableLoad) * 100);
      const isOverload =
        utilizationPct >= 100 ||
        m.activeTasks.length >= 4 ||
        (m.activeTasks.length >= 3 && m.criticalCount >= 2);
      const status: MemberWorkloadItem["status"] = isOverload
        ? "Overload"
        : utilizationPct <= 50
        ? "Tersedia"
        : "Optimal";
      return {
        name: m.name,
        department: m.department,
        role: m.role,
        capacityPct: m.capacityPct,
        activeTaskCount: m.activeTasks.length,
        criticalTaskCount: m.criticalCount,
        utilizationPct,
        status,
      };
    })
    .sort((a, b) => b.utilizationPct - a.utilizationPct);

  const overloadedMembers = workloadSummary.filter((m) => m.status === "Overload");
  const reallocationSuggestions: ReallocationSuggestion[] = [];

  // Track simulated loads so we don't dump everything onto one person
  const simLoad = new Map<string, number>();
  for (const w of workloadSummary) {
    simLoad.set(w.name.toLowerCase(), w.utilizationPct);
  }

  for (const over of overloadedMembers) {
    const overKey = over.name.toLowerCase();
    const overData = memberMap.get(overKey);
    if (!overData) continue;

    // Pick candidates in the SAME department with lower load
    const candidates = workloadSummary
      .filter(
        (c) =>
          c.name.toLowerCase() !== overKey &&
          c.department.toLowerCase() === over.department.toLowerCase() &&
          (simLoad.get(c.name.toLowerCase()) ?? 0) < 75
      )
      .sort(
        (a, b) =>
          (simLoad.get(a.name.toLowerCase()) ?? 0) -
          (simLoad.get(b.name.toLowerCase()) ?? 0)
      );

    if (candidates.length === 0) continue;

    // Prefer tasks that are easiest to hand over (Not Started or low progress <= 40%)
    const movableTasks = [...overData.activeTasks]
      .filter((t) => Number(t.progress) <= 40)
      .sort((a, b) => Number(a.progress) - Number(b.progress));

    for (const task of movableTasks.slice(0, 2)) {
      if (reallocationSuggestions.length >= 5) break;
      const target = candidates.sort(
        (a, b) =>
          (simLoad.get(a.name.toLowerCase()) ?? 0) -
          (simLoad.get(b.name.toLowerCase()) ?? 0)
      )[0];
      if (!target) break;
      const currentTargetLoad = simLoad.get(target.name.toLowerCase()) ?? 0;
      if (currentTargetLoad >= 75) break;

      const currentOverLoad = simLoad.get(overKey) ?? over.utilizationPct;
      reallocationSuggestions.push({
        taskId: task.id,
        taskTitle: task.title,
        department: over.department,
        fromPic: over.name,
        toPic: target.name,
        fromLoadPct: currentOverLoad,
        toLoadPct: currentTargetLoad,
        reason: `${over.name} menangani ${over.activeTaskCount} tugas aktif (${over.criticalTaskCount} kritis). Tugas ini baru ${task.progress}% sehingga aman dialihkan ke ${target.name} di divisi ${over.department}.`,
      });
      simLoad.set(target.name.toLowerCase(), currentTargetLoad + 25);
      simLoad.set(overKey, Math.max(0, currentOverLoad - 25));
    }
  }

  return { workloadSummary, overloadedMembers, reallocationSuggestions };
}

export async function ensureAgentSnapshotsTable(): Promise<void> {
  if (_snapshotTableEnsured) return;
  const pool = getNeonPool();
  if (!pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS agent_task_snapshots (
        pk TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        pic TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'Not Started',
        deadline TEXT NOT NULL DEFAULT '',
        stagnant_days INTEGER NOT NULL DEFAULT 0,
        reminder_count INTEGER NOT NULL DEFAULT 0,
        last_progress_change_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_reminded_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS agent_snapshots_project_idx
        ON agent_task_snapshots (project_id);
    `);
    _snapshotTableEnsured = true;
  } catch (err) {
    console.error("[AgentMemory] Failed to ensure table:", err instanceof Error ? err.message : err);
  }
}

export async function recordAgentReminderSent(
  projectId: string,
  taskIds: string[]
): Promise<void> {
  if (!projectId || !Array.isArray(taskIds) || taskIds.length === 0) return;
  const pool = getNeonPool();
  if (!pool) return;
  try {
    await ensureAgentSnapshotsTable();
    for (const rawId of taskIds.slice(0, 30)) {
      const taskId = String(rawId || "").trim();
      if (!taskId) continue;
      const pk = `${projectId}:${taskId}`;
      await pool.query(
        `UPDATE agent_task_snapshots
         SET reminder_count = reminder_count + 1,
             last_reminded_at = now(),
             updated_at = now()
         WHERE pk = $1`,
        [pk]
      );
    }
  } catch (err) {
    console.error("[AgentMemory] Failed to increment reminder:", err instanceof Error ? err.message : err);
  }
}

interface SnapshotRow {
  task_id: string;
  progress: number;
  stagnant_days: number;
  reminder_count: number;
  last_progress_change_at: Date | string;
}

export async function syncAndEvaluateTaskMemory(
  projectId: string,
  tasks: IntelligenceTaskInput[],
  todayIso: string,
  config?: IntelligenceConfigInput
): Promise<{ staleTasks: StaleTaskAlert[]; escalations: StaleTaskAlert[] }> {
  const dueSoonDays = Math.min(60, Math.max(1, Number(config?.dueSoonDays) || 3));
  const pool = getNeonPool();
  const prevByTaskId = new Map<string, SnapshotRow>();
  const recentLogReminders = new Map<string, number>();

  if (pool && projectId) {
    try {
      await ensureAgentSnapshotsTable();
      const [snapRes, emailLogRes, waLogRes] = await Promise.all([
        pool.query(
          "SELECT task_id, progress, stagnant_days, reminder_count, last_progress_change_at FROM agent_task_snapshots WHERE project_id = $1",
          [projectId]
        ),
        pool
          .query(
            "SELECT task_ids FROM email_dispatch_logs WHERE project_id = $1 AND status = 'sent' AND created_at >= now() - interval '7 days'",
            [projectId]
          )
          .catch(() => ({ rows: [] })),
        pool
          .query(
            "SELECT task_ids FROM whatsapp_dispatch_logs WHERE project_id = $1 AND status = 'sent' AND created_at >= now() - interval '7 days'",
            [projectId]
          )
          .catch(() => ({ rows: [] })),
      ]);
      for (const r of snapRes.rows as SnapshotRow[]) {
        prevByTaskId.set(String(r.task_id), r);
      }
      for (const log of [...emailLogRes.rows, ...waLogRes.rows] as Array<{ task_ids?: unknown }>) {
        if (!Array.isArray(log.task_ids)) continue;
        for (const tid of log.task_ids) {
          const idStr = String(tid);
          recentLogReminders.set(idStr, (recentLogReminders.get(idStr) || 0) + 1);
        }
      }
    } catch (err) {
      console.error("[AgentMemory] Read failed:", err instanceof Error ? err.message : err);
    }
  }

  const staleTasks: StaleTaskAlert[] = [];
  const escalations: StaleTaskAlert[] = [];

  for (const t of tasks) {
    const progress = Math.min(100, Math.max(0, Number(t.progress) || 0));
    const isCompleted = t.status === "Completed" || progress >= 100;
    const prev = prevByTaskId.get(t.id);
    const logReminderCount = recentLogReminders.get(t.id) || 0;
    const reminderCount = Math.max(prev ? Number(prev.reminder_count) || 0 : 0, logReminderCount);

    let lastChangeIso = todayIso;
    let stagnantDays = 0;

    if (prev && Number(prev.progress) === progress) {
      const prevChangeIso =
        extractIsoFromTimestamp(
          prev.last_progress_change_at instanceof Date
            ? prev.last_progress_change_at.toISOString()
            : String(prev.last_progress_change_at)
        ) || todayIso;
      lastChangeIso = prevChangeIso;
      stagnantDays = Math.max(0, diffDaysIso(prevChangeIso, todayIso));
    } else if (!prev) {
      const updatedIso = extractIsoFromTimestamp(t.lastUpdatedAt);
      if (updatedIso && ISO_DATE_RE.test(t.startDate) && diffDaysIso(t.startDate, todayIso) > 0) {
        lastChangeIso = updatedIso;
        stagnantDays = Math.max(0, diffDaysIso(updatedIso, todayIso));
      } else if (ISO_DATE_RE.test(t.startDate) && progress === 0 && diffDaysIso(t.startDate, todayIso) > 0) {
        lastChangeIso = t.startDate;
        stagnantDays = Math.max(0, diffDaysIso(t.startDate, todayIso));
      }
    }

    // Persist snapshot asynchronously/best-effort
    if (pool && projectId && t.id) {
      const pk = `${projectId}:${t.id}`;
      try {
        await pool.query(
          `INSERT INTO agent_task_snapshots (
            pk, project_id, task_id, pic, progress, status, deadline,
            stagnant_days, reminder_count, last_progress_change_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::timestamptz,now())
          ON CONFLICT (pk) DO UPDATE SET
            pic = EXCLUDED.pic,
            progress = EXCLUDED.progress,
            status = EXCLUDED.status,
            deadline = EXCLUDED.deadline,
            stagnant_days = EXCLUDED.stagnant_days,
            reminder_count = GREATEST(agent_task_snapshots.reminder_count, EXCLUDED.reminder_count),
            last_progress_change_at = CASE
              WHEN agent_task_snapshots.progress <> EXCLUDED.progress THEN now()
              ELSE agent_task_snapshots.last_progress_change_at
            END,
            updated_at = now()`,
          [
            pk,
            projectId,
            t.id,
            t.pic || "-",
            progress,
            t.status || "Not Started",
            t.deadline || "",
            stagnantDays,
            reminderCount,
            `${lastChangeIso}T00:00:00Z`,
          ]
        );
      } catch {
        // Non-fatal
      }
    }

    if (isCompleted) continue;

    const hasDeadline = ISO_DATE_RE.test(t.deadline);
    const remainingDays = hasDeadline ? diffDaysIso(todayIso, t.deadline) : 99;
    const isOverdue = hasDeadline && remainingDays < 0;
    const isDueSoon = hasDeadline && remainingDays >= 0 && remainingDays <= dueSoonDays;
    const baselineSlipDays =
      t.baselineDeadline && ISO_DATE_RE.test(t.baselineDeadline) && hasDeadline
        ? Math.max(0, diffDaysIso(t.baselineDeadline, t.deadline))
        : 0;
    const hasBlocker = Boolean(t.blockerNote && t.blockerNote.trim());

    const level = computeEscalationLevel({
      isOverdue,
      isDueSoon,
      stagnantDays,
      reminderCount,
      baselineSlipDays,
      hasBlocker,
    });

    const reasons: string[] = [];
    if (stagnantDays >= 5) reasons.push(`tidak ada perubahan progres selama ${stagnantDays} hari`);
    if (reminderCount > 0) reasons.push(`sudah diingatkan ${reminderCount}x sebelumnya`);
    if (isOverdue) reasons.push(`melewati tenggat ${Math.abs(remainingDays)} hari`);
    else if (isDueSoon) reasons.push(`mendekati tenggat (H-${remainingDays})`);
    if (baselineSlipDays >= 4) reasons.push(`geser baseline +${baselineSlipDays} hari`);
    if (hasBlocker) reasons.push(`ada kendala aktif`);

    const alert: StaleTaskAlert = {
      taskId: t.id,
      title: t.title,
      pic: t.pic || "-",
      department: t.department || "Umum",
      progress,
      deadline: t.deadline || "-",
      stagnantDays,
      reminderCount,
      escalationLevel: level,
      reason: reasons.join(", ") || "perlu pemantauan rutin",
    };

    if (stagnantDays >= 5) staleTasks.push(alert);
    if (level >= 2) escalations.push(alert);
  }

  staleTasks.sort((a, b) => b.stagnantDays - a.stagnantDays);
  escalations.sort((a, b) => b.escalationLevel - a.escalationLevel || b.stagnantDays - a.stagnantDays);

  return { staleTasks: staleTasks.slice(0, 12), escalations: escalations.slice(0, 12) };
}

export async function buildProjectIntelligence(
  projectId: string,
  tasks: IntelligenceTaskInput[],
  teamMembers: IntelligenceMemberInput[],
  todayIso: string,
  config?: IntelligenceConfigInput
): Promise<ProjectIntelligenceReport> {
  const goLiveForecast = computeGoLiveForecast(tasks, todayIso, config);
  const { workloadSummary, overloadedMembers, reallocationSuggestions } =
    analyzeWorkloadAndReallocation(tasks, teamMembers);
  const { staleTasks, escalations } = await syncAndEvaluateTaskMemory(
    projectId,
    tasks,
    todayIso,
    config
  );

  const lines: string[] = [
    "ANALISIS PREDIKSI & MEMORI CERDAS SISTEM:",
    `- Prediksi Go-Live: ${goLiveForecast.riskLevel} | ${goLiveForecast.summary}`,
    `- Velocity Ratio: ${goLiveForecast.velocityRatio} (Aktual ${goLiveForecast.actualPct}% vs Ekspektasi ${goLiveForecast.expectedPct}%)`,
  ];

  if (escalations.length > 0) {
    lines.push(`- Eskalasi Bertingkat (${escalations.length} tugas):`);
    for (const e of escalations.slice(0, 6)) {
      lines.push(`  * [L${e.escalationLevel}] ${e.taskId} "${e.title}" (PIC: ${e.pic}) — ${e.reason}`);
    }
  }
  if (staleTasks.length > 0) {
    lines.push(`- Tugas Stagnan/Senyap >=5 hari (${staleTasks.length} tugas):`);
    for (const s of staleTasks.slice(0, 5)) {
      lines.push(`  * ${s.taskId} "${s.title}" (${s.pic}) stagnan ${s.stagnantDays} hari di ${s.progress}%`);
    }
  }
  if (overloadedMembers.length > 0) {
    lines.push(
      `- PIC Overload (${overloadedMembers.length}): ${overloadedMembers
        .map((m) => `${m.name} (${m.activeTaskCount} tugas aktif, ${m.utilizationPct}%)`)
        .join("; ")}`
    );
  }
  if (reallocationSuggestions.length > 0) {
    lines.push("- Rekomendasi Realokasi Beban Kerja:");
    for (const r of reallocationSuggestions) {
      lines.push(`  * [${r.taskId}] ${r.taskTitle}: pindahkan dari ${r.fromPic} (${r.fromLoadPct}%) ke ${r.toPic} (${r.toLoadPct}%)`);
    }
  }

  return {
    goLiveForecast,
    workloadSummary,
    overloadedMembers,
    reallocationSuggestions,
    staleTasks,
    escalations,
    promptContextBlock: lines.join("\n"),
  };
}
