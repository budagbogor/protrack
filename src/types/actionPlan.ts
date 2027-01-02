export type Department = string;

export const ALL_TEAM_DEPARTMENT = "All Team";

export type RoleScope = "ALL" | string;

export type TaskStatus =
  | "Completed"
  | "In Progress"
  | "At Risk"
  | "Overdue"
  | "Not Started";

export type TaskPriority = "Kritis" | "Tinggi" | "Sedang" | "Rendah";

export type TaskDependencyType = "MANUAL" | "FS" | "SS" | "FF" | "SF";

export const DEPENDENCY_TYPE_OPTIONS: TaskDependencyType[] = [
  "MANUAL",
  "FS",
  "SS",
  "FF",
  "SF",
];

export const DEPENDENCY_TYPE_LABELS: Record<TaskDependencyType, string> = {
  MANUAL: "Manual (Tanpa Predecessor)",
  FS: "Finish-to-Start (FS)",
  SS: "Start-to-Start (SS)",
  FF: "Finish-to-Finish (FF)",
  SF: "Start-to-Finish (SF)",
};

export const DEPENDENCY_TYPE_DESCRIPTIONS: Record<TaskDependencyType, string> = {
  MANUAL: "Tanggal mulai dan selesai diatur bebas secara manual (tanpa predecessor).",
  FS: "Aktivitas ini baru mulai setelah predecessor selesai.",
  SS: "Aktivitas ini mulai bersamaan dengan mulainya predecessor.",
  FF: "Aktivitas ini selesai bersamaan dengan selesainya predecessor.",
  SF: "Aktivitas ini selesai saat predecessor mulai berjalan.",
};

export type PmbokPhase =
  | "Inisiasi"
  | "Perencanaan"
  | "Eksekusi"
  | "Pemantauan & Pengendalian"
  | "Penutupan";

export const PMBOK_PHASES: PmbokPhase[] = [
  "Inisiasi",
  "Perencanaan",
  "Eksekusi",
  "Pemantauan & Pengendalian",
  "Penutupan",
];

export const PMBOK_PHASE_DESCRIPTIONS: Record<PmbokPhase, string> = {
  Inisiasi: "Penetapan tujuan, ruang lingkup, struktur tim, dan mandat awal proyek.",
  Perencanaan: "Penyusunan jadwal, anggaran, standar kerja, desain, dan rencana pengadaan.",
  Eksekusi: "Pelaksanaan pekerjaan inti, pengembangan, pengadaan, dan koordinasi operasional.",
  "Pemantauan & Pengendalian":
    "Pengujian kualitas (UAT), simulasi, audit progres, dan pengendalian risiko.",
  Penutupan: "Serah terima hasil akhir, kesiapan Go-Live, dan penyelesaian administratif.",
};

export type WorkdaysMode = "mon-fri" | "mon-sat" | "all-days";

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  email?: string;
  phone?: string;
  capacityPct?: number;
  notes?: string;
}

export type TaskCommentKind = "response" | "suggestion" | "escalation";

export interface TaskComment {
  id: string;
  authorName: string;
  authorRole?: string;
  kind: TaskCommentKind;
  message: string;
  createdAt: string;
}

export interface TeamNotification {
  id: string;
  createdAt: string;
  severity: "critical" | "warning" | "info";
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  department: string;
  taskIds: string[];
  title: string;
  message: string;
  read: boolean;
  channels: Array<"in-app" | "browser" | "whatsapp" | "email" | "webhook">;
}

export interface ProjectKpi {
  id: string;
  title: string;
  scope: "SHARED" | Department;
  metricUnit: string;
  targetValue: number;
  currentValue: number;
  weight?: number;
  ownerName?: string;
  notes?: string;
}

export type TaskApprovalStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "revision_requested";

export const APPROVAL_STATUS_LABELS: Record<TaskApprovalStatus, string> = {
  draft: "Draft",
  pending_approval: "Menunggu Review",
  approved: "Disetujui",
  revision_requested: "Perlu Revisi",
};

export interface TaskIntervention {
  active: boolean;
  level: "attention" | "red_flag";
  directive: string;
  requestedBy: string;
  requestedAt: string;
  recoveryPlan?: string;
  recoveryTargetDate?: string;
  recoverySubmittedBy?: string;
  recoverySubmittedAt?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface TaskAuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole?: string;
  action: string;
  detail: string;
}

export interface ProjectConfig {
  projectTitle: string;
  projectCode: string;
  programPeriodLabel: string;
  projectDescription: string;
  sharedGoal?: string;
  kpis?: ProjectKpi[];
  projectLead: string;
  projectLeadContact: string;
  sponsorName: string;
  projectType?: string;
  whatsappGroupId?: string;
  baselineLockedAt?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  goLiveDate: string; // YYYY-MM-DD
  workdays: WorkdaysMode;
  dueSoonDays: number;
  behindTolerancePct: number;
  criticalWindowDays: number;
  defaultPriority: TaskPriority;
}

export interface UpdateLog {
  id: string;
  timestamp: string;
  updatedBy: string;
  previousProgress: number;
  newProgress: number;
  status: TaskStatus;
  note: string;
}

export interface ActionTask {
  id: string;
  title: string;
  description: string;
  department: Department;
  involvedDepartments?: Department[];
  phase: PmbokPhase;
  pic: string;
  assignees?: string[];
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  baselineStartDate?: string; // YYYY-MM-DD
  baselineDeadline?: string; // YYYY-MM-DD
  dependencyType?: TaskDependencyType;
  predecessorId?: string;
  dependencyLagDays?: number;
  weight?: number; // 1 - 10 (default 1)
  kpiId?: string;
  approvalStatus?: TaskApprovalStatus;
  approvalNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  intervention?: TaskIntervention;
  auditTrail?: TaskAuditEntry[];
  progress: number; // 0 - 100
  status: TaskStatus;
  priority: TaskPriority;
  lastUpdateNote: string;
  blockerNote?: string;
  lastUpdatedBy: string;
  lastUpdatedAt: string;
  logs: UpdateLog[];
  comments?: TaskComment[];
}

export const DEFAULT_DEPARTMENTS: string[] = [
  "Operation",
  "Supply Chain",
  "Merchandise",
  "Human Capital",
  "Engineering",
  "Marketing",
];

export function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function createEmptyProjectConfig(): ProjectConfig {
  const today = getTodayIsoDate();
  return {
    projectTitle: "LaunchTrack",
    projectCode: "",
    programPeriodLabel: "",
    projectDescription: "",
    projectLead: "",
    projectLeadContact: "",
    sponsorName: "",
    startDate: today,
    endDate: today,
    goLiveDate: today,
    workdays: "mon-fri",
    dueSoonDays: 3,
    behindTolerancePct: 15,
    criticalWindowDays: 7,
    defaultPriority: "Tinggi",
  };
}

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = createEmptyProjectConfig();

export function isTaskRelatedToDepartment(
  task: Pick<ActionTask, "department" | "involvedDepartments">,
  dept: string
): boolean {
  if (task.department === dept || task.department === ALL_TEAM_DEPARTMENT) return true;
  return (
    Array.isArray(task.involvedDepartments) &&
    task.involvedDepartments.includes(dept)
  );
}

export function getDepartmentShortLabel(dept: string): string {
  if (dept === ALL_TEAM_DEPARTMENT) return "All Team";
  if (dept.length <= 14) return dept;
  return `${dept.slice(0, 12)}…`;
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  Completed: "Selesai",
  "In Progress": "Sedang Berjalan",
  "At Risk": "Berisiko / Tertunda",
  Overdue: "Terlambat / Terkendala",
  "Not Started": "Belum Mulai",
};

export const STATUS_COLORS: Record<
  TaskStatus,
  { text: string; bg: string; border: string; bar: string; hex: string }
> = {
  Completed: {
    text: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    bar: "bg-emerald-600",
    hex: "#16A34A",
  },
  "In Progress": {
    text: "text-blue-700",
    bg: "bg-blue-50",
    border: "border-blue-200",
    bar: "bg-blue-600",
    hex: "#2563EB",
  },
  "At Risk": {
    text: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-200",
    bar: "bg-amber-500",
    hex: "#D97706",
  },
  Overdue: {
    text: "text-red-700",
    bg: "bg-red-50",
    border: "border-red-200",
    bar: "bg-red-600",
    hex: "#DC2626",
  },
  "Not Started": {
    text: "text-slate-600",
    bg: "bg-slate-100",
    border: "border-slate-200",
    bar: "bg-slate-400",
    hex: "#64748B",
  },
};

export const PRIORITY_OPTIONS: TaskPriority[] = [
  "Kritis",
  "Tinggi",
  "Sedang",
  "Rendah",
];

export const WORKDAYS_LABELS: Record<WorkdaysMode, string> = {
  "mon-fri": "Senin – Jumat (5 hari kerja)",
  "mon-sat": "Senin – Sabtu (6 hari kerja)",
  "all-days": "Setiap Hari (7 hari kalender)",
};

export const DEFAULT_SIMULATED_DATE = getTodayIsoDate();

export type AppView =
  | "dashboard"
  | "tracker"
  | "members"
  | "ai"
  | "reports"
  | "users"
  | "settings"
  | "system-settings"
  | "guide";

export type AppUserRole = "super_admin" | "admin" | "dept_lead" | "member";

export interface AppSessionUser {
  id: string;
  email: string;
  name: string;
  role: AppUserRole;
  department: string;
  phone: string;
  mustChangePassword: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export const ROLE_LABELS: Record<AppUserRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  dept_lead: "Kepala Divisi",
  member: "Member",
};

export interface ProjectWorkspace {
  id: string;
  createdAt: string;
  updatedAt: string;
  config: ProjectConfig;
  departments: string[];
  tasks: ActionTask[];
  simulatedDate: string;
  teamMembers?: TeamMember[];
  notifications?: TeamNotification[];
}

export interface ProjectTemplateId {
  id: "blank" | "pmbok-basic" | "product-launch";
}
