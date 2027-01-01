import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  Check,
  Edit3,
  Eye,
  Filter,
  Flag,
  Link2,
  Lock,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
} from "lucide-react";
import {
  ALL_TEAM_DEPARTMENT,
  APPROVAL_STATUS_LABELS,
  ActionTask,
  Department,
  PMBOK_PHASES,
  PRIORITY_OPTIONS,
  PmbokPhase,
  ProjectConfig,
  RoleScope,
  TaskApprovalStatus,
  TaskPriority,
  TaskStatus,
  isTaskRelatedToDepartment,
} from "../types/actionPlan";
import {
  buildProjectMonthSpans,
  formatDateIndo,
  getBaselineVarianceDays,
  getEffectiveTaskFlag,
  getYearMonth,
} from "../utils/trackerAnalytics";
import { PriorityText, StatusIndicator } from "./StatusBadge";
import { formatDependencyBadge } from "../utils/taskDependencies";

interface ActionPlanTrackerProps {
  tasks: ActionTask[];
  departments: string[];
  activeScope: RoleScope;
  simulatedDate: string;
  projectConfig: ProjectConfig;
  initialPhaseFilter: PmbokPhase | "ALL";
  onClearInitialPhaseFilter: () => void;
  onOpenAddModal: () => void;
  onOpenEditModal: (task: ActionTask) => void;
  onOpenUpdateModal: (task: ActionTask) => void;
  onQuickProgressChange: (taskId: string, progress: number) => void;
  onDeleteTask: (taskId: string) => void;
  onLockBaseline?: () => void;
  canManageTasks?: boolean;
  isLeader?: boolean;
  lockedDepartment?: string;
  hasActiveProject?: boolean;
  onApproveTask?: (
    taskId: string,
    decision: "approved" | "revision_requested" | "pending_approval",
    note?: string
  ) => void;
  onOpenInterventionModal?: (task: ActionTask) => void;
  onSwitchToTimeline: () => void;
}

export function ActionPlanTracker({
  tasks,
  departments,
  activeScope,
  simulatedDate,
  projectConfig,
  initialPhaseFilter,
  onClearInitialPhaseFilter,
  onOpenAddModal,
  onOpenEditModal,
  onOpenUpdateModal,
  onQuickProgressChange,
  onDeleteTask,
  onLockBaseline,
  canManageTasks = true,
  isLeader = false,
  lockedDepartment = "",
  hasActiveProject = true,
  onApproveTask,
  onOpenInterventionModal,
  onSwitchToTimeline,
}: ActionPlanTrackerProps) {
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState<Department | "ALL">("ALL");
  const [phaseFilter, setPhaseFilter] = useState<PmbokPhase | "ALL">(
    initialPhaseFilter
  );
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "ALL">("ALL");
  const [approvalFilter, setApprovalFilter] = useState<TaskApprovalStatus | "ALL">("ALL");
  const [revisionTaskId, setRevisionTaskId] = useState<string | null>(null);
  const [revisionNoteDraft, setRevisionNoteDraft] = useState("");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "ALL">("ALL");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showOtherDeptsReadOnly, setShowOtherDeptsReadOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"deadline" | "progress_asc" | "progress_desc" | "priority">("deadline");

  const priorityRank: Record<TaskPriority, number> = {
    Kritis: 0,
    Tinggi: 1,
    Sedang: 2,
    Rendah: 3,
  };

  const pendingApprovalCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (t.approvalStatus || "approved") === "pending_approval" ||
          t.approvalStatus === "draft"
      ).length,
    [tasks]
  );

  const hasActiveFilters =
    search.trim() !== "" ||
    deptFilter !== "ALL" ||
    phaseFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    approvalFilter !== "ALL" ||
    monthFilter !== "ALL" ||
    priorityFilter !== "ALL";

  useEffect(() => {
    setPhaseFilter(initialPhaseFilter);
  }, [initialPhaseFilter]);

  const monthOptions = useMemo(
    () => buildProjectMonthSpans(projectConfig.startDate, projectConfig.endDate),
    [projectConfig.startDate, projectConfig.endDate]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();

    return tasks
      .filter((task) => {
        if (activeScope !== "ALL" && !showOtherDeptsReadOnly) {
          if (!isTaskRelatedToDepartment(task, activeScope)) return false;
        }
        if (activeScope === "ALL" && deptFilter !== "ALL") {
          if (!isTaskRelatedToDepartment(task, deptFilter)) return false;
        }
        if (phaseFilter !== "ALL" && task.phase !== phaseFilter) {
          return false;
        }
        if (monthFilter !== "ALL") {
          const startYm = getYearMonth(task.startDate);
          const endYm = getYearMonth(task.deadline);
          if (startYm !== monthFilter && endYm !== monthFilter) return false;
        }
        if (statusFilter !== "ALL" && task.status !== statusFilter) {
          return false;
        }
        if (approvalFilter !== "ALL" && (task.approvalStatus || "approved") !== approvalFilter) {
          return false;
        }
        if (priorityFilter !== "ALL" && task.priority !== priorityFilter) {
          return false;
        }
        if (q) {
          const hay =
            `${task.id} ${task.title} ${task.phase} ${task.pic} ${task.department} ${(task.involvedDepartments || []).join(" ")} ${task.lastUpdateNote} ${task.blockerNote || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (activeScope !== "ALL") {
          const aMatch = a.department === activeScope ? 0 : 1;
          const bMatch = b.department === activeScope ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
        }
        if (sortBy === "progress_asc") return a.progress - b.progress;
        if (sortBy === "progress_desc") return b.progress - a.progress;
        if (sortBy === "priority") {
          const pDiff = priorityRank[a.priority] - priorityRank[b.priority];
          if (pDiff !== 0) return pDiff;
        }
        return a.deadline.localeCompare(b.deadline);
      });
  }, [
    tasks,
    activeScope,
    showOtherDeptsReadOnly,
    deptFilter,
    phaseFilter,
    monthFilter,
    statusFilter,
    approvalFilter,
    priorityFilter,
    search,
    sortBy,
  ]);

  const resetFilters = () => {
    setSearch("");
    setDeptFilter("ALL");
    setPhaseFilter("ALL");
    onClearInitialPhaseFilter();
    setMonthFilter("ALL");
    setStatusFilter("ALL");
    setApprovalFilter("ALL");
    setPriorityFilter("ALL");
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              {activeScope !== "ALL"
                ? `Rencana Kerja — ${activeScope}`
                : `Rencana Kerja (${projectConfig.programPeriodLabel})`}
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {filteredTasks.length} item
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pendingApprovalCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setApprovalFilter((prev) =>
                    prev === "pending_approval" ? "ALL" : "pending_approval"
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  approvalFilter === "pending_approval"
                    ? "bg-amber-600 text-white border-amber-600"
                    : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                }`}
              >
                <span>Menunggu Review ({pendingApprovalCount})</span>
              </button>
            )}
            {canManageTasks && onLockBaseline && tasks.length > 0 && (
              <button
                type="button"
                onClick={onLockBaseline}
                title="Simpan jadwal saat ini sebagai acuan baseline"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>Kunci Baseline</span>
              </button>
            )}
            <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-slate-900 rounded-md shadow-xs whitespace-nowrap shrink-0"
              >
                <Table2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <span>Tabel</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToTimeline}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarRange className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Timeline Gantt</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex-1 min-w-[200px] relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari rencana kerja, fase, PIC, atau kendala..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
            />
          </div>

          <select
            value={phaseFilter}
            onChange={(e) => {
              const val = e.target.value as PmbokPhase | "ALL";
              setPhaseFilter(val);
              if (val === "ALL") onClearInitialPhaseFilter();
            }}
            aria-label="Filter Fase Proyek"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Fase</option>
            {PMBOK_PHASES.map((phase, idx) => (
              <option key={phase} value={phase}>
                0{idx + 1}. {phase}
              </option>
            ))}
          </select>

          {activeScope === "ALL" ? (
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value as Department | "ALL")}
              aria-label="Filter Departemen"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Departemen</option>
              {tasks.some((t) => t.department === ALL_TEAM_DEPARTMENT) && (
                <option value={ALL_TEAM_DEPARTMENT}>All Team (Seluruh Divisi)</option>
              )}
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={() => setShowOtherDeptsReadOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                showOtherDeptsReadOnly
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {showOtherDeptsReadOnly ? "Sembunyikan Dept Lain" : "Tampilkan Dept Lain"}
              </span>
            </button>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TaskStatus | "ALL")}
            aria-label="Filter Status"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Status</option>
            <option value="Completed">Selesai</option>
            <option value="In Progress">Sedang Berjalan</option>
            <option value="At Risk">Berisiko / Tertunda</option>
            <option value="Overdue">Terlambat / Terkendala</option>
            <option value="Not Started">Belum Mulai</option>
          </select>

          <select
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value as TaskApprovalStatus | "ALL")}
            aria-label="Filter Persetujuan"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Persetujuan</option>
            <option value="pending_approval">Menunggu Review</option>
            <option value="revision_requested">Perlu Revisi</option>
            <option value="draft">Draft</option>
            <option value="approved">Disetujui</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as "deadline" | "progress_asc" | "progress_desc" | "priority"
              )
            }
            aria-label="Urutkan Rencana Kerja"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="deadline">Urut: Tenggat Terdekat</option>
            <option value="priority">Urut: Prioritas Tertinggi</option>
            <option value="progress_asc">Urut: Progres Terendah</option>
            <option value="progress_desc">Urut: Progres Tertinggi</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showAdvancedFilters || monthFilter !== "ALL" || priorityFilter !== "ALL"
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Filter Lanjutan</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100/70 transition-colors whitespace-nowrap"
            >
              Reset Filter
            </button>
          )}
        </div>

        {showAdvancedFilters && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter Bulan"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Bulan Proyek</option>
              {monthOptions.map((m) => (
                <option key={m.ym} value={m.ym}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as TaskPriority | "ALL")
              }
              aria-label="Filter Prioritas"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Prioritas</option>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            {(monthFilter !== "ALL" || priorityFilter !== "ALL" || phaseFilter !== "ALL") && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 underline"
              >
                Reset Filter
              </button>
            )}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <SlidersHorizontal className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800">
              {tasks.length === 0
                ? "Belum ada rencana kerja yang tercatat."
                : "Tidak ada data yang sesuai dengan kriteria filter."}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {tasks.length > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Reset Filter
                </button>
              )}
              <button
                type="button"
                disabled={!hasActiveProject}
                title={
                  !hasActiveProject
                    ? "Buat proyek utama terlebih dahulu melalui Mulai Project Baru"
                    : undefined
                }
                onClick={onOpenAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Rencana</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[880px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-[34%]">Rencana Kerja, Fase & PIC</th>
                  <th className="py-3 px-3 w-[16%]">Jadwal (Mulai – Selesai)</th>
                  <th className="py-3 px-3 w-[18%]">Progres</th>
                  <th className="py-3 px-3 w-[18%]">Status & Prioritas</th>
                  <th className="py-3 px-4 w-[14%] text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTasks.map((task) => {
                  const isEditable =
                    activeScope === "ALL" ||
                    task.department === activeScope ||
                    task.department === ALL_TEAM_DEPARTMENT;
                  const canManageRow =
                    canManageTasks &&
                    (!lockedDepartment || task.department === lockedDepartment);
                  const approvalState: TaskApprovalStatus =
                    task.approvalStatus || "approved";
                  const flag = getEffectiveTaskFlag(
                    task,
                    simulatedDate,
                    projectConfig
                  );

                  return (
                    <tr
                      key={task.id}
                      className={`transition-colors ${
                        isEditable
                          ? "hover:bg-slate-50/80"
                          : "bg-slate-50/40 opacity-80"
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span
                            className={`font-semibold ${
                              task.department === ALL_TEAM_DEPARTMENT
                                ? "text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded text-[11px]"
                                : "text-slate-800"
                            }`}
                          >
                            {task.department}
                          </span>
                          {task.department !== ALL_TEAM_DEPARTMENT &&
                            task.involvedDepartments &&
                            task.involvedDepartments.length > 0 && (
                              <span
                                title={`Divisi terlibat: ${task.involvedDepartments.join(", ")}`}
                                className="px-1.5 py-0.5 text-[10px] font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded"
                              >
                                +{task.involvedDepartments.length <= 2
                                  ? task.involvedDepartments.join(", ")
                                  : `${task.involvedDepartments.length} divisi`}
                              </span>
                            )}
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-700 font-medium">
                            {task.phase}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>PIC: {task.pic}</span>
                          {!isEditable && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <span aria-hidden="true">·</span>
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              <span>Baca Saja</span>
                            </span>
                          )}
                        </div>
                        <div className="font-medium text-slate-900 mt-1 leading-snug flex flex-wrap items-center gap-1.5">
                          <span>{task.title}</span>
                          {(task.weight || 1) > 1 && (
                            <span
                              title="Bobot pengaruh terhadap kesiapan proyek"
                              className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200 rounded"
                            >
                              Bobot {task.weight}x
                            </span>
                          )}
                          {approvalState !== "approved" && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                                approvalState === "pending_approval"
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : approvalState === "revision_requested"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                              }`}
                            >
                              {APPROVAL_STATUS_LABELS[approvalState]}
                            </span>
                          )}
                        </div>
                        {approvalState === "revision_requested" && task.approvalNote && (
                          <p className="mt-1 text-[11px] text-red-700 bg-red-50/70 border border-red-200/70 rounded px-2 py-0.5 inline-block">
                            Catatan Revisi: {task.approvalNote}
                          </p>
                        )}
                        {task.intervention?.active && (
                          <div
                            className={`mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[11px] px-2 py-1 rounded border ${
                              task.intervention.level === "red_flag"
                                ? "bg-red-50 text-red-800 border-red-200"
                                : "bg-amber-50 text-amber-900 border-amber-200"
                            }`}
                          >
                            <Flag className="w-3 h-3 shrink-0" />
                            <span className="font-semibold">
                              {task.intervention.level === "red_flag"
                                ? "Red Flag:"
                                : "Perhatian:"}
                            </span>
                            <span className="line-clamp-1">{task.intervention.directive}</span>
                            {task.intervention.recoveryPlan && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-100 text-blue-800 rounded">
                                Recovery Plan Ada
                              </span>
                            )}
                          </div>
                        )}
                        {(() => {
                          if (
                            !task.dependencyType ||
                            task.dependencyType === "MANUAL" ||
                            !task.predecessorId
                          ) {
                            return null;
                          }
                          const predTask = tasks.find((t) => t.id === task.predecessorId);
                          const badge = formatDependencyBadge(
                            task.dependencyType,
                            predTask ? `${predTask.id} · ${predTask.title}` : task.predecessorId,
                            task.dependencyLagDays
                          );
                          if (!badge) return null;
                          return (
                            <div className="mt-1">
                              <span
                                title={predTask ? `Predecessor: ${predTask.title}` : undefined}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 rounded max-w-full truncate"
                              >
                                <Link2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{badge}</span>
                              </span>
                            </div>
                          );
                        })()}
                        <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                          {task.lastUpdateNote}
                        </p>
                        {task.blockerNote && (
                          <p className="mt-1.5 inline-flex items-start gap-1.5 text-xs text-red-700 bg-red-50/80 border border-red-200/80 px-2 py-1 rounded">
                            <AlertTriangle
                              className="w-3.5 h-3.5 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{task.blockerNote}</span>
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top font-mono text-xs text-slate-700 tabular-nums">
                        <div>Mulai: {formatDateIndo(task.startDate, true)}</div>
                        <div className="mt-1 font-semibold text-slate-900">
                          Selesai: {formatDateIndo(task.deadline, true)}
                        </div>
                        {(() => {
                          const slip = getBaselineVarianceDays(task);
                          if (slip === 0) return null;
                          return (
                            <span
                              className={`mt-1 inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                slip > 0
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }`}
                            >
                              {slip > 0 ? `+${slip}h vs baseline` : `${slip}h vs baseline`}
                            </span>
                          );
                        })()}
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-slate-500">Realisasi</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {task.progress}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          disabled={!isEditable}
                          value={task.progress}
                          onChange={(e) =>
                            onQuickProgressChange(task.id, Number(e.target.value))
                          }
                          aria-label={`Progress ${task.title}`}
                          className={`w-full progress-slider ${
                            !isEditable ? "opacity-50 cursor-not-allowed" : ""
                          }`}
                        />
                      </td>

                      <td className="py-3.5 px-3 align-top space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusIndicator status={task.status} />
                          <PriorityText priority={task.priority} />
                        </div>
                        {flag && (
                          <div
                            className={`text-[11px] font-medium px-2 py-0.5 rounded border inline-block whitespace-nowrap ${
                              flag.tone === "red"
                                ? "bg-red-50 text-red-700 border-red-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            {flag.label}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        {isEditable ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenUpdateModal(task)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <span>Perbarui</span>
                              {(task.comments?.length || 0) > 0 && (
                                <span className="inline-flex items-center gap-0.5 px-1 rounded bg-white/20 text-[10px]">
                                  <MessageSquare className="w-2.5 h-2.5" />
                                  {task.comments?.length}
                                </span>
                              )}
                            </button>
                            {onOpenInterventionModal && (isLeader || task.intervention?.active) && (
                              <button
                                type="button"
                                onClick={() => onOpenInterventionModal(task)}
                                className={`p-1.5 rounded transition-colors cursor-pointer ${
                                  task.intervention?.active
                                    ? "text-red-600 bg-red-50 hover:bg-red-100"
                                    : "text-slate-400 hover:text-red-600 hover:bg-red-50"
                                }`}
                                title="Intervensi & Recovery Plan"
                                aria-label={`Intervensi ${task.title}`}
                              >
                                <Flag className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canManageRow && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenEditModal(task)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                                  title="Ubah Detail"
                                  aria-label={`Ubah ${task.title}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteId === task.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteTask(task.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 rounded hover:bg-red-700"
                                    >
                                      Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-1.5 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(task.id)}
                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                    title="Hapus"
                                    aria-label={`Hapus ${task.title}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Terkunci
                          </span>
                        )}
                        {onApproveTask && (
                          <div className="mt-1.5 flex flex-wrap justify-end gap-1">
                            {isLeader &&
                              (approvalState === "pending_approval" ||
                                approvalState === "draft") && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onApproveTask(task.id, "approved")}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRevisionTaskId(task.id);
                                      setRevisionNoteDraft("");
                                    }}
                                    className="px-2 py-0.5 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 cursor-pointer"
                                  >
                                    Minta Revisi
                                  </button>
                                </>
                              )}
                            {!isLeader &&
                              canManageRow &&
                              (approvalState === "draft" ||
                                approvalState === "revision_requested") && (
                                <button
                                  type="button"
                                  onClick={() => onApproveTask(task.id, "pending_approval")}
                                  className="px-2 py-0.5 text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                                >
                                  Ajukan Review
                                </button>
                              )}
                          </div>
                        )}
                        {revisionTaskId === task.id && onApproveTask && (
                          <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-left space-y-1.5">
                            <input
                              type="text"
                              value={revisionNoteDraft}
                              onChange={(e) => setRevisionNoteDraft(e.target.value)}
                              placeholder="Alasan / arahan revisi..."
                              className="w-full h-7 px-2 text-[11px] bg-white border border-amber-300 rounded"
                            />
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setRevisionTaskId(null)}
                                className="px-2 py-0.5 text-[10px] text-slate-600 cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onApproveTask(
                                    task.id,
                                    "revision_requested",
                                    revisionNoteDraft.trim() || "Mohon tinjau kembali target dan jadwal."
                                  );
                                  setRevisionTaskId(null);
                                  setRevisionNoteDraft("");
                                }}
                                className="px-2 py-0.5 text-[10px] font-semibold text-white bg-amber-600 rounded hover:bg-amber-700 cursor-pointer"
                              >
                                Kirim Revisi
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
