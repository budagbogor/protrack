import {
  ALL_TEAM_DEPARTMENT,
  ActionTask,
  DEFAULT_DEPARTMENTS,
  DEFAULT_PROJECT_CONFIG,
  Department,
  PMBOK_PHASES,
  PmbokPhase,
  ProjectConfig,
  ProjectKpi,
  ProjectWorkspace,
  RoleScope,
  TaskApprovalStatus,
  TaskAuditEntry,
  TaskIntervention,
  TaskStatus,
  WorkdaysMode,
  getDepartmentShortLabel,
  getTodayIsoDate,
  isTaskRelatedToDepartment,
} from "../types/actionPlan";

const STORAGE_KEY = "launchtrack_q1_tasks_v2";
const DEPTS_STORAGE_KEY = "launchtrack_q1_departments_v2";
const SIM_DATE_KEY = "launchtrack_q1_sim_date_v2";
const CONFIG_STORAGE_KEY = "launchtrack_q1_project_config_v1";
const PROJECTS_STORE_KEY = "launchtrack_projects_v1";
const ACTIVE_PROJECT_KEY = "launchtrack_active_project_id_v1";

const VALID_STATUSES: Set<TaskStatus> = new Set([
  "Completed",
  "In Progress",
  "At Risk",
  "Overdue",
  "Not Started",
]);

const VALID_PRIORITIES: Set<string> = new Set([
  "Kritis",
  "Tinggi",
  "Sedang",
  "Rendah",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(dateStr: unknown): dateStr is string {
  if (typeof dateStr !== "string" || !ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function normalizeTask(raw: Partial<ActionTask>): ActionTask {
  const validPhase = PMBOK_PHASES.includes(raw.phase as PmbokPhase)
    ? (raw.phase as PmbokPhase)
    : "Eksekusi";
  const validStatus: TaskStatus = VALID_STATUSES.has(raw.status as TaskStatus)
    ? (raw.status as TaskStatus)
    : "Not Started";
  const validPriority = VALID_PRIORITIES.has(String(raw.priority))
    ? (raw.priority as ActionTask["priority"])
    : "Sedang";
  const progress =
    typeof raw.progress === "number" && Number.isFinite(raw.progress)
      ? Math.min(100, Math.max(0, Math.round(raw.progress)))
      : 0;
  const today = getTodayIsoDate();
  const startDate = isValidIsoDate(raw.startDate) ? raw.startDate : today;
  const deadline = isValidIsoDate(raw.deadline) ? raw.deadline : startDate;

  const normStart = startDate <= deadline ? startDate : deadline;
  const normEnd = startDate <= deadline ? deadline : startDate;
  const baselineStartDate = isValidIsoDate(raw.baselineStartDate)
    ? raw.baselineStartDate
    : normStart;
  const baselineDeadline = isValidIsoDate(raw.baselineDeadline)
    ? raw.baselineDeadline
    : normEnd;
  const assignees = Array.isArray(raw.assignees)
    ? raw.assignees.map((a) => String(a).trim()).filter(Boolean)
    : undefined;
  const comments = Array.isArray(raw.comments) ? raw.comments : [];
  const validDependencyType =
    raw.dependencyType === "FS" ||
    raw.dependencyType === "SS" ||
    raw.dependencyType === "FF" ||
    raw.dependencyType === "SF" ||
    raw.dependencyType === "MANUAL"
      ? raw.dependencyType
      : "MANUAL";
  const weight =
    typeof raw.weight === "number" && Number.isFinite(raw.weight)
      ? Math.min(10, Math.max(1, Math.round(raw.weight)))
      : 1;
  const kpiId =
    typeof raw.kpiId === "string" && raw.kpiId.trim() ? raw.kpiId.trim() : undefined;
  const validApprovalStatus: TaskApprovalStatus =
    raw.approvalStatus === "draft" ||
    raw.approvalStatus === "pending_approval" ||
    raw.approvalStatus === "approved" ||
    raw.approvalStatus === "revision_requested"
      ? raw.approvalStatus
      : "approved";
  const intervention: TaskIntervention | undefined =
    raw.intervention && typeof raw.intervention === "object" && raw.intervention.directive
      ? {
          active: Boolean(raw.intervention.active),
          level: raw.intervention.level === "red_flag" ? "red_flag" : "attention",
          directive: String(raw.intervention.directive),
          requestedBy: String(raw.intervention.requestedBy || "-"),
          requestedAt: String(raw.intervention.requestedAt || ""),
          recoveryPlan: raw.intervention.recoveryPlan
            ? String(raw.intervention.recoveryPlan)
            : undefined,
          recoveryTargetDate: isValidIsoDate(raw.intervention.recoveryTargetDate)
            ? raw.intervention.recoveryTargetDate
            : undefined,
          recoverySubmittedBy: raw.intervention.recoverySubmittedBy
            ? String(raw.intervention.recoverySubmittedBy)
            : undefined,
          recoverySubmittedAt: raw.intervention.recoverySubmittedAt
            ? String(raw.intervention.recoverySubmittedAt)
            : undefined,
          resolvedAt: raw.intervention.resolvedAt
            ? String(raw.intervention.resolvedAt)
            : undefined,
          resolvedBy: raw.intervention.resolvedBy
            ? String(raw.intervention.resolvedBy)
            : undefined,
        }
      : undefined;
  const auditTrail: TaskAuditEntry[] | undefined = Array.isArray(raw.auditTrail)
    ? raw.auditTrail
        .filter((e) => e && typeof e === "object" && typeof e.action === "string")
        .map((e) => ({
          id: String(e.id || `aud-${Date.now()}`),
          timestamp: String(e.timestamp || ""),
          actorName: String(e.actorName || "-"),
          actorRole: e.actorRole ? String(e.actorRole) : undefined,
          action: String(e.action),
          detail: String(e.detail || ""),
        }))
    : undefined;

  const normalizedDept =
    raw.department && String(raw.department).trim()
      ? String(raw.department).trim()
      : "Operation";
  const involvedDepartments =
    normalizedDept === ALL_TEAM_DEPARTMENT || !Array.isArray(raw.involvedDepartments)
      ? undefined
      : (() => {
          const unique = Array.from(
            new Set(
              raw.involvedDepartments
                .map((d) => String(d).trim())
                .filter((d) => d && d !== normalizedDept && d !== ALL_TEAM_DEPARTMENT)
            )
          );
          return unique.length > 0 ? unique : undefined;
        })();

  return {
    id: raw.id && String(raw.id).trim() ? String(raw.id).trim() : `TSK-${Date.now()}`,
    title: raw.title && String(raw.title).trim() ? String(raw.title).trim() : "Rencana Kerja",
    description: typeof raw.description === "string" ? raw.description : "",
    department: normalizedDept,
    involvedDepartments,
    phase: validPhase,
    pic: raw.pic && String(raw.pic).trim() ? String(raw.pic).trim() : "-",
    assignees,
    startDate: normStart,
    deadline: normEnd,
    baselineStartDate,
    baselineDeadline,
    dependencyType: validDependencyType,
    predecessorId:
      validDependencyType !== "MANUAL" &&
      typeof raw.predecessorId === "string" &&
      raw.predecessorId.trim()
        ? raw.predecessorId.trim()
        : undefined,
    dependencyLagDays:
      validDependencyType !== "MANUAL" &&
      typeof raw.dependencyLagDays === "number" &&
      Number.isFinite(raw.dependencyLagDays)
        ? Math.max(-365, Math.min(365, Math.round(raw.dependencyLagDays)))
        : 0,
    weight,
    kpiId,
    approvalStatus: validApprovalStatus,
    approvalNote:
      typeof raw.approvalNote === "string" && raw.approvalNote.trim()
        ? raw.approvalNote.trim()
        : undefined,
    approvedBy:
      typeof raw.approvedBy === "string" && raw.approvedBy.trim()
        ? raw.approvedBy.trim()
        : undefined,
    approvedAt:
      typeof raw.approvedAt === "string" && raw.approvedAt.trim()
        ? raw.approvedAt.trim()
        : undefined,
    intervention,
    auditTrail,
    progress,
    status: progress === 100 ? "Completed" : validStatus,
    priority: validPriority,
    lastUpdateNote: typeof raw.lastUpdateNote === "string" ? raw.lastUpdateNote : "",
    blockerNote:
      typeof raw.blockerNote === "string" && raw.blockerNote.trim()
        ? raw.blockerNote.trim()
        : undefined,
    lastUpdatedBy:
      typeof raw.lastUpdatedBy === "string" && raw.lastUpdatedBy.trim()
        ? raw.lastUpdatedBy
        : raw.pic || "-",
    lastUpdatedAt: typeof raw.lastUpdatedAt === "string" ? raw.lastUpdatedAt : "",
    logs: Array.isArray(raw.logs) ? raw.logs : [],
    comments,
  };
}

export function generateDeptPrefix(dept: string): string {
  const letters = dept
    .replace(/[^a-zA-Z\s]/g, "")
    .trim()
    .toUpperCase();
  if (!letters) return "DIV";
  const words = letters.split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0] + (words[2]?.[0] || "")).slice(0, 3);
  }
  return letters.slice(0, 3);
}

export function generateUniqueTaskId(
  dept: string,
  existingTasks: ActionTask[]
): string {
  const prefix = generateDeptPrefix(dept);
  const existingIds = new Set(existingTasks.map((t) => t.id));
  let counter = existingTasks.filter((t) => t.department === dept).length + 1;
  let candidate = `${prefix}-${String(counter).padStart(2, "0")}`;
  while (existingIds.has(candidate)) {
    counter++;
    candidate = `${prefix}-${String(counter).padStart(2, "0")}`;
  }
  return candidate;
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

export interface ProjectStoreState {
  projects: ProjectWorkspace[];
  activeProjectId: string;
}

export const ProjectStore = {
  load(
    seedTasks: ActionTask[],
    defaultSimDate: string,
    defaultConfig: ProjectConfig = DEFAULT_PROJECT_CONFIG,
    defaultDepts: string[] = DEFAULT_DEPARTMENTS
  ): ProjectStoreState {
    try {
      const rawProjects = localStorage.getItem(PROJECTS_STORE_KEY);
      const rawActiveId = localStorage.getItem(ACTIVE_PROJECT_KEY);
      if (rawProjects) {
        const parsed = JSON.parse(rawProjects);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized: ProjectWorkspace[] = parsed.map((p: Partial<ProjectWorkspace>, idx: number) => {
            const cfg: ProjectConfig = {
              ...defaultConfig,
              ...(p.config && typeof p.config === "object" ? p.config : {}),
            };
            const depts =
              Array.isArray(p.departments) && p.departments.length > 0
                ? p.departments
                : defaultDepts;
            const tasks = Array.isArray(p.tasks) ? p.tasks.map(normalizeTask) : [];
            const simDate = isValidIsoDate(p.simulatedDate)
              ? p.simulatedDate
              : clampDateToRange(defaultSimDate, cfg.startDate, cfg.endDate);
            return {
              id: typeof p.id === "string" && p.id.trim() ? p.id : `prj-${idx + 1}`,
              createdAt: p.createdAt || new Date().toISOString(),
              updatedAt: p.updatedAt || new Date().toISOString(),
              config: cfg,
              departments: depts,
              tasks,
              simulatedDate: simDate,
              teamMembers: Array.isArray(p.teamMembers) ? p.teamMembers : [],
              notifications: Array.isArray(p.notifications) ? p.notifications : [],
            };
          });
          const activeExists = normalized.some((p) => p.id === rawActiveId);
          return {
            projects: normalized,
            activeProjectId: activeExists && rawActiveId ? rawActiveId : normalized[0].id,
          };
        }
      }
    } catch {
      // Fallback to migration below
    }

    // One-time migration from legacy single-project keys
    const migratedConfig = TaskRepository.loadProjectConfig(defaultConfig);
    const migratedDepts = TaskRepository.loadDepartments(defaultDepts);
    const migratedTasks = TaskRepository.loadTasks(seedTasks);
    const migratedSimDate = clampDateToRange(
      TaskRepository.loadSimulatedDate(defaultSimDate),
      migratedConfig.startDate,
      migratedConfig.endDate
    );
    const now = new Date().toISOString();
    const initialProject: ProjectWorkspace = {
      id: "prj-default",
      createdAt: now,
      updatedAt: now,
      config: migratedConfig,
      departments: migratedDepts,
      tasks: migratedTasks,
      simulatedDate: migratedSimDate,
    };
    return {
      projects: [initialProject],
      activeProjectId: initialProject.id,
    };
  },
  save(projects: ProjectWorkspace[], activeProjectId: string): void {
    try {
      localStorage.setItem(PROJECTS_STORE_KEY, JSON.stringify(projects));
      localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    } catch {
      // Ignore quota errors cleanly
    }
  },
  clearAll(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DEPTS_STORAGE_KEY);
      localStorage.removeItem(SIM_DATE_KEY);
      localStorage.removeItem(CONFIG_STORAGE_KEY);
      localStorage.removeItem(PROJECTS_STORE_KEY);
      localStorage.removeItem(ACTIVE_PROJECT_KEY);
    } catch {
      // Ignore
    }
  },
};

export function generateProjectCode(existingProjects: ProjectWorkspace[], year = new Date().getFullYear()): string {
  const existingCodes = new Set(existingProjects.map((p) => p.config.projectCode.toUpperCase()));
  let seq = existingProjects.length + 1;
  let candidate = `PRJ-${year}-${String(seq).padStart(2, "0")}`;
  while (existingCodes.has(candidate.toUpperCase())) {
    seq++;
    candidate = `PRJ-${year}-${String(seq).padStart(2, "0")}`;
  }
  return candidate;
}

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
  if (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate) || fromDate > toDate) {
    return 0;
  }
  const totalDays = diffDays(fromDate, toDate) + 1;
  if (mode === "all-days") return totalDays;

  const workdaysPerWeek = mode === "mon-fri" ? 5 : 6;
  const fullWeeks = Math.floor(totalDays / 7);
  const remainder = totalDays % 7;
  let count = fullWeeks * workdaysPerWeek;

  const startDay = new Date(parseDateUTC(fromDate)).getUTCDay();
  for (let i = 0; i < remainder; i++) {
    const day = (startDay + i) % 7;
    if (mode === "mon-fri") {
      if (day >= 1 && day <= 5) count++;
    } else if (day >= 1 && day <= 6) {
      count++;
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

    if (simulatedDate > task.startDate && task.progress === 0) {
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

export function getEffectiveTaskStatus(
  task: ActionTask,
  simulatedDate: string,
  config: ProjectConfig = DEFAULT_PROJECT_CONFIG
): TaskStatus {
  if (task.status === "Completed" || task.progress >= 100) return "Completed";
  if (task.status === "Overdue" || (simulatedDate > task.deadline && task.progress < 100)) {
    return "Overdue";
  }
  if (
    task.status === "At Risk" ||
    (simulatedDate > task.startDate && task.progress === 0) ||
    getExpectedProgress(task, simulatedDate) - task.progress >= config.behindTolerancePct
  ) {
    return "At Risk";
  }
  if (task.status === "In Progress" || task.progress > 0) return "In Progress";
  return "Not Started";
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

  if (simulatedDate > task.startDate && task.progress === 0) {
    const missedDays = diffDays(task.startDate, simulatedDate);
    return {
      label: `Telat Mulai ${missedDays}h`,
      tone: "red",
    };
  }

  if (simulatedDate === task.startDate && task.progress === 0) {
    return {
      label: "Mulai Hari Ini",
      tone: "blue",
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

export function computeKpiProgressPct(kpi: ProjectKpi): number {
  const target = Number(kpi.targetValue);
  const current = Number(kpi.currentValue);
  if (!Number.isFinite(target) || target <= 0) return 0;
  if (!Number.isFinite(current) || current <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

export interface KpiOverview {
  sharedKpis: ProjectKpi[];
  departmentKpis: ProjectKpi[];
  sharedAvgPct: number;
  departmentAvgPct: number;
  sharedTotalWeight: number;
  departmentTotalWeight: number;
  linkedTaskCountByKpi: Record<string, number>;
}

function computeKpiGroupScore(items: ProjectKpi[]): {
  avgPct: number;
  totalWeight: number;
} {
  if (items.length === 0) return { avgPct: 0, totalWeight: 0 };
  const rawTotalWeight = items.reduce(
    (sum, k) => sum + (Number(k.weight) > 0 ? Number(k.weight) : 0),
    0
  );
  const totalWeight = Math.round(rawTotalWeight * 100) / 100;
  if (totalWeight <= 0) {
    const avgPct = Math.round(
      items.reduce((sum, k) => sum + computeKpiProgressPct(k), 0) / items.length
    );
    return { avgPct, totalWeight: 0 };
  }
  const weightedSum = items.reduce(
    (sum, k) =>
      sum + computeKpiProgressPct(k) * (Number(k.weight) > 0 ? Number(k.weight) : 0),
    0
  );
  return {
    avgPct: Math.round(weightedSum / totalWeight),
    totalWeight,
  };
}

export function computeKpiOverview(
  kpis: ProjectKpi[] = [],
  tasks: ActionTask[] = []
): KpiOverview {
  const sharedKpis = kpis.filter((k) => k.scope === "SHARED");
  const departmentKpis = kpis.filter((k) => k.scope !== "SHARED");
  const sharedScore = computeKpiGroupScore(sharedKpis);
  const deptScore = computeKpiGroupScore(departmentKpis);
  const linkedTaskCountByKpi: Record<string, number> = {};
  for (const t of tasks) {
    if (t.kpiId) {
      linkedTaskCountByKpi[t.kpiId] = (linkedTaskCountByKpi[t.kpiId] || 0) + 1;
    }
  }
  return {
    sharedKpis,
    departmentKpis,
    sharedAvgPct: sharedScore.avgPct,
    departmentAvgPct: deptScore.avgPct,
    sharedTotalWeight: sharedScore.totalWeight,
    departmentTotalWeight: deptScore.totalWeight,
    linkedTaskCountByKpi,
  };
}

function weightedAverage(items: ActionTask[], getter: (t: ActionTask) => number): number {
  if (items.length === 0) return 0;
  let totalWeight = 0;
  let weightedSum = 0;
  for (const item of items) {
    const w =
      typeof item.weight === "number" && Number.isFinite(item.weight) && item.weight > 0
        ? item.weight
        : 1;
    totalWeight += w;
    weightedSum += getter(item) * w;
  }
  if (totalWeight <= 0) return 0;
  return Math.round(weightedSum / totalWeight);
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
      : allTasks.filter((t) => isTaskRelatedToDepartment(t, scope));

  const totalTasks = scopedTasks.length;
  const readinessPct = weightedAverage(scopedTasks, (t) => t.progress);
  const expectedPacePct = weightedAverage(scopedTasks, (t) =>
    getExpectedProgress(t, simulatedDate)
  );

  let completedCount = 0;
  let inProgressCount = 0;
  let atRiskCount = 0;
  let overdueCount = 0;
  let notStartedCount = 0;

  const effectiveStatusByTask = new Map<ActionTask, TaskStatus>();
  const tasksByPhase = new Map<PmbokPhase, ActionTask[]>();

  for (const t of scopedTasks) {
    const effectiveStatus = getEffectiveTaskStatus(t, simulatedDate, config);
    effectiveStatusByTask.set(t, effectiveStatus);
    if (effectiveStatus === "Completed") completedCount++;
    else if (effectiveStatus === "Overdue") overdueCount++;
    else if (effectiveStatus === "At Risk") atRiskCount++;
    else if (effectiveStatus === "In Progress") inProgressCount++;
    else notStartedCount++;

    const phaseList = tasksByPhase.get(t.phase);
    if (phaseList) phaseList.push(t);
    else tasksByPhase.set(t.phase, [t]);
  }

  const tasksByDepartment = new Map<string, ActionTask[]>();
  const allDeptSet = new Set<string>(departments);
  for (const t of allTasks) {
    allDeptSet.add(t.department);
    if (!effectiveStatusByTask.has(t)) {
      effectiveStatusByTask.set(t, getEffectiveTaskStatus(t, simulatedDate, config));
    }
    const list = tasksByDepartment.get(t.department);
    if (list) list.push(t);
    else tasksByDepartment.set(t.department, [t]);
  }
  const allDeptNames = Array.from(allDeptSet);

  const departmentStats = allDeptNames.map((dept) => {
    const deptTasks = tasksByDepartment.get(dept) ?? [];
    const total = deptTasks.length;
    const avg = weightedAverage(deptTasks, (t) => t.progress);
    const exp = weightedAverage(deptTasks, (t) =>
      getExpectedProgress(t, simulatedDate)
    );
    let completed = 0;
    let atRiskOrOverdue = 0;
    for (const t of deptTasks) {
      const eff = effectiveStatusByTask.get(t)!;
      if (eff === "Completed") completed++;
      else if (eff === "At Risk" || eff === "Overdue") atRiskOrOverdue++;
    }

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
    const phaseTasks = tasksByPhase.get(phase) ?? [];
    const total = phaseTasks.length;
    const avg = weightedAverage(phaseTasks, (t) => t.progress);
    const exp = weightedAverage(phaseTasks, (t) =>
      getExpectedProgress(t, simulatedDate)
    );
    let completed = 0;
    let atRiskOrOverdue = 0;
    for (const t of phaseTasks) {
      const eff = effectiveStatusByTask.get(t)!;
      if (eff === "Completed") completed++;
      else if (eff === "At Risk" || eff === "Overdue") atRiskOrOverdue++;
    }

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
    const target = weightedAverage(scopedTasks, (t) =>
      getExpectedProgress(t, cp.date)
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
    "Fase Proyek",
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
    let str = String(val ?? "");
    // Guard against CSV formula injection in spreadsheet apps (Excel/Sheets)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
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

export function getBaselineVarianceDays(task: ActionTask): number {
  const base = task.baselineDeadline && isValidIsoDate(task.baselineDeadline)
    ? task.baselineDeadline
    : task.deadline;
  if (!isValidIsoDate(task.deadline) || !isValidIsoDate(base)) return 0;
  return diffDays(base, task.deadline);
}

export interface ProjectConclusion {
  health: "Sehat" | "Perlu Perhatian" | "Kritis";
  headline: string;
  summaryPoints: string[];
  baselineSlipCount: number;
  maxSlipDays: number;
  overloadedPics: Array<{ pic: string; activeCount: number }>;
  topRecommendations: string[];
}

export function computeProjectConclusion(
  metrics: DashboardMetrics,
  diagnostics: ReturnType<typeof computeDiagnostics>,
  tasks: ActionTask[],
  config: ProjectConfig,
  simulatedDate: string
): ProjectConclusion {
  if (tasks.length === 0) {
    return {
      health: "Sehat",
      headline: "Belum ada rencana kerja terdaftar pada proyek ini.",
      summaryPoints: [
        "Tambahkan rencana kerja melalui tombol + Tambah Rencana atau impor dari file Excel (.xlsx).",
        "Daftarkan anggota tim/PIC agar beban kerja dan notifikasi otomatis dapat dipetakan.",
      ],
      baselineSlipCount: 0,
      maxSlipDays: 0,
      overloadedPics: [],
      topRecommendations: [
        "Buat struktur fase & target awal lalu kunci Baseline sebagai acuan evaluasi.",
        "Tambahkan minimal 1 anggota tim/PIC per departemen untuk kolaborasi & reminder otomatis.",
        "Konfigurasikan Provider AI agar Agen Manajer Proyek dapat memantau risiko secara aktif.",
      ],
    };
  }

  const variancePct = metrics.readinessPct - metrics.expectedPacePct;
  const daysToGoLive = Math.max(0, diffDays(simulatedDate, config.goLiveDate));
  const remWorkdays = countWorkdays(simulatedDate, config.endDate, config.workdays);

  let baselineSlipCount = 0;
  let maxSlipDays = 0;
  const activeByPic = new Map<string, number>();

  for (const t of tasks) {
    const slip = getBaselineVarianceDays(t);
    if (slip > 0) {
      baselineSlipCount++;
      if (slip > maxSlipDays) maxSlipDays = slip;
    }
    if (t.status !== "Completed") {
      const picKey = (t.pic || "-").trim();
      if (picKey && picKey !== "-") {
        activeByPic.set(picKey, (activeByPic.get(picKey) ?? 0) + 1);
      }
    }
  }

  const overloadedPics = Array.from(activeByPic.entries())
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .map(([pic, activeCount]) => ({ pic, activeCount }));

  const laggingDepts = [...metrics.departmentStats]
    .filter((d) => d.total > 0 && d.readinessPct < d.expectedPct)
    .sort((a, b) => a.readinessPct - b.readinessPct);

  const bottleneckPhase = [...metrics.phaseStats]
    .filter((p) => p.total > 0 && p.atRiskOrOverdue > 0)
    .sort((a, b) => b.atRiskOrOverdue - a.atRiskOrOverdue)[0];

  const health: "Sehat" | "Perlu Perhatian" | "Kritis" =
    metrics.overdueCount >= 2 || variancePct < -config.behindTolerancePct
      ? "Kritis"
      : metrics.atRiskCount + metrics.overdueCount > 0 || variancePct < -5 || baselineSlipCount > 0
      ? "Perlu Perhatian"
      : "Sehat";

  const headline =
    health === "Kritis"
      ? `Proyek tertinggal ${Math.abs(variancePct)}% dari target dengan ${metrics.overdueCount + metrics.atRiskCount} aktivitas bermasalah.`
      : health === "Perlu Perhatian"
      ? `Proyek berjalan cukup baik (${metrics.readinessPct}%), namun terdapat deviasi atau pergeseran baseline yang perlu ditindaklanjuti.`
      : `Proyek berada di jalur yang sehat (${metrics.readinessPct}% vs target ${metrics.expectedPacePct}%).`;

  const summaryPoints: string[] = [
    `Kesiapan aktual ${metrics.readinessPct}% dibandingkan target ${metrics.expectedPacePct}% (${variancePct >= 0 ? "+" : ""}${variancePct}%), tersisa ${daysToGoLive} hari kalender (${remWorkdays} hari kerja) menuju Go-Live.`,
    `${metrics.completedCount} dari ${metrics.totalTasks} rencana selesai; ${diagnostics.missedStart.length} belum mulai lewat jadwal, ${diagnostics.behindSchedule.length} tertinggal progres, ${diagnostics.dueSoonOrOverdue.length} mendekati/lewat tenggat.`,
  ];

  if (laggingDepts.length > 0) {
    summaryPoints.push(
      `Departemen prioritas pemantauan: ${laggingDepts
        .slice(0, 3)
        .map((d) => `${d.department} (${d.readinessPct}% vs ${d.expectedPct}%)`)
        .join(", ")}.`
    );
  }
  if (bottleneckPhase) {
    summaryPoints.push(
      `Hambatan utama berada di fase ${bottleneckPhase.phase} (${bottleneckPhase.atRiskOrOverdue} item deviasi).`
    );
  }
  if (baselineSlipCount > 0) {
    summaryPoints.push(
      `${baselineSlipCount} aktivitas bergeser melewati baseline awal (pergeseran terbesar +${maxSlipDays} hari).`
    );
  }

  const topRecommendations: string[] = [];
  if (diagnostics.dueSoonOrOverdue.length > 0) {
    topRecommendations.push(
      `Eskalasi & kirim pengingat segera untuk ${diagnostics.dueSoonOrOverdue.length} aktivitas yang mendekati/melewati tenggat.`
    );
  }
  if (laggingDepts.length > 0) {
    topRecommendations.push(
      `Lakukan rapat koordinasi percepatan dengan ${laggingDepts[0].department} untuk menutup kesenjangan ${Math.max(0, laggingDepts[0].expectedPct - laggingDepts[0].readinessPct)}%.`
    );
  }
  if (overloadedPics.length > 0) {
    topRecommendations.push(
      `Tinjau distribusi beban kerja PIC: ${overloadedPics
        .slice(0, 2)
        .map((p) => `${p.pic} (${p.activeCount} tugas aktif)`)
        .join(", ")}.`
    );
  }
  if (baselineSlipCount > 0) {
    topRecommendations.push(
      `Evaluasi ulang ${baselineSlipCount} aktivitas yang melampaui baseline dan komunikasikan jadwal revisi ke sponsor proyek.`
    );
  }
  if (topRecommendations.length < 3) {
    topRecommendations.push(
      "Pertahankan pembaruan progres dan diskusi tim secara berkala agar deviasi terdeteksi lebih awal."
    );
  }

  return {
    health,
    headline,
    summaryPoints,
    baselineSlipCount,
    maxSlipDays,
    overloadedPics,
    topRecommendations: topRecommendations.slice(0, 4),
  };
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
