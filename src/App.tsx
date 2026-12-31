import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  ListTodo,
  Menu,
  Plus,
  Settings,
  UserCheck,
  X,
} from "lucide-react";
import { ActionPlanTracker } from "./components/ActionPlanTracker";
import { AiMonitoringPanel } from "./components/AiMonitoringPanel";
import { ExecutiveDashboard } from "./components/ExecutiveDashboard";
import {
  DataManagementModal,
  DepartmentModal,
  TaskFormModal,
  UpdateProgressModal,
} from "./components/Modals";
import { ProjectSettings } from "./components/ProjectSettings";
import { TimelineGantt } from "./components/TimelineGantt";
import { UserGuide } from "./components/UserGuide";
import { SEED_TASKS } from "./data/seedData";
import {
  ActionTask,
  AppView,
  DEFAULT_DEPARTMENTS,
  DEFAULT_PROJECT_CONFIG,
  DEFAULT_SIMULATED_DATE,
  Department,
  PMBOK_PHASES,
  PmbokPhase,
  ProjectConfig,
  RoleScope,
  TaskStatus,
} from "./types/actionPlan";
import {
  TaskRepository,
  clampDateToRange,
  computeDashboardMetrics,
  computeDiagnostics,
  countWorkdays,
  diffDays,
  downloadFile,
  exportTasksToCSV,
  formatDateIndo,
} from "./utils/trackerAnalytics";

function generateDeptPrefix(dept: string): string {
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

export default function App() {
  const [tasks, setTasks] = useState<ActionTask[]>(() =>
    TaskRepository.loadTasks(SEED_TASKS)
  );
  const [departments, setDepartments] = useState<string[]>(() =>
    TaskRepository.loadDepartments(DEFAULT_DEPARTMENTS)
  );
  const [projectConfig, setProjectConfig] = useState<ProjectConfig>(() =>
    TaskRepository.loadProjectConfig(DEFAULT_PROJECT_CONFIG)
  );
  const [simulatedDate, setSimulatedDate] = useState<string>(() =>
    TaskRepository.loadSimulatedDate(DEFAULT_SIMULATED_DATE)
  );
  const [activeScope, setActiveScope] = useState<RoleScope>("ALL");
  const [activeView, setActiveView] = useState<AppView>("dashboard");
  const [trackerMode, setTrackerMode] = useState<"table" | "gantt">("table");
  const [phaseFilter, setPhaseFilter] = useState<PmbokPhase | "ALL">("ALL");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [updatingTask, setUpdatingTask] = useState<ActionTask | null>(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ActionTask | null>(null);
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);

  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    TaskRepository.saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    TaskRepository.saveDepartments(departments);
  }, [departments]);

  useEffect(() => {
    TaskRepository.saveProjectConfig(projectConfig);
  }, [projectConfig]);

  useEffect(() => {
    TaskRepository.saveSimulatedDate(simulatedDate);
  }, [simulatedDate]);

  const showToast = (message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3200);
  };

  const metrics = useMemo(
    () =>
      computeDashboardMetrics(
        tasks,
        departments,
        activeScope,
        simulatedDate,
        projectConfig
      ),
    [tasks, departments, activeScope, simulatedDate, projectConfig]
  );

  const diagnostics = useMemo(
    () =>
      computeDiagnostics(
        activeScope === "ALL"
          ? tasks
          : tasks.filter((t) => t.department === activeScope),
        simulatedDate,
        projectConfig
      ),
    [tasks, activeScope, simulatedDate, projectConfig]
  );

  const totalAlerts =
    diagnostics.missedStart.length + diagnostics.dueSoonOrOverdue.length;

  const totalPeriodDays = Math.max(
    1,
    diffDays(projectConfig.startDate, projectConfig.endDate) + 1
  );
  const daysToGoLive = Math.max(
    0,
    diffDays(simulatedDate, projectConfig.goLiveDate)
  );
  const remainingWorkdays = useMemo(
    () =>
      simulatedDate <= projectConfig.endDate
        ? countWorkdays(
            simulatedDate,
            projectConfig.endDate,
            projectConfig.workdays
          )
        : 0,
    [simulatedDate, projectConfig.endDate, projectConfig.workdays]
  );
  const elapsedDays = Math.min(
    totalPeriodDays,
    Math.max(1, diffDays(projectConfig.startDate, simulatedDate) + 1)
  );
  const periodElapsedPct = Math.round((elapsedDays / totalPeriodDays) * 100);

  const handleSaveProjectConfig = (next: ProjectConfig) => {
    setProjectConfig(next);
    const clampedSim = clampDateToRange(
      simulatedDate,
      next.startDate,
      next.endDate
    );
    if (clampedSim !== simulatedDate) {
      setSimulatedDate(clampedSim);
    }
    showToast("Konfigurasi proyek disimpan.");
  };

  const handleResetProjectConfig = () => {
    setProjectConfig(DEFAULT_PROJECT_CONFIG);
    const clampedSim = clampDateToRange(
      simulatedDate,
      DEFAULT_PROJECT_CONFIG.startDate,
      DEFAULT_PROJECT_CONFIG.endDate
    );
    if (clampedSim !== simulatedDate) {
      setSimulatedDate(clampedSim);
    }
    showToast("Konfigurasi proyek dikembalikan ke standar awal.");
  };

  const handleAddDepartment = (rawName: string): boolean => {
    const cleanName = rawName.trim();
    if (!cleanName) return false;
    const exists = departments.some(
      (d) => d.toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) return false;
    setDepartments((prev) => [...prev, cleanName]);
    showToast(`Departemen "${cleanName}" ditambahkan.`);
    return true;
  };

  const handleRemoveDepartment = (deptName: string): boolean => {
    const hasTasks = tasks.some((t) => t.department === deptName);
    if (hasTasks || departments.length <= 1) return false;
    setDepartments((prev) => prev.filter((d) => d !== deptName));
    if (activeScope === deptName) {
      setActiveScope("ALL");
    }
    showToast(`Departemen "${deptName}" dihapus.`);
    return true;
  };

  const handleSaveProgress = (
    taskId: string,
    payload: {
      progress: number;
      status: TaskStatus;
      note: string;
      blockerNote: string;
      updatedBy: string;
    }
  ) => {
    const nowStamp = `${simulatedDate} ${new Date()
      .toTimeString()
      .slice(0, 5)}`;

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const newLog = {
          id: `log-${Date.now()}`,
          timestamp: nowStamp,
          updatedBy: payload.updatedBy,
          previousProgress: t.progress,
          newProgress: payload.progress,
          status: payload.status,
          note: payload.note,
        };
        return {
          ...t,
          progress: payload.progress,
          status: payload.status,
          lastUpdateNote: payload.note,
          blockerNote: payload.blockerNote || undefined,
          lastUpdatedBy: payload.updatedBy,
          lastUpdatedAt: nowStamp,
          logs: [newLog, ...t.logs],
        };
      })
    );
    setUpdatingTask(null);
    showToast(`Realisasi ${taskId} diperbarui (${payload.progress}%).`);
  };

  const handleQuickProgressChange = (taskId: string, newProgress: number) => {
    const nowStamp = `${simulatedDate} ${new Date()
      .toTimeString()
      .slice(0, 5)}`;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        let nextStatus = t.status;
        if (newProgress === 100) nextStatus = "Completed";
        else if (newProgress === 0 && t.status === "Completed")
          nextStatus = "Not Started";
        else if (newProgress > 0 && t.status === "Not Started")
          nextStatus = "In Progress";
        return {
          ...t,
          progress: newProgress,
          status: nextStatus,
          lastUpdatedAt: nowStamp,
        };
      })
    );
  };

  const handleSubmitTaskForm = (
    data: Omit<ActionTask, "id" | "logs" | "lastUpdatedAt" | "lastUpdatedBy">,
    existingId?: string
  ) => {
    const nowStamp = `${simulatedDate} ${new Date()
      .toTimeString()
      .slice(0, 5)}`;

    if (!departments.includes(data.department)) {
      setDepartments((prev) => [...prev, data.department]);
    }

    if (existingId) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === existingId
            ? {
                ...t,
                ...data,
                lastUpdatedAt: nowStamp,
              }
            : t
        )
      );
      showToast(`Rencana kerja ${existingId} diperbarui.`);
    } else {
      const prefix = generateDeptPrefix(data.department);
      const deptCount =
        tasks.filter((t) => t.department === data.department).length + 1;
      let newId = `${prefix}-${String(deptCount).padStart(2, "0")}`;
      if (tasks.some((t) => t.id === newId)) {
        newId = `${prefix}-${String(tasks.length + 1).padStart(2, "0")}`;
      }
      const newTask: ActionTask = {
        ...data,
        id: newId,
        lastUpdatedBy: data.pic,
        lastUpdatedAt: nowStamp,
        logs: [],
      };
      setTasks((prev) => [newTask, ...prev]);
      showToast(`Rencana kerja baru ditambahkan (${data.department}).`);
    }
    setTaskFormOpen(false);
    setEditingTask(null);
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    showToast(`Rencana kerja ${taskId} dihapus.`);
  };

  const handleExportCSV = () => {
    const csv = exportTasksToCSV(tasks);
    downloadFile(
      csv,
      `${projectConfig.projectCode}-ActionPlan-${simulatedDate}.csv`,
      "text/csv;charset=utf-8;"
    );
    showToast("Berkas CSV diunduh.");
  };

  const handleExportJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      simulatedDate,
      projectConfig,
      departments,
      tasks,
    };
    downloadFile(
      JSON.stringify(payload, null, 2),
      `${projectConfig.projectCode}-Backup-${simulatedDate}.json`,
      "application/json"
    );
    showToast("Cadangan JSON diunduh.");
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const rawImported: ActionTask[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.tasks)
          ? parsed.tasks
          : [];
        if (rawImported.length === 0 || !rawImported[0].title) {
          throw new Error("Format berkas JSON tidak valid.");
        }
        const importedTasks: ActionTask[] = rawImported.map((t) => ({
          ...t,
          phase: PMBOK_PHASES.includes(t.phase) ? t.phase : "Eksekusi",
          logs: Array.isArray(t.logs) ? t.logs : [],
        }));
        const importedDepts = Array.isArray(parsed.departments)
          ? parsed.departments
          : Array.from(
              new Set([
                ...departments,
                ...importedTasks.map((t) => t.department),
              ])
            );
        if (parsed.projectConfig && typeof parsed.projectConfig === "object") {
          setProjectConfig({ ...DEFAULT_PROJECT_CONFIG, ...parsed.projectConfig });
        }
        setDepartments(importedDepts);
        setTasks(importedTasks);
        setPhaseFilter("ALL");
        if (parsed.simulatedDate && typeof parsed.simulatedDate === "string") {
          setSimulatedDate(parsed.simulatedDate);
        }
        setDataModalOpen(false);
        showToast(`${importedTasks.length} rencana kerja berhasil diimpor.`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Gagal membaca berkas JSON.",
          "error"
        );
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleResetSeed = () => {
    TaskRepository.resetAll(SEED_TASKS, DEFAULT_DEPARTMENTS);
    setProjectConfig(DEFAULT_PROJECT_CONFIG);
    setDepartments(DEFAULT_DEPARTMENTS);
    setTasks(SEED_TASKS);
    setSimulatedDate(DEFAULT_SIMULATED_DATE);
    setActiveScope("ALL");
    setPhaseFilter("ALL");
    setDataModalOpen(false);
    showToast("Data simulasi dimuat ulang.");
  };

  const handleClearAllTasks = (resetDepartments: boolean) => {
    TaskRepository.clearAllTasks(resetDepartments, DEFAULT_DEPARTMENTS);
    setTasks([]);
    if (resetDepartments) {
      setDepartments(DEFAULT_DEPARTMENTS);
    }
    setActiveScope("ALL");
    setPhaseFilter("ALL");
    setDataModalOpen(false);
    showToast("Seluruh data rencana kerja telah dikosongkan.");
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "dashboard", label: "Ringkasan Eksekutif", icon: LayoutDashboard },
    { id: "tracker", label: "Rencana Kerja", icon: ListTodo },
    {
      id: "ai",
      label: "Analisis & Pengingat",
      icon: BellRing,
      badge: totalAlerts > 0 ? totalAlerts : undefined,
    },
    { id: "settings", label: "Konfigurasi Proyek", icon: Settings },
    { id: "guide", label: "Panduan Sistem", icon: HelpCircle },
  ];

  const viewTitle =
    activeView === "dashboard"
      ? "Ringkasan Eksekutif"
      : activeView === "tracker"
      ? trackerMode === "gantt"
        ? "Timeline & Gantt"
        : "Daftar Rencana Kerja"
      : activeView === "ai"
      ? "Analisis & Pengingat"
      : activeView === "settings"
      ? "Konfigurasi Proyek"
      : "Panduan Sistem";

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between gap-2">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 truncate">
          {projectConfig.projectTitle}
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 shrink-0"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Go-Live Countdown & Project Calendar Progress */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
        <div className="text-xs font-medium text-slate-500 truncate">
          Target Go-Live: {formatDateIndo(projectConfig.goLiveDate, true)}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {daysToGoLive}
          </span>
          <span className="text-xs font-medium text-slate-600">
            hari tersisa
          </span>
        </div>
        <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
          {remainingWorkdays} hari kerja · PIC: {projectConfig.projectLead}
        </div>
        <div className="mt-2.5 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            style={{ width: `${periodElapsedPct}%` }}
            className="h-full bg-blue-600 transition-all duration-300"
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
          <span>{formatDateIndo(projectConfig.startDate)}</span>
          <span>
            Hari {elapsedDays}/{totalPeriodDays}
          </span>
          <span>{formatDateIndo(projectConfig.endDate)}</span>
        </div>
      </div>

      {/* Navigation */}
      <nav
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
        aria-label="Navigasi Utama"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-blue-600" : "text-slate-400"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 tabular-nums shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Utilities */}
      <div className="px-3 py-4 border-t border-slate-200 space-y-1.5 bg-slate-50/50">
        <button
          type="button"
          onClick={() => {
            setDeptModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Kelola Divisi</span>
          </span>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {departments.length}
          </span>
        </button>

        <button
          type="button"
          onClick={handleExportCSV}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Unduh CSV</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setDataModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <Database className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>Cadangan & Reset Data</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportJSON}
          className="hidden"
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
                aria-label="Buka navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{projectConfig.programPeriodLabel}</span>
                  <span aria-hidden="true">/</span>
                  <span className="truncate font-medium text-slate-700">
                    {activeScope === "ALL" ? "Semua Departemen" : activeScope}
                  </span>
                </div>
                <h1 className="text-lg font-bold text-slate-900 truncate">
                  {viewTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                <Calendar
                  className="w-3.5 h-3.5 text-blue-600 shrink-0"
                  aria-hidden="true"
                />
                <input
                  id="sim-date-picker"
                  type="date"
                  min={projectConfig.startDate}
                  max={projectConfig.endDate}
                  value={simulatedDate}
                  aria-label="Tanggal Acuan Simulasi"
                  title="Tanggal Acuan Simulasi"
                  onChange={(e) => {
                    if (e.target.value) setSimulatedDate(e.target.value);
                  }}
                  className="text-xs font-mono font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                <UserCheck
                  className="w-3.5 h-3.5 text-blue-600 shrink-0"
                  aria-hidden="true"
                />
                <select
                  id="role-dept-select"
                  value={activeScope}
                  aria-label="Akses Departemen"
                  onChange={(e) => setActiveScope(e.target.value as RoleScope)}
                  className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer max-w-[165px] truncate"
                >
                  <option value="ALL">Semua Departemen</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setActiveView("settings")}
                title="Konfigurasi Proyek"
                aria-label="Konfigurasi Proyek"
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  activeView === "settings"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pengaturan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingTask(null);
                  setTaskFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Rencana</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeView === "dashboard" && (
            <ExecutiveDashboard
              metrics={metrics}
              activeScope={activeScope}
              simulatedDate={simulatedDate}
              projectConfig={projectConfig}
              onSelectDepartment={(dept: Department) => setActiveScope(dept)}
              onSelectPhase={(phase: PmbokPhase) => {
                setPhaseFilter(phase);
                setTrackerMode("table");
                setActiveView("tracker");
              }}
              onOpenUpdateModal={(task) => setUpdatingTask(task)}
              onNavigateView={(v) => setActiveView(v)}
            />
          )}

          {activeView === "tracker" &&
            (trackerMode === "table" ? (
              <ActionPlanTracker
                tasks={tasks}
                departments={departments}
                activeScope={activeScope}
                simulatedDate={simulatedDate}
                projectConfig={projectConfig}
                initialPhaseFilter={phaseFilter}
                onClearInitialPhaseFilter={() => setPhaseFilter("ALL")}
                onOpenAddModal={() => {
                  setEditingTask(null);
                  setTaskFormOpen(true);
                }}
                onOpenEditModal={(task) => {
                  setEditingTask(task);
                  setTaskFormOpen(true);
                }}
                onOpenUpdateModal={(task) => setUpdatingTask(task)}
                onQuickProgressChange={handleQuickProgressChange}
                onDeleteTask={handleDeleteTask}
                onSwitchToTimeline={() => setTrackerMode("gantt")}
              />
            ) : (
              <TimelineGantt
                tasks={tasks}
                departments={departments}
                activeScope={activeScope}
                simulatedDate={simulatedDate}
                projectConfig={projectConfig}
                onOpenUpdateModal={(task) => setUpdatingTask(task)}
                onOpenAddModal={() => {
                  setEditingTask(null);
                  setTaskFormOpen(true);
                }}
                onSwitchToTable={() => setTrackerMode("table")}
              />
            ))}

          {activeView === "ai" && (
            <AiMonitoringPanel
              tasks={tasks}
              activeScope={activeScope}
              simulatedDate={simulatedDate}
              projectConfig={projectConfig}
              onOpenUpdateModal={(task) => setUpdatingTask(task)}
            />
          )}

          {activeView === "settings" && (
            <ProjectSettings
              config={projectConfig}
              departmentsCount={departments.length}
              tasksCount={tasks.length}
              onSaveConfig={handleSaveProjectConfig}
              onResetConfig={handleResetProjectConfig}
              onOpenDeptManager={() => setDeptModalOpen(true)}
              onOpenDataModal={() => setDataModalOpen(true)}
            />
          )}

          {activeView === "guide" && (
            <UserGuide
              onOpenAddTask={() => {
                setEditingTask(null);
                setTaskFormOpen(true);
              }}
              onOpenDeptManager={() => setDeptModalOpen(true)}
              onOpenResetModal={() => setDataModalOpen(true)}
              onGoToView={(v) => setActiveView(v)}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-xs font-medium ${
            toast.tone === "error"
              ? "bg-red-50 text-red-800 border-red-200"
              : "bg-slate-900 text-white border-slate-800"
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              toast.tone === "error" ? "text-red-600" : "text-emerald-400"
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}

      <UpdateProgressModal
        task={updatingTask}
        simulatedDate={simulatedDate}
        onClose={() => setUpdatingTask(null)}
        onSave={handleSaveProgress}
      />

      <TaskFormModal
        isOpen={taskFormOpen}
        editingTask={editingTask}
        departments={departments}
        defaultDepartment={
          activeScope === "ALL" ? departments[0] || "Operation" : activeScope
        }
        projectConfig={projectConfig}
        onQuickAddDepartment={handleAddDepartment}
        onClose={() => {
          setTaskFormOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleSubmitTaskForm}
      />

      <DepartmentModal
        isOpen={deptModalOpen}
        departments={departments}
        tasks={tasks}
        onClose={() => setDeptModalOpen(false)}
        onAddDepartment={handleAddDepartment}
        onRemoveDepartment={handleRemoveDepartment}
      />

      <DataManagementModal
        isOpen={dataModalOpen}
        totalTasks={tasks.length}
        onClose={() => setDataModalOpen(false)}
        onExportCSV={handleExportCSV}
        onExportJSON={handleExportJSON}
        onImportClick={() => fileInputRef.current?.click()}
        onClearAll={handleClearAllTasks}
        onRestoreSeed={handleResetSeed}
      />
    </div>
  );
}
