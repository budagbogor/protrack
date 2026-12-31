export type Department = string;

export type RoleScope = "ALL" | string;

export type TaskStatus =
  | "Completed"
  | "In Progress"
  | "At Risk"
  | "Overdue"
  | "Not Started";

export type TaskPriority = "Kritis" | "Tinggi" | "Sedang" | "Rendah";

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

export interface ProjectConfig {
  projectTitle: string;
  projectCode: string;
  programPeriodLabel: string;
  projectDescription: string;
  projectLead: string;
  projectLeadContact: string;
  sponsorName: string;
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
  phase: PmbokPhase;
  pic: string;
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  progress: number; // 0 - 100
  status: TaskStatus;
  priority: TaskPriority;
  lastUpdateNote: string;
  blockerNote?: string;
  lastUpdatedBy: string;
  lastUpdatedAt: string;
  logs: UpdateLog[];
}

export const DEFAULT_DEPARTMENTS: string[] = [
  "Operation",
  "Supply Chain",
  "Merchandise",
  "Human Capital",
  "Engineering",
  "Marketing",
];

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  projectTitle: "LaunchTrack PMBOK",
  projectCode: "PRJ-2027-01",
  programPeriodLabel: "Proyek Q1 2027",
  projectDescription:
    "Pemantauan kesiapan dan pelaksanaan proyek lintas departemen berbasis siklus PMBOK sederhana.",
  projectLead: "Direktur Operasional & PMO",
  projectLeadContact: "pmo@perusahaan.co.id",
  sponsorName: "Komite Eksekutif",
  startDate: "2027-01-01",
  endDate: "2027-03-31",
  goLiveDate: "2027-04-01",
  workdays: "mon-fri",
  dueSoonDays: 3,
  behindTolerancePct: 15,
  criticalWindowDays: 7,
  defaultPriority: "Tinggi",
};

export function getDepartmentShortLabel(dept: string): string {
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

export const DEFAULT_SIMULATED_DATE = "2027-02-15";

export type AppView = "dashboard" | "tracker" | "ai" | "settings" | "guide";
