import {
  ActionTask,
  DEFAULT_DEPARTMENTS,
  DEFAULT_PROJECT_CONFIG,
  Department,
  PMBOK_PHASES,
  PmbokPhase,
  ProjectConfig,
  RoleScope,
  TaskStatus,
  WorkdaysMode,
  getDepartmentShortLabel,
} from "../types/actionPlan";

const STORAGE_KEY = "launchtrack_q1_tasks_v2";
const DEPTS_STORAGE_KEY = "launchtrack_q1_departments_v2";
const SIM_DATE_KEY = "launchtrack_q1_sim_date_v2";
const CONFIG_STORAGE_KEY = "launchtrack_q1_project_config_v1";

function normalizeTask(raw: Partial<ActionTask>): ActionTask {
  const validPhase = PMBOK_PHASES.includes(raw.phase as PmbokPhase)
    ? (raw.phase as PmbokPhase)
    : "Eksekusi";
  return {
    id: raw.id || `TSK-${Date.now()}`,
    title: raw.title || "Rencana Kerja",
    description: raw.description || "",
    department: raw.department || "Operation",
    phase: validPhase,
    pic: raw.pic || "-",
    startDate: raw.startDate || "2027-01-01",
    deadline: raw.deadline || "2027-03-31",
    progress: typeof raw.progress === "number" ? raw.progress : 0,
    status: raw.status || "Not Started",
    priority: raw.priority || "Sedang",
    lastUpdateNote: raw.lastUpdateNote || "",
    blockerNote: raw.blockerNote,
    lastUpdatedBy: raw.lastUpdatedBy || raw.pic || "-",
    lastUpdatedAt: raw.lastUpdatedAt || "",
    logs: Array.isArray(raw.logs) ? raw.logs : [],
  };
}

export const TaskRepository = {
  loadTasks(fallback: ActionTask[]): ActionTask[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(normalizeTask) : fallback;
    } catch {
      return fallback;
    }
  },
  saveTasks(tasks: ActionTask[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore quota errors cleanly
    }
  },
  loadDepartments(fallback: string[] = DEFAULT_DEPARTMENTS): string[] {
    try {
      const raw = localStorage.getItem(DEPTS_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
    } catch {
      return fallback;
    }
  },
  saveDepartments(departments: string[]): void {
    try {
      localStorage.setItem(DEPTS_STORAGE_KEY, JSON.stringify(departments));
    } catch {
      // Ignore
    }
  },
  loadSimulatedDate(fallback: string): string {
    try {
      return localStorage.getItem(SIM_DATE_KEY) || fallback;
    } catch {
      return fallback;
    }
  },
  saveSimulatedDate(dateStr: string): void {
    try {
      localStorage.setItem(SIM_DATE_KEY, dateStr);
    } catch {
      // Ignore
    }
  },
  loadProjectConfig(fallback: ProjectConfig = DEFAULT_PROJECT_CONFIG): ProjectConfig {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fallback;
      return { ...fallback, ...parsed };
    } catch {
      return fallback;
    }
  },
  saveProjectConfig(config: ProjectConfig): void {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore
    }
  },
  resetAll(seed: ActionTask[], defaultDepts: string[] = DEFAULT_DEPARTMENTS): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      localStorage.setItem(DEPTS_STORAGE_KEY, JSON.stringify(defaultDepts));
    } catch {
      // Ignore
    }
  },
  clearAllTasks(resetDeptsToDefault = false, defaultDepts: string[] = DEFAULT_DEPARTMENTS): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      if (resetDeptsToDefault) {
        localStorage.setItem(DEPTS_STORAGE_KEY, JSON.stringify(defaultDepts));
      }
    } catch {
      // Ignore
    }
  },
};

export function parseDateUTC(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function formatUTCDateString(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addMonthsToDate(dateStr: string, monthsToAdd: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const targetMonthIndex = m - 1 + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function addDaysToDate(dateStr: string, daysToAdd: number): string {
  const ms = parseDateUTC(dateStr) + daysToAdd * 1000 * 60 * 60 * 24;
  return formatUTCDateString(ms);
}

export function diffDays(fromDate: string, toDate: string): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((parseDateUTC(toDate) - parseDateUTC(fromDate)) / msPerDay);
}

export function countWorkdays(
  fromDate: string,
  toDate: string,
  mode: WorkdaysMode
): number {
  if (fromDate > toDate) return 0;
  if (mode === "all-days") return diffDays(fromDate, toDate) + 1;
  const startMs = parseDateUTC(fromDate);
  const endMs = parseDateUTC(toDate);
  const step = 1000 * 60 * 60 * 24;
  let count = 0;
  for (let ms = startMs; ms <= endMs; ms += step) {
    const day = new Date(ms).getUTCDay();
    if (mode === "mon-fri") {
      if (day >= 1 && day <= 5) count++;
    } else if (mode === "mon-sat") {
      if (day >= 1 && day <= 6) count++;
    }
  }
  return count;
}

export function clampDateToRange(dateStr: string, minDate: string, maxDate: string): string {
  if (dateStr < minDate) return minDate;
  if (dateStr > maxDate) return maxDate;
  return dateStr;
}

export function formatDateIndo(dateStr: string, withYear = false): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Ags",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return withYear
    ? `${d} ${months[m - 1]} ${y}`
    : `${d} ${months[m - 1]}`;
}

export function getYearMonth(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function formatYearMonthIndo(ym: string, short = false): string {
  const monthsLong = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  const monthsShort = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Ags",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return short
    ? `${monthsShort[m - 1]} ${String(y).slice(-2)}`
    : `${monthsLong[m - 1]} ${y}`;
}

export interface ProjectMonthSpan {
  ym: string;
  label: string;
  shortLabel: string;
  rangeLabel: string;
  days: number;
  widthPct: number;
}

export function buildProjectMonthSpans(
  startDate: string,
  endDate: string
): ProjectMonthSpan[] {
  const totalDays = Math.max(1, diffDays(startDate, endDate) + 1);
  const [sy, sm] = startDate.split("-").map(Number);
  const [ey, em] = endDate.split("-").map(Number);
  if (!sy || !sm || !ey || !em || startDate > endDate) {
    return [];
  }

  const spans: ProjectMonthSpan[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;

  while ((y < ey || (y === ey && m <= em)) && guard < 120) {
    guard++;
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    const firstOfMonth = `${ym}-01`;
    const lastDayNum = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lastOfMonth = `${ym}-${String(lastDayNum).padStart(2, "0")}`;

    const segStart = startDate > firstOfMonth ? startDate : firstOfMonth;
    const segEnd = endDate < lastOfMonth ? endDate : lastOfMonth;
    const days = Math.max(1, diffDays(segStart, segEnd) + 1);

    spans.push({
      ym,
      label: formatYearMonthIndo(ym, false),
      shortLabel: formatYearMonthIndo(ym, true),
      rangeLabel: `${formatDateIndo(segStart)} – ${formatDateIndo(segEnd)}`,
      days,
      widthPct: (days / totalDays) * 100,
    });

    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }

  return spans;
}

export interface GanttHeaderSegment {
  key: string;
  label: string;
  rangeLabel?: string;
  widthPct: number;
}

// Automatically switches between Months (<= 14 months) and Quarters (> 14 months) so 1-year, 2-year, or 5-year projects stay clean
export function buildGanttHeaderSegments(
  startDate: string,
  endDate: string
): GanttHeaderSegment[] {
  const monthSpans = buildProjectMonthSpans(startDate, endDate);
  if (monthSpans.length <= 14) {
    return monthSpans.map((m) => ({
      key: m.ym,
      label: monthSpans.length <= 5 ? m.label : m.shortLabel,
      rangeLabel: monthSpans.length <= 4 ? m.rangeLabel : undefined,
      widthPct: m.widthPct,
    }));
  }

  // Group into Quarters for multi-year timelines
  const totalDays = Math.max(1, diffDays(startDate, endDate) + 1);
  const buckets = new Map<string, { label: string; days: number }>();

  for (const span of monthSpans) {
    const [yStr, mStr] = span.ym.split("-");
    const q = Math.ceil(Number(mStr) / 3);
    const key = `${yStr}-Q${q}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.days += span.days;
    } else {
      buckets.set(key, {
        label: `Q${q} '${yStr.slice(-2)}`,
        days: span.days,
      });
    }
  }

  return Array.from(buckets.entries()).map(([key, val]) => ({
    key,
    label: val.label,
    widthPct: (val.days / totalDays) * 100,
  }));
}

export function getExpectedProgress(task: ActionTask, simulatedDate: string): number {
  if (simulatedDate < task.startDate) return 0;
  if (simulatedDate >= task.deadline) return 100;
  const totalDuration = Math.max(1, diffDays(task.startDate, task.deadline));
  const elapsed = Math.max(0, diffDays(task.startDate, simulatedDate));
  return Math.min(100, Math.round((elapsed / totalDuration) * 100));
}

export interface TaskDiagnostics {
  missedStart: ActionTask[];
  behindSchedule: ActionTask[];
  dueSoonOrOverdue: ActionTask[];
  shouldBeDone: ActionTask[];
}

export function computeDiagnostics(
  tasks: ActionTask[],
  simulatedDate: string,
  config: ProjectConfig = DEFAULT_PROJECT_CONFIG
): TaskDiagnostics {
  const missedStart: ActionTask[] = [];
  const behindSchedule: ActionTask[] = [];
  const dueSoonOrOverdue: ActionTask[] = [];
  const shouldBeDone: ActionTask[] = [];

  for (const task of tasks) {
    if (task.progress >= 100 || task.status === "Completed") continue;

    const daysUntilDeadline = diffDays(simulatedDate, task.deadline);
    const expected = getExpectedProgress(task, simulatedDate);

    if (simulatedDate >= task.startDate && task.progress === 0) {
      missedStart.push(task);
    }

    if (simulatedDate > task.deadline && task.progress < 100) {
      shouldBeDone.push(task);
    }

    if (daysUntilDeadline <= config.dueSoonDays || task.status === "Overdue") {
      dueSoonOrOverdue.push(task);
    }

    if (
      task.progress > 0 &&
      task.progress < 100 &&
      (expected - task.progress >= config.behindTolerancePct || task.status === "At Risk")
    ) {
      behindSchedule.push(task);
    }
  }

  return { missedStart, behindSchedule, dueSoonOrOverdue, shouldBeDone };
}

export function getEffectiveTaskFlag(
  task: ActionTask,
  simulatedDate: string,
  config: ProjectConfig = DEFAULT_PROJECT_CONFIG
): {
  label: string;
  tone: "emerald" | "blue" | "amber" | "red" | "slate";
} | null {
  if (task.progress >= 100 || task.status === "Completed") return null;

  if (simulatedDate > task.deadline || task.status === "Overdue") {
    const lateDays = Math.max(1, diffDays(task.deadline, simulatedDate));
    return {
      label: simulatedDate > task.deadline ? `Lewat ${lateDays}h` : "Terkendala",
      tone: "red",
    };
  }

  if (simulatedDate >= task.startDate && task.progress === 0) {
    const missedDays = diffDays(task.startDate, simulatedDate);
    return {
      label: missedDays > 0 ? `Telat Mulai ${missedDays}h` : "Mulai Hari Ini",
      tone: "red",
    };
  }

  const daysLeft = diffDays(simulatedDate, task.deadline);
  if (daysLeft >= 0 && daysLeft <= config.dueSoonDays) {
    return {
      label: daysLeft === 0 ? "Tenggat Hari Ini" : `H-${daysLeft}`,
      tone: "amber",
    };
  }

  const expected = getExpectedProgress(task, simulatedDate);
  if (expected - task.progress >= config.behindTolerancePct || task.status === "At Risk") {
    return {
      label: `Tertinggal (Target ${expected}%)`,
      tone: "amber",
    };
  }

  return null;
}

export interface DashboardMetrics {
  readinessPct: number;
  expectedPacePct: number;
  totalTasks: number;
  completedCount: number;
  inProgressCount: number;
  atRiskCount: number;
  overdueCount: number;
  notStartedCount: number;
  departmentStats: Array<{
    department: Department;
    shortName: string;
    readinessPct: number;
    expectedPct: number;
    total: number;
    completed: number;
    atRiskOrOverdue: number;
  }>;
  phaseStats: Array<{
    phase: PmbokPhase;
    readinessPct: number;
    expectedPct: number;
    total: number;
    completed: number;
    atRiskOrOverdue: number;
  }>;
  statusDistribution: Array<{
    name: string;
    status: TaskStatus;
    value: number;
    color: string;
  }>;
  readinessTrend: Array<{
    label: string;
    target: number;
    actual: number | null;
  }>;
  criticalThisWeek: ActionTask[];
}

function buildDynamicCheckpoints(startDate: string, endDate: string) {
  const totalDays = Math.max(1, diffDays(startDate, endDate));
  const startMs = parseDateUTC(startDate);
  const steps = totalDays > 240 ? 8 : 6;
  const crossesYear = startDate.slice(0, 4) !== endDate.slice(0, 4);
  const msPerDay = 1000 * 60 * 60 * 24;
  const checkpoints: Array<{ date: string; label: string }> = [];

  for (let i = 0; i <= steps; i++) {
    const offsetDays = Math.round((totalDays * i) / steps);
    const date = formatUTCDateString(startMs + offsetDays * msPerDay);
    if (checkpoints.length === 0 || checkpoints[checkpoints.length - 1].date !== date) {
      const label = crossesYear
        ? formatYearMonthIndo(date.slice(0, 7), true)
        : formatDateIndo(date);
      checkpoints.push({ date, label });
    }
  }
  return checkpoints;
}

export function computeDashboardMetrics(
  allTasks: ActionTask[],
  departments: string[],
  scope: RoleScope,
  simulatedDate: string,
  config: ProjectConfig = DEFAULT_PROJECT_CONFIG
): DashboardMetrics {
  const scopedTasks =
    scope === "ALL"
      ? allTasks
      : allTasks.filter((t) => t.department === scope);

  const totalTasks = scopedTasks.length;
  const readinessPct =
    totalTasks === 0
      ? 0
      : Math.round(
          scopedTasks.reduce((acc, t) => acc + t.progress, 0) / totalTasks
        );

  const expectedPacePct =
    totalTasks === 0
      ? 0
      : Math.round(
          scopedTasks.reduce(
            (acc, t) => acc + getExpectedProgress(t, simulatedDate),
            0
          ) / totalTasks
        );

  let completedCount = 0;
  let inProgressCount = 0;
  let atRiskCount = 0;
  let overdueCount = 0;
  let notStartedCount = 0;

  for (const t of scopedTasks) {
    if (t.status === "Completed" || t.progress === 100) completedCount++;
    else if (t.status === "Overdue" || (simulatedDate > t.deadline && t.progress < 100))
      overdueCount++;
    else if (
      t.status === "At Risk" ||
      (simulatedDate >= t.startDate && t.progress === 0) ||
      getExpectedProgress(t, simulatedDate) - t.progress >= config.behindTolerancePct
    )
      atRiskCount++;
    else if (t.status === "In Progress") inProgressCount++;
    else notStartedCount++;
  }

  const allDeptNames = Array.from(
    new Set([...departments, ...allTasks.map((t) => t.department)])
  );

  const departmentStats = allDeptNames.map((dept) => {
    const deptTasks = allTasks.filter((t) => t.department === dept);
    const total = deptTasks.length;
    const avg =
      total === 0
        ? 0
        : Math.round(deptTasks.reduce((s, t) => s + t.progress, 0) / total);
    const exp =
      total === 0
        ? 0
        : Math.round(
            deptTasks.reduce(
              (s, t) => s + getExpectedProgress(t, simulatedDate),
              0
            ) / total
          );
    const completed = deptTasks.filter(
      (t) => t.status === "Completed" || t.progress === 100
    ).length;
    const atRiskOrOverdue = deptTasks.filter(
      (t) =>
        t.progress < 100 &&
        (t.status === "At Risk" ||
          t.status === "Overdue" ||
          simulatedDate > t.deadline ||
          (simulatedDate >= t.startDate && t.progress === 0))
    ).length;

    return {
      department: dept,
      shortName: getDepartmentShortLabel(dept),
      readinessPct: avg,
      expectedPct: exp,
      total,
      completed,
      atRiskOrOverdue,
    };
  });

  const phaseStats = PMBOK_PHASES.map((phase) => {
    const phaseTasks = scopedTasks.filter((t) => t.phase === phase);
    const total = phaseTasks.length;
    const avg =
      total === 0
        ? 0
        : Math.round(phaseTasks.reduce((s, t) => s + t.progress, 0) / total);
    const exp =
      total === 0
        ? 0
        : Math.round(
            phaseTasks.reduce(
              (s, t) => s + getExpectedProgress(t, simulatedDate),
              0
            ) / total
          );
    const completed = phaseTasks.filter(
      (t) => t.status === "Completed" || t.progress === 100
    ).length;
    const atRiskOrOverdue = phaseTasks.filter(
      (t) =>
        t.progress < 100 &&
        (t.status === "At Risk" ||
          t.status === "Overdue" ||
          simulatedDate > t.deadline ||
          (simulatedDate >= t.startDate && t.progress === 0))
    ).length;

    return {
      phase,
      readinessPct: avg,
      expectedPct: exp,
      total,
      completed,
      atRiskOrOverdue,
    };
  });

  const statusDistribution: DashboardMetrics["statusDistribution"] = [
    { name: "Selesai", status: "Completed" as TaskStatus, value: completedCount, color: "#16A34A" },
    { name: "Berjalan", status: "In Progress" as TaskStatus, value: inProgressCount, color: "#2563EB" },
    { name: "Berisiko", status: "At Risk" as TaskStatus, value: atRiskCount, color: "#D97706" },
    { name: "Terlambat", status: "Overdue" as TaskStatus, value: overdueCount, color: "#DC2626" },
    { name: "Belum Mulai", status: "Not Started" as TaskStatus, value: notStartedCount, color: "#64748B" },
  ].filter((item) => item.value > 0);

  const checkpoints = buildDynamicCheckpoints(config.startDate, config.endDate);
  const stepGap = Math.max(
    1,
    Math.round(diffDays(config.startDate, config.endDate) / Math.max(1, checkpoints.length - 1))
  );

  const readinessTrend = checkpoints.map((cp) => {
    const target =
      totalTasks === 0
        ? 0
        : Math.round(
            scopedTasks.reduce(
              (s, t) => s + getExpectedProgress(t, cp.date),
              0
            ) / totalTasks
          );

    let actual: number | null = null;
    if (cp.date <= simulatedDate) {
      if (cp.date === simulatedDate || diffDays(cp.date, simulatedDate) < stepGap) {
        actual = readinessPct;
      } else {
        const ratio =
          expectedPacePct > 0
            ? Math.min(1.15, readinessPct / expectedPacePct)
            : 1;
        actual = Math.min(100, Math.max(0, Math.round(target * ratio)));
      }
    }
    return { label: cp.label, target, actual };
  });

  const criticalThisWeek = scopedTasks
    .filter((t) => {
      if (t.progress >= 100 || t.status === "Completed") return false;
      const isHighPrio = t.priority === "Kritis" || t.priority === "Tinggi";
      const daysToDeadline = diffDays(simulatedDate, t.deadline);
      const isDueWithinWindow = daysToDeadline <= config.criticalWindowDays;
      const isBlockedOrOverdue =
        t.status === "Overdue" || t.status === "At Risk" || Boolean(t.blockerNote);
      return (isHighPrio && isDueWithinWindow) || isBlockedOrOverdue;
    })
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  return {
    readinessPct,
    expectedPacePct,
    totalTasks,
    completedCount,
    inProgressCount,
    atRiskCount,
    overdueCount,
    notStartedCount,
    departmentStats,
    phaseStats,
    statusDistribution,
    readinessTrend,
    criticalThisWeek,
  };
}

export function exportTasksToCSV(tasks: ActionTask[]): string {
  const headers = [
    "ID",
    "Nama Rencana Kerja",
    "Fase PMBOK",
    "Departemen",
    "PIC",
    "Waktu Mulai",
    "Rencana Selesai",
    "Realisasi (%)",
    "Status",
    "Prioritas",
    "Catatan Terkini",
    "Kendala",
    "Diperbarui Oleh",
    "Waktu Update",
  ];

  const escape = (val: string | number | undefined) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = tasks.map((t) =>
    [
      t.id,
      t.title,
      t.phase,
      t.department,
      t.pic,
      t.startDate,
      t.deadline,
      t.progress,
      t.status,
      t.priority,
      t.lastUpdateNote,
      t.blockerNote || "",
      t.lastUpdatedBy,
      t.lastUpdatedAt,
    ]
      .map(escape)
      .join(",")
  );

  return "\uFEFF" + [headers.join(","), ...rows].join("\n");
}

export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
