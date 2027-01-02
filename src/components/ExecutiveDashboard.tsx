import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  MessageSquare,
  TrendingUp,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ActionTask,
  Department,
  PmbokPhase,
  ProjectConfig,
  ProjectKpi,
  RoleScope,
  isTaskRelatedToDepartment,
} from "../types/actionPlan";
import { KpiAlignmentPanel } from "./KpiAlignmentPanel";
import { detectCrossDepartmentBottlenecks } from "../utils/taskDependencies";
import {
  DashboardMetrics,
  computeDiagnostics,
  computeProjectConclusion,
  diffDays,
  formatDateIndo,
  getBaselineVarianceDays,
  getEffectiveTaskFlag,
  getEffectiveTaskStatus,
} from "../utils/trackerAnalytics";
import { PriorityText, StatusIndicator } from "./StatusBadge";
import { useLanguage } from "../i18n/LanguageContext";

interface ExecutiveDashboardProps {
  metrics: DashboardMetrics;
  tasks: ActionTask[];
  departments?: string[];
  activeScope: RoleScope;
  simulatedDate: string;
  projectConfig: ProjectConfig;
  teamMembersCount?: number;
  canManageSharedKpi?: boolean;
  editableKpiDepartment?: string;
  onUpdateSharedGoal?: (goal: string) => void;
  onSaveKpis?: (kpis: ProjectKpi[]) => void;
  onOpenInterventionModal?: (task: ActionTask) => void;
  onSelectDepartment: (dept: Department) => void;
  onSelectPhase: (phase: PmbokPhase) => void;
  onOpenUpdateModal: (task: ActionTask) => void;
  onNavigateView: (view: "tracker" | "ai" | "members") => void;
}

interface DrilldownFilter {
  title: string;
  subtitle: string;
  predicate: (t: ActionTask) => boolean;
}

export function ExecutiveDashboard({
  metrics,
  tasks,
  departments = [],
  activeScope,
  simulatedDate,
  projectConfig,
  teamMembersCount = 0,
  canManageSharedKpi = false,
  editableKpiDepartment = "",
  onUpdateSharedGoal,
  onSaveKpis,
  onOpenInterventionModal,
  onSelectDepartment,
  onSelectPhase,
  onOpenUpdateModal,
  onNavigateView,
}: ExecutiveDashboardProps) {
  const { lang, t } = useLanguage();
  const [chartTab, setChartTab] = useState<"dept" | "trend">("dept");
  const [drilldown, setDrilldown] = useState<DrilldownFilter | null>(null);
  const [setupStripDismissed, setSetupStripDismissed] = useState(false);

  const scopedTasks = useMemo(
    () =>
      activeScope === "ALL"
        ? tasks
        : tasks.filter((t) => isTaskRelatedToDepartment(t, activeScope)),
    [tasks, activeScope]
  );

  const diagnostics = useMemo(
    () => computeDiagnostics(scopedTasks, simulatedDate, projectConfig),
    [scopedTasks, simulatedDate, projectConfig]
  );

  const conclusion = useMemo(
    () =>
      computeProjectConclusion(
        metrics,
        diagnostics,
        scopedTasks,
        projectConfig,
        simulatedDate
      ),
    [metrics, diagnostics, scopedTasks, projectConfig, simulatedDate]
  );

  const drilldownTasks = useMemo(
    () => (drilldown ? scopedTasks.filter(drilldown.predicate) : []),
    [drilldown, scopedTasks]
  );

  const bottlenecks = useMemo(
    () => detectCrossDepartmentBottlenecks(tasks, simulatedDate),
    [tasks, simulatedDate]
  );

  const paceDelta = metrics.readinessPct - metrics.expectedPacePct;
  const paceTone =
    paceDelta >= 0
      ? "text-emerald-700"
      : paceDelta >= -10
      ? "text-amber-700"
      : "text-red-700";

  const needsAttentionCount = metrics.atRiskCount + metrics.overdueCount;

  const statusDisplayName = (status: string, fallback: string) =>
    lang === "en"
      ? status === "Completed"
        ? "Completed"
        : status === "In Progress"
        ? "In Progress"
        : status === "At Risk"
        ? "At Risk"
        : status === "Overdue"
        ? "Overdue"
        : status === "Not Started"
        ? "Not Started"
        : fallback
      : fallback;

  const localizedStatusDistribution = useMemo(
    () =>
      metrics.statusDistribution.map((item) => ({
        ...item,
        displayName: statusDisplayName(item.status, item.name),
      })),
    [metrics.statusDistribution, lang]
  );

  const kpiCards = [
    {
      label: t("Tingkat Kesiapan", "Readiness Rate"),
      value: `${metrics.readinessPct}%`,
      sub: `${t("Target", "Target")}: ${metrics.expectedPacePct}% (${paceDelta >= 0 ? "+" : ""}${paceDelta}%)`,
      subClass: paceTone,
      icon: TrendingUp,
      accent: "text-blue-600",
      onClick: () =>
        setDrilldown({
          title: t("Semua Rencana Kerja Aktif", "All Active Action Plans"),
          subtitle: `${t("Kesiapan", "Readiness")} ${metrics.readinessPct}% vs ${t("target", "target")} ${metrics.expectedPacePct}%`,
          predicate: () => true,
        }),
    },
    {
      label: t("Rencana Selesai", "Completed Plans"),
      value: `${metrics.completedCount}/${metrics.totalTasks}`,
      sub:
        metrics.totalTasks > 0
          ? `${Math.round((metrics.completedCount / metrics.totalTasks) * 100)}% ${t("terealisasi", "completed")}`
          : t("0 data", "0 items"),
      subClass: "text-emerald-700",
      icon: CheckCircle2,
      accent: "text-emerald-600",
      onClick: () =>
        setDrilldown({
          title: t("Rencana Kerja Selesai", "Completed Action Plans"),
          subtitle: `${metrics.completedCount} ${t("aktivitas telah mencapai 100%", "task(s) reached 100%")}`,
          predicate: (t) =>
            getEffectiveTaskStatus(t, simulatedDate, projectConfig) === "Completed",
        }),
    },
    {
      label: t("Dalam Pelaksanaan", "In Execution"),
      value: String(metrics.inProgressCount),
      sub: `${t("Belum mulai", "Not started")}: ${metrics.notStartedCount}`,
      subClass: "text-slate-500",
      icon: Clock,
      accent: "text-blue-600",
      onClick: () =>
        setDrilldown({
          title: t("Sedang Berjalan & Belum Mulai", "In Progress & Not Started"),
          subtitle: `${metrics.inProgressCount} ${t("berjalan", "in progress")} · ${metrics.notStartedCount} ${t("belum mulai", "not started")}`,
          predicate: (t) => {
            const eff = getEffectiveTaskStatus(t, simulatedDate, projectConfig);
            return eff === "In Progress" || eff === "Not Started";
          },
        }),
    },
    {
      label: t("Deviasi & Risiko", "Deviation & Risk"),
      value: String(needsAttentionCount),
      sub: `${t("Berisiko", "At Risk")}: ${metrics.atRiskCount} · ${t("Terlambat", "Overdue")}: ${metrics.overdueCount}`,
      subClass: needsAttentionCount > 0 ? "text-red-700" : "text-emerald-700",
      icon: AlertTriangle,
      accent: needsAttentionCount > 0 ? "text-red-600" : "text-slate-400",
      onClick: () =>
        setDrilldown({
          title: t("Aktivitas Berisiko & Terlambat", "At Risk & Overdue Activities"),
          subtitle: `${metrics.atRiskCount} ${t("berisiko", "at risk")} · ${metrics.overdueCount} ${t("terlambat", "overdue")}`,
          predicate: (t) => {
            const eff = getEffectiveTaskStatus(t, simulatedDate, projectConfig);
            return eff === "At Risk" || eff === "Overdue";
          },
        }),
    },
  ];

  const setupSteps = useMemo(() => {
    const hasGoalOrKpi =
      Boolean(projectConfig.sharedGoal?.trim()) || (projectConfig.kpis?.length || 0) > 0;
    const hasMembers = teamMembersCount > 0;
    const hasPlansAndBaseline =
      tasks.length > 0 && tasks.some((tk) => Boolean(tk.baselineDeadline));
    return [
      {
        id: "created",
        label: t("Proyek Dibuat", "Project Created"),
        done: true,
        onClick: undefined as (() => void) | undefined,
      },
      {
        id: "kpi",
        label: t("Tujuan & KPI", "Goals & KPIs"),
        done: hasGoalOrKpi,
        onClick: () =>
          document.getElementById("kpi-alignment-panel")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          }),
      },
      {
        id: "members",
        label: t("Member Tim", "Team Members"),
        done: hasMembers,
        onClick: () => onNavigateView("members"),
      },
      {
        id: "plans",
        label: t("Rencana & Baseline", "Plans & Baseline"),
        done: hasPlansAndBaseline,
        onClick: () => onNavigateView("tracker"),
      },
    ];
  }, [projectConfig.sharedGoal, projectConfig.kpis, teamMembersCount, tasks, onNavigateView, t]);

  const completedSetupCount = setupSteps.filter((s) => s.done).length;
  const showSetupStrip =
    canManageSharedKpi && !setupStripDismissed && completedSetupCount < setupSteps.length;

  return (
    <div className="space-y-6">
      {showSetupStrip && (
        <section
          aria-label={t("Progres Setup Proyek", "Project Setup Progress")}
          className="bg-blue-50/70 border border-blue-200/80 rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-blue-950">
            <span className="font-bold">
              {t("Alur Setup Proyek", "Project Setup Flow")} ({completedSetupCount}/4):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {setupSteps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={!s.onClick}
                  onClick={s.onClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    s.done
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-white text-blue-800 border-blue-300 hover:bg-blue-100/70 cursor-pointer"
                  } ${!s.onClick ? "cursor-default" : "cursor-pointer"}`}
                >
                  <span className="font-mono text-[10px]">
                    {s.done ? "✓" : `${idx + 1}.`}
                  </span>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSetupStripDismissed(true)}
            aria-label={t("Tutup panduan setup", "Dismiss setup strip")}
            className="self-end xl:self-auto p-1 text-blue-700/70 hover:text-blue-950 hover:bg-blue-100 rounded-md cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      <section aria-label="Ringkasan Metrik Kesiapan">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-blue-400 hover:shadow-sm rounded-xl p-5 flex flex-col justify-between gap-3 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-xs font-medium text-slate-500 group-hover:text-blue-700 transition-colors">
                    {card.label}
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${card.accent}`}
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <div className="text-3xl font-bold font-mono text-slate-900 tabular-nums tracking-tight">
                    {card.value}
                  </div>
                  <p className={`mt-1 text-xs font-medium tabular-nums ${card.subClass}`}>
                    {card.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Kesimpulan Analisa Proyek */}
      <div id="kpi-alignment-panel" className="scroll-mt-24">
        <KpiAlignmentPanel
          sharedGoal={projectConfig.sharedGoal}
          kpis={projectConfig.kpis}
          departments={departments}
          tasks={tasks}
          canManageSharedKpi={canManageSharedKpi}
          editableDepartment={editableKpiDepartment}
          onUpdateSharedGoal={onUpdateSharedGoal}
          onSaveKpis={onSaveKpis}
        />
      </div>

      {bottlenecks.length > 0 && (
        <section
          aria-label="Hambatan Lintas Divisi"
          className="bg-white border border-red-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <h2 className="text-sm font-semibold text-red-900 uppercase tracking-wide">
                Hambatan Lintas Divisi ({bottlenecks.length})
              </h2>
            </div>
            <span className="text-[11px] text-red-700 font-medium">
              Prioritas intervensi utama agar tujuan bersama tidak meleset
            </span>
          </div>
          <div className="space-y-2.5">
            {bottlenecks.slice(0, 5).map((item) => (
              <div
                key={item.blockerTask.id}
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                  item.severity === "critical"
                    ? "bg-red-50/70 border-red-200"
                    : "bg-amber-50/70 border-amber-200"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-900">
                      {item.blockerTask.id}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 rounded text-slate-700">
                      {item.blockerTask.department}
                    </span>
                    <span className="text-slate-600">PIC: {item.blockerTask.pic}</span>
                    {item.delayDays > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-100 text-red-800 rounded">
                        Terlambat {item.delayDays} hari
                      </span>
                    )}
                  </div>
                  <div className="font-semibold text-slate-900">
                    {item.blockerTask.title}
                  </div>
                  <p className="text-[11px] text-slate-700">
                    Menahan <strong>{item.impactedTasks.length} rencana kerja</strong> di divisi:{" "}
                    <strong className="text-red-800">
                      {item.impactedDepartments.join(", ")}
                    </strong>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenUpdateModal(item.blockerTask)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Detail
                  </button>
                  {onOpenInterventionModal && (
                    <button
                      type="button"
                      onClick={() => onOpenInterventionModal(item.blockerTask)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Intervensi</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section
        aria-label="Kesimpulan Analisa Proyek"
        className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Kesimpulan Analisa Proyek
            </h2>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                conclusion.health === "Kritis"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : conclusion.health === "Perlu Perhatian"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              {conclusion.health}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView("ai")}
            className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t("Buka Analisis & Pengingat", "Open Analysis & Reminders")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-sm font-semibold text-slate-900">{conclusion.headline}</p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
          <ul className="lg:col-span-7 space-y-1.5 text-xs text-slate-600">
            {conclusion.summaryPoints.map((pt, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
          <div className="lg:col-span-5 p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Rekomendasi Utama
            </div>
            <ul className="space-y-1 text-xs text-slate-700">
              {conclusion.topRecommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="font-mono font-bold text-blue-600 shrink-0">
                    {i + 1}.
                  </span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Siklus Proyek 5 Fase */}
      <section
        aria-label="Progres Siklus Proyek"
        className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Siklus Proyek (5 Fase)
          </h2>
          {(projectConfig.projectCode || projectConfig.projectLead) && (
            <span className="text-xs text-slate-500 font-mono">
              {[
                projectConfig.projectCode,
                projectConfig.projectLead ? `PIC: ${projectConfig.projectLead}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {metrics.phaseStats.map((item, idx) => {
            const gap = item.readinessPct - item.expectedPct;
            const barColor =
              item.total === 0
                ? "bg-slate-300"
                : item.readinessPct === 100
                ? "bg-emerald-600"
                : gap < -projectConfig.behindTolerancePct
                ? "bg-red-600"
                : gap < -5
                ? "bg-amber-500"
                : "bg-blue-600";

            return (
              <button
                key={item.phase}
                type="button"
                onClick={() =>
              setDrilldown({
                title: `Fase: ${item.phase}`,
                subtitle: `${item.completed}/${item.total} selesai (${item.readinessPct}%)`,
                predicate: (t) => t.phase === item.phase,
              })
            }
                className="text-left p-3.5 rounded-lg border border-slate-200 bg-slate-50/40 hover:bg-white hover:border-blue-300 transition-colors flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span className="font-mono font-semibold text-slate-400">
                    0{idx + 1}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {item.completed}/{item.total} selesai
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-900 leading-snug min-h-[2rem] flex items-center">
                  {item.phase}
                </div>
                <div>
                  <div className="flex items-baseline justify-between mb-1">
                    <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {item.readinessPct}%
                    </span>
                    {item.atRiskOrOverdue > 0 && (
                      <span className="text-[11px] font-medium text-red-700 font-mono tabular-nums">
                        {item.atRiskOrOverdue} deviasi
                      </span>
                    )}
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${item.readinessPct}%` }}
                      className={`h-full ${barColor} transition-all duration-300`}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              {chartTab === "dept"
                ? "Capaian per Departemen"
                : `Tren Kesiapan (${formatDateIndo(projectConfig.startDate, true)} – ${formatDateIndo(projectConfig.endDate, true)})`}
            </h2>

            <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setChartTab("dept")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartTab === "dept"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Per Departemen
              </button>
              <button
                type="button"
                onClick={() => setChartTab("trend")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartTab === "trend"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tren Periode
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            {chartTab === "dept" ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.departmentStats}
                  margin={{ top: 10, right: 12, left: -16, bottom: 8 }}
                  barGap={4}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "#F1F5F9" }}
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #E2E8F0",
                      boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                      fontSize: "12px",
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      `${value}%`,
                      name === "readinessPct"
                        ? t("Aktual", "Actual")
                        : t("Target Jadwal", "Schedule Target"),
                    ]}
                  />
                  <ReferenceLine
                    y={metrics.expectedPacePct}
                    stroke="#94A3B8"
                    strokeDasharray="4 4"
                  />
                  <Bar
                    dataKey="expectedPct"
                    fill="#E2E8F0"
                    radius={[4, 4, 0, 0]}
                    barSize={18}
                  />
                  <Bar
                    dataKey="readinessPct"
                    radius={[4, 4, 0, 0]}
                    barSize={22}
                    onClick={(_data, index) => {
                      const dept = metrics.departmentStats[index]?.department;
                      if (dept) {
                        const stat = metrics.departmentStats[index];
                        setDrilldown({
                          title: `Departemen: ${dept}`,
                          subtitle: `${stat.completed}/${stat.total} selesai (${stat.readinessPct}% vs target ${stat.expectedPct}%)`,
                          predicate: (t) => t.department === dept,
                        });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {metrics.departmentStats.map((entry) => {
                      const isFocused =
                        activeScope === "ALL" || activeScope === entry.department;
                      const gap = entry.readinessPct - entry.expectedPct;
                      const fill = !isFocused
                        ? "#CBD5E1"
                        : gap < -projectConfig.behindTolerancePct
                        ? "#DC2626"
                        : gap < -5
                        ? "#D97706"
                        : "#2563EB";
                      return <Cell key={entry.department} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={metrics.readinessTrend}
                  margin={{ top: 10, right: 12, left: -16, bottom: 8 }}
                >
                  <defs>
                    <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #E2E8F0",
                      fontSize: "12px",
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      value === null ? t("Belum terlewati", "Not yet reached") : `${value}%`,
                      name === "actual"
                        ? t("Kesiapan Aktual", "Actual Readiness")
                        : t("Kurva Target", "Target Curve"),
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="target"
                    stroke="#94A3B8"
                    strokeDasharray="4 4"
                    fill="transparent"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="actual"
                    stroke="#2563EB"
                    fill="url(#actualGrad)"
                    strokeWidth={2.5}
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Distribusi Status
          </h2>

          <div className="h-56 w-full mt-2 relative">
            {metrics.statusDistribution.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 px-4">
                <span className="text-2xl font-bold font-mono text-slate-400 tabular-nums">
                  0
                </span>
                <p className="text-xs font-medium text-slate-600 mt-1">
                  Belum ada data rencana kerja
                </p>
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={localizedStatusDistribution}
                      dataKey="value"
                      nameKey="displayName"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {localizedStatusDistribution.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={entry.color}
                          className="cursor-pointer"
                          onClick={() =>
                            setDrilldown({
                              title: `Status: ${entry.displayName}`,
                              subtitle:
                                lang === "en"
                                  ? `${entry.value} task(s) with status ${entry.displayName}`
                                  : `${entry.value} aktivitas dengan status ${entry.displayName}`,
                              predicate: (t) =>
                                getEffectiveTaskStatus(t, simulatedDate, projectConfig) ===
                                entry.status,
                            })
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                      formatter={(value: unknown) => [
                        lang === "en" ? `${value} item(s)` : `${value} item`,
                        t("Jumlah", "Count"),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
                    {metrics.totalTasks}
                  </span>
                  <span className="text-xs text-slate-500">Total</span>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-3 border-t border-slate-100 mt-auto">
            {localizedStatusDistribution.map((item) => (
              <button
                key={item.status}
                type="button"
                onClick={() =>
                  setDrilldown({
                    title: `Status: ${item.displayName}`,
                    subtitle:
                      lang === "en"
                        ? `${item.value} task(s) with status ${item.displayName}`
                        : `${item.value} aktivitas dengan status ${item.displayName}`,
                    predicate: (t) =>
                      getEffectiveTaskStatus(t, simulatedDate, projectConfig) ===
                      item.status,
                  })
                }
                className="flex items-center justify-between text-xs px-2 py-1 rounded hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.displayName}</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {item.value}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Prioritas Kritis ({projectConfig.criticalWindowDays} Hari Ke Depan)
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateView("ai")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100/70 transition-colors whitespace-nowrap shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Evaluasi Pengingat</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView("tracker")}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Daftar Lengkap</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {metrics.criticalThisWeek.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 mb-2" />
            <p className="text-xs font-medium text-slate-700">
              Tidak ada rencana kerja kritis dalam {projectConfig.criticalWindowDays} hari ke depan.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {metrics.criticalThisWeek.map((task) => {
              const flag = getEffectiveTaskFlag(
                task,
                simulatedDate,
                projectConfig
              );
              const daysLeft = diffDays(simulatedDate, task.deadline);
              return (
                <div
                  key={task.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {task.department}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{task.phase}</span>
                      <span aria-hidden="true">·</span>
                      <span>PIC: {task.pic}</span>
                      <span aria-hidden="true">·</span>
                      <PriorityText priority={task.priority} />
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {task.title}
                    </p>
                    {task.blockerNote && (
                      <p className="text-xs text-red-700 truncate">
                        Kendala: {task.blockerNote}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {task.progress}%
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {daysLeft < 0
                          ? `Lewat ${Math.abs(daysLeft)}h`
                          : daysLeft === 0
                          ? "Hari ini"
                          : `H-${daysLeft}`}
                      </div>
                    </div>
                    <div className="hidden md:block">
                      <StatusIndicator status={task.status} />
                    </div>
                    {flag && (
                      <span
                        className={`text-xs font-medium px-2 py-1 rounded border whitespace-nowrap ${
                          flag.tone === "red"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {flag.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenUpdateModal(task)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      Perbarui
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Drill-Down Detail Modal */}
      {drilldown && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrilldown(null);
          }}
        >
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{drilldown.title}</h3>
                <p className="text-xs text-slate-500">{drilldown.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                {drilldown.title.startsWith("Departemen: ") && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDepartment(drilldown.title.replace("Departemen: ", ""));
                      setDrilldown(null);
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                  >
                    Filter Dashboard
                  </button>
                )}
                {drilldown.title.startsWith("Fase: ") && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPhase(drilldown.title.replace("Fase: ", "") as PmbokPhase);
                      setDrilldown(null);
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                  >
                    Buka di Rencana Kerja
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrilldown(null)}
                  aria-label="Tutup detail"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100">
              {drilldownTasks.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada rencana kerja yang sesuai dengan filter ini.
                </div>
              ) : (
                drilldownTasks.map((task) => {
                  const slip = getBaselineVarianceDays(task);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => {
                        setDrilldown(null);
                        onOpenUpdateModal(task);
                      }}
                      className="w-full text-left px-5 py-3.5 hover:bg-blue-50/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">
                            {task.id}
                          </span>
                          <span>·</span>
                          <span>{task.department}</span>
                          <span>·</span>
                          <span>PIC: {task.pic}</span>
                          {(task.comments?.length || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-blue-600 font-medium">
                              <MessageSquare className="w-3 h-3" />
                              {task.comments?.length}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900">
                          {task.title}
                        </div>
                        {slip !== 0 && (
                          <div
                            className={`text-[10px] font-medium ${
                              slip > 0 ? "text-red-600" : "text-emerald-600"
                            }`}
                          >
                            {slip > 0 ? `Bergeser +${slip} hari dari baseline` : `Lebih cepat ${Math.abs(slip)} hari dari baseline`}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {task.progress}%
                        </span>
                        <StatusIndicator status={task.status} />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
