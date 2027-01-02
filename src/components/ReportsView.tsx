import { useMemo } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import type { ActionTask, ProjectConfig } from "../types/actionPlan";
import { useLanguage } from "../i18n/LanguageContext";
import {
  computeDashboardMetrics,
  computeKpiOverview,
  formatDateIndo,
} from "../utils/trackerAnalytics";

interface ReportsViewProps {
  config: ProjectConfig;
  departments: string[];
  tasks: ActionTask[];
  simulatedDate: string;
  onExportPdf: () => void;
  onExportExcel: () => void;
}

export function ReportsView({
  config,
  departments,
  tasks,
  simulatedDate,
  onExportPdf,
  onExportExcel,
}: ReportsViewProps) {
  const { lang, t } = useLanguage();

  const metrics = useMemo(
    () => computeDashboardMetrics(tasks, departments, "ALL", simulatedDate, config),
    [tasks, departments, simulatedDate, config]
  );

  const kpiOverview = useMemo(
    () => computeKpiOverview(config.kpis ?? [], tasks),
    [config.kpis, tasks]
  );

  const goLiveDisplay = useMemo(() => {
    if (!config.goLiveDate) return "—";
    if (lang === "id") return formatDateIndo(config.goLiveDate);
    const parsed = new Date(`${config.goLiveDate}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return config.goLiveDate;
    return parsed.toLocaleDateString("en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }, [config.goLiveDate, lang]);

  const atRiskTotal = metrics.atRiskCount + metrics.overdueCount;

  const pdfHighlights = [
    t(
      "Ringkasan eksekutif, status keseluruhan, dan indikator KPI utama",
      "Executive summary, overall status, and key KPI indicators"
    ),
    t(
      "Grafik distribusi status, capaian per divisi, dan analisis risiko",
      "Status distribution charts, division readiness, and risk analysis"
    ),
    t(
      "Rekomendasi prioritas dan tabel rencana kerja lengkap",
      "Priority recommendations and full action plan table"
    ),
  ];

  const excelHighlights = [
    t(
      "Kolom dan baris terstruktur untuk filter, sort, dan pivot table",
      "Structured columns and rows ready for filtering, sorting, and pivot tables"
    ),
    t(
      "Mencakup PIC, divisi, progres, target, status, dan dependensi tugas",
      "Includes PIC, division, progress, schedule, status, and task dependencies"
    ),
    t(
      "Kompatibel untuk audit tim maupun impor ulang sebagai cadangan offline",
      "Suitable for team audits or re-importing as an offline backup"
    ),
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header & Executive Snapshot */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              {t("Pusat Laporan & Ekspor Proyek", "Project Reports & Exports")}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              <span className="font-medium text-slate-700">{config.projectTitle}</span>
              {config.projectCode ? (
                <span className="font-mono text-slate-500"> · {config.projectCode}</span>
              ) : null}
              <span>
                {" "}
                · {t("Target Go-Live", "Target Go-Live")}:{" "}
                <span className="font-medium text-slate-700">{goLiveDisplay}</span>
              </span>
            </p>
          </div>
          <span className="inline-flex items-center self-start px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200/80 rounded-lg whitespace-nowrap shrink-0">
            {t("Konfirmasi sebelum unduh aktif", "Download confirmation enabled")}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              {t("Kesiapan Proyek", "Project Readiness")}
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {metrics.readinessPct}%
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {t("Target saat ini", "Expected")} {metrics.expectedPacePct}%
            </div>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              {t("Rencana Kerja", "Action Plans")}
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {metrics.totalTasks}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {metrics.completedCount} {t("selesai", "completed")}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              {t("Berisiko / Terlambat", "At Risk / Overdue")}
            </div>
            <div
              className={`mt-1 text-xl font-bold tabular-nums ${
                atRiskTotal > 0 ? "text-amber-700" : "text-slate-900"
              }`}
            >
              {atRiskTotal}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {metrics.overdueCount} {t("terlambat", "overdue")}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              {t("KPI Bersama", "Shared KPIs")}
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {kpiOverview.sharedKpis.length > 0
                ? `${kpiOverview.sharedAvgPct}%`
                : "—"}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {kpiOverview.sharedKpis.length}{" "}
              {t("indikator terdaftar", "registered KPIs")}
            </div>
          </div>
        </div>
      </section>

      {/* Download Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PDF Executive Report */}
        <article className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200/80 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-rose-600" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t("Laporan Eksekutif PDF", "PDF Executive Report")}
                </h3>
                <span className="inline-block mt-0.5 font-mono text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200/70 px-1.5 py-0.5 rounded">
                  PDF (.pdf)
                </span>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-600 leading-relaxed">
            {t(
              "Dokumen laporan siap presentasi berisi ringkasan eksekutif, grafik status & divisi, analisis risiko, rekomendasi, serta tabel rencana kerja lengkap.",
              "Presentation-ready report containing executive summary, status and division charts, risk analysis, recommendations, and the complete action plan table."
            )}
          </p>

          <ul className="mt-4 space-y-2 flex-1">
            {pdfHighlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-slate-700">
                <CheckCircle2
                  className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 tabular-nums">
              {metrics.totalTasks} {t("baris tugas disertakan", "tasks included")}
            </span>
            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("Unduh Laporan PDF", "Download PDF Report")}</span>
            </button>
          </div>
        </article>

        {/* Excel Action Plan Workbook */}
        <article className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0">
                <FileSpreadsheet
                  className="w-5 h-5 text-emerald-600"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t("Ekspor Data Excel (.xlsx)", "Excel Action Plan Export (.xlsx)")}
                </h3>
                <span className="inline-block mt-0.5 font-mono text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 rounded">
                  Excel (.xlsx)
                </span>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-600 leading-relaxed">
            {t(
              "Workbook terstruktur dengan kolom dan baris rapi untuk analisis lanjutan, pivot table, audit tim, maupun cadangan offline.",
              "Structured workbook with clean columns and rows for further analysis, pivot tables, team review, or offline backup."
            )}
          </p>

          <ul className="mt-4 space-y-2 flex-1">
            {excelHighlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-slate-700">
                <CheckCircle2
                  className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 tabular-nums">
              {departments.length} {t("divisi aktif", "active divisions")}
            </span>
            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("Unduh File Excel", "Download Excel File")}</span>
            </button>
          </div>
        </article>
      </section>

      {/* Division Readiness Summary */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t("Ringkasan Kesiapan per Divisi", "Readiness Summary by Division")}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                "Pratinjau metrik yang akan disertakan dalam dokumen laporan.",
                "Preview of division metrics included in generated reports."
              )}
            </p>
          </div>
          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 tabular-nums shrink-0">
            {metrics.departmentStats.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3">{t("Divisi", "Division")}</th>
                <th className="px-4 py-3 text-right">{t("Total Tugas", "Total Tasks")}</th>
                <th className="px-4 py-3 text-right">{t("Selesai", "Completed")}</th>
                <th className="px-4 py-3 text-right">
                  {t("Berisiko / Terlambat", "At Risk / Overdue")}
                </th>
                <th className="px-6 py-3 w-64">{t("Kesiapan", "Readiness")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {metrics.departmentStats.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-slate-500"
                  >
                    {t(
                      "Belum ada data divisi untuk ditampilkan.",
                      "No division data available to display."
                    )}
                  </td>
                </tr>
              ) : (
                metrics.departmentStats.map((dept) => (
                  <tr
                    key={dept.department}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-6 py-3 font-medium text-slate-900">
                      {dept.department}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {dept.total}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                      {dept.completed}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          dept.atRiskOrOverdue > 0
                            ? "text-amber-700 font-semibold"
                            : "text-slate-500"
                        }
                      >
                        {dept.atRiskOrOverdue}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              dept.readinessPct >= 100
                                ? "bg-emerald-500"
                                : dept.atRiskOrOverdue > 0
                                ? "bg-amber-500"
                                : "bg-blue-600"
                            }`}
                            style={{
                              width: `${Math.min(100, Math.max(0, dept.readinessPct))}%`,
                            }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono font-semibold text-slate-800 tabular-nums">
                          {dept.readinessPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
