import { useState } from "react";
import { AlertTriangle, CalendarRange, Table2 } from "lucide-react";
import {
  ALL_TEAM_DEPARTMENT,
  ActionTask,
  PMBOK_PHASES,
  ProjectConfig,
  RoleScope,
  STATUS_COLORS,
  isTaskRelatedToDepartment,
} from "../types/actionPlan";
import {
  buildGanttHeaderSegments,
  diffDays,
  formatDateIndo,
  getEffectiveTaskFlag,
} from "../utils/trackerAnalytics";
import { detectCrossDepartmentBottlenecks } from "../utils/taskDependencies";

interface TimelineGanttProps {
  tasks: ActionTask[];
  departments: string[];
  activeScope: RoleScope;
  simulatedDate: string;
  projectConfig: ProjectConfig;
  onOpenUpdateModal: (task: ActionTask) => void;
  onOpenAddModal: () => void;
  hasActiveProject?: boolean;
  onSwitchToTable: () => void;
}

export function TimelineGantt({
  tasks,
  departments,
  activeScope,
  simulatedDate,
  projectConfig,
  onOpenUpdateModal,
  onOpenAddModal,
  hasActiveProject = true,
  onSwitchToTable,
}: TimelineGanttProps) {
  const [groupBy, setGroupBy] = useState<"department" | "phase">("department");

  const bottleneckByTaskId = new Map(
    detectCrossDepartmentBottlenecks(tasks, simulatedDate).map((b) => [
      b.blockerTask.id,
      b,
    ])
  );

  const hasAllTeamTasks = tasks.some((t) => t.department === ALL_TEAM_DEPARTMENT);
  const groupsToRender =
    groupBy === "phase"
      ? PMBOK_PHASES
      : activeScope === "ALL"
      ? hasAllTeamTasks && !departments.includes(ALL_TEAM_DEPARTMENT)
        ? [...departments, ALL_TEAM_DEPARTMENT]
        : departments
      : [activeScope];

  const totalDays = Math.max(
    1,
    diffDays(projectConfig.startDate, projectConfig.endDate) + 1
  );

  const headerSegments = buildGanttHeaderSegments(
    projectConfig.startDate,
    projectConfig.endDate
  );

  const simOffsetDays = Math.min(
    totalDays - 1,
    Math.max(0, diffDays(projectConfig.startDate, simulatedDate))
  );
  const simLeftPct = ((simOffsetDays + 0.5) / totalDays) * 100;

  let cumulativePct = 0;
  const dividerPositions = headerSegments.slice(0, -1).map((seg) => {
    cumulativePct += seg.widthPct;
    return cumulativePct;
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Timeline ({formatDateIndo(projectConfig.startDate, true)} –{" "}
            {formatDateIndo(projectConfig.endDate, true)})
          </h2>
          <span className="font-mono text-xs font-semibold text-blue-700">
            Acuan: {formatDateIndo(simulatedDate, true)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setGroupBy("department")}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                groupBy === "department"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Per Departemen
            </button>
            <button
              type="button"
              onClick={() => setGroupBy("phase")}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                groupBy === "phase"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Per Fase Proyek
            </button>
          </div>

          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={onSwitchToTable}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tabel</span>
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-slate-900 rounded-md shadow-xs whitespace-nowrap shrink-0"
            >
              <CalendarRange className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              <span>Timeline Gantt</span>
            </button>
          </div>
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-x-auto">
        <div className="min-w-[960px]">
          <div className="grid grid-cols-12 border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-700">
            <div className="col-span-4 px-4 py-3 border-r border-slate-200">
              {groupBy === "phase"
                ? "Fase Proyek & Rencana Kerja"
                : "Departemen & Rencana Kerja"}
            </div>
            <div className="col-span-8 flex relative">
              {headerSegments.map((seg, idx) => (
                <div
                  key={seg.key}
                  style={{ width: `${seg.widthPct}%` }}
                  className={`px-2 py-3 flex items-center justify-between gap-1 overflow-hidden ${
                    idx < headerSegments.length - 1 ? "border-r border-slate-200" : ""
                  }`}
                >
                  <span className="truncate text-[11px]">{seg.label}</span>
                  {seg.rangeLabel && (
                    <span className="font-mono text-[10px] font-normal text-slate-400 whitespace-nowrap shrink-0">
                      {seg.rangeLabel}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {groupsToRender.map((groupName) => {
              const groupTasks = tasks
                .filter((t) => {
                  if (activeScope !== "ALL" && !isTaskRelatedToDepartment(t, activeScope)) {
                    return false;
                  }
                  return groupBy === "phase"
                    ? t.phase === groupName
                    : activeScope === "ALL"
                    ? t.department === groupName
                    : isTaskRelatedToDepartment(t, groupName);
                })
                .sort((a, b) => a.startDate.localeCompare(b.startDate));

              return (
                <div key={groupName}>
                  <div className="grid grid-cols-12 bg-slate-50/50 border-b border-slate-100">
                    <div className="col-span-4 px-4 py-2 text-xs font-bold text-slate-800 border-r border-slate-200 flex items-center justify-between">
                      <span>{groupName}</span>
                      <span className="font-mono font-normal text-slate-500 tabular-nums">
                        {groupTasks.length}
                      </span>
                    </div>
                    <div className="col-span-8 relative">
                      {dividerPositions.map((left) => (
                        <div
                          key={left}
                          style={{ left: `${left}%` }}
                          className="absolute inset-y-0 w-px bg-slate-200"
                        />
                      ))}
                      <div
                        style={{ left: `${simLeftPct}%` }}
                        className="absolute inset-y-0 w-0.5 bg-blue-600/75 z-10"
                      />
                    </div>
                  </div>

                  {groupTasks.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400 flex items-center justify-between">
                      <span>Tidak ada rencana kerja.</span>
                      <button
                        type="button"
                        disabled={!hasActiveProject}
                        title={
                          !hasActiveProject
                            ? "Buat proyek utama terlebih dahulu melalui Mulai Project Baru"
                            : undefined
                        }
                        onClick={onOpenAddModal}
                        className="text-xs font-medium text-blue-600 hover:underline disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
                      >
                        + Tambah Rencana
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {groupTasks.map((task) => {
                        const clampedStart =
                          task.startDate < projectConfig.startDate
                            ? projectConfig.startDate
                            : task.startDate > projectConfig.endDate
                            ? projectConfig.endDate
                            : task.startDate;
                        const clampedEnd =
                          task.deadline > projectConfig.endDate
                            ? projectConfig.endDate
                            : task.deadline < projectConfig.startDate
                            ? projectConfig.startDate
                            : task.deadline;
                        const startOffset = Math.max(
                          0,
                          diffDays(projectConfig.startDate, clampedStart)
                        );
                        const durationDays = Math.max(
                          1,
                          diffDays(clampedStart, clampedEnd) + 1
                        );
                        const leftPct = (startOffset / totalDays) * 100;
                        const widthPct = Math.min(
                          100 - leftPct,
                          (durationDays / totalDays) * 100
                        );
                        const cfg = STATUS_COLORS[task.status];
                        const flag = getEffectiveTaskFlag(
                          task,
                          simulatedDate,
                          projectConfig
                        );

                        return (
                          <div
                            key={task.id}
                            className="grid grid-cols-12 items-center hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="col-span-4 px-4 py-2.5 border-r border-slate-200 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-slate-900 truncate">
                                  {task.title}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {bottleneckByTaskId.has(task.id) && (
                                    <span
                                      title={`Menahan divisi: ${bottleneckByTaskId.get(task.id)!.impactedDepartments.join(", ")}`}
                                      className="px-1.5 py-0.5 text-[9px] font-bold bg-red-50 text-red-700 border border-red-200 rounded whitespace-nowrap"
                                    >
                                      Menahan {bottleneckByTaskId.get(task.id)!.impactedDepartments.length} divisi
                                    </span>
                                  )}
                                  {task.blockerNote && (
                                    <AlertTriangle
                                      className="w-3.5 h-3.5 text-red-600 shrink-0"
                                      aria-label="Terdapat kendala"
                                    />
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                                <span className="font-mono text-slate-600">
                                  {task.id}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">
                                  {groupBy === "phase"
                                    ? task.department
                                    : task.phase}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {formatDateIndo(task.startDate)}–{formatDateIndo(task.deadline)}
                                </span>
                              </div>
                            </div>

                            <div className="col-span-8 h-full py-2.5 relative flex items-center">
                              {dividerPositions.map((left) => (
                                <div
                                  key={left}
                                  style={{ left: `${left}%` }}
                                  className="absolute inset-y-0 w-px bg-slate-100 pointer-events-none"
                                />
                              ))}
                              <div
                                style={{ left: `${simLeftPct}%` }}
                                className="absolute inset-y-0 w-0.5 bg-blue-600/75 z-10 pointer-events-none"
                              />

                              <div className="relative w-full h-7">
                                {task.baselineDeadline &&
                                  task.baselineDeadline !== task.deadline && (() => {
                                    const bStart = task.baselineStartDate || task.startDate;
                                    const cBStart =
                                      bStart < projectConfig.startDate
                                        ? projectConfig.startDate
                                        : bStart > projectConfig.endDate
                                        ? projectConfig.endDate
                                        : bStart;
                                    const cBEnd =
                                      task.baselineDeadline > projectConfig.endDate
                                        ? projectConfig.endDate
                                        : task.baselineDeadline < projectConfig.startDate
                                        ? projectConfig.startDate
                                        : task.baselineDeadline;
                                    const bLeft =
                                      (Math.max(0, diffDays(projectConfig.startDate, cBStart)) /
                                        totalDays) *
                                      100;
                                    const bWidth =
                                      (Math.max(1, diffDays(cBStart, cBEnd) + 1) / totalDays) * 100;
                                    return (
                                      <div
                                        style={{
                                          left: `${bLeft}%`,
                                          width: `${Math.min(100 - bLeft, Math.max(bWidth, 2))}%`,
                                        }}
                                        title={`Baseline: ${formatDateIndo(bStart, true)} – ${formatDateIndo(task.baselineDeadline, true)}`}
                                        className="absolute bottom-0 h-1 rounded-full bg-slate-400/60 z-10 pointer-events-none"
                                      />
                                    );
                                  })()}
                                <button
                                  type="button"
                                  onClick={() => onOpenUpdateModal(task)}
                                  style={{
                                    left: `${leftPct}%`,
                                    width: `${Math.min(100 - leftPct, Math.max(widthPct, 3))}%`,
                                  }}
                                  title={`${task.title} (${task.progress}% · ${task.status})`}
                                  className="absolute inset-y-0 rounded-md border border-slate-300/80 bg-slate-100 overflow-hidden text-left group focus:outline-none focus:ring-2 focus:ring-blue-500/40 z-20 transition-transform hover:scale-[1.01]"
                                >
                                  <div
                                    style={{
                                      width: `${task.progress}%`,
                                      backgroundColor: cfg.hex,
                                    }}
                                    className="h-full transition-all duration-300"
                                  />
                                  <div className="absolute inset-0 px-2 flex items-center justify-between text-[11px] font-mono font-semibold">
                                    <span
                                      className={`truncate ${
                                        task.progress > 35
                                          ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                                          : "text-slate-800"
                                      }`}
                                    >
                                      {task.progress}%
                                    </span>
                                    {flag && widthPct > 14 && (
                                      <span className="text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-white/90 text-slate-800 truncate ml-1">
                                        {flag.label}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
