import React, { useMemo, useState } from "react";
import { Check, Pencil, Plus, Target, Trash2, X } from "lucide-react";
import type { ActionTask, Department, ProjectKpi } from "../types/actionPlan";
import { computeKpiOverview, computeKpiProgressPct } from "../utils/trackerAnalytics";

interface KpiAlignmentPanelProps {
  sharedGoal?: string;
  kpis?: ProjectKpi[];
  departments: Department[];
  tasks: ActionTask[];
  canManageSharedKpi?: boolean;
  editableDepartment?: string; // for dept_lead
  onUpdateSharedGoal?: (goal: string) => void;
  onSaveKpis?: (kpis: ProjectKpi[]) => void;
}

export function KpiAlignmentPanel({
  sharedGoal = "",
  kpis = [],
  departments,
  tasks,
  canManageSharedKpi = false,
  editableDepartment = "",
  onUpdateSharedGoal,
  onSaveKpis,
}: KpiAlignmentPanelProps) {
  const canAddAnyKpi = canManageSharedKpi || Boolean(editableDepartment);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(sharedGoal);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newScope, setNewScope] = useState<string>(
    canManageSharedKpi ? "SHARED" : editableDepartment || "SHARED"
  );
  const [newTarget, setNewTarget] = useState<number>(100);
  const [newCurrent, setNewCurrent] = useState<number>(0);
  const [newUnit, setNewUnit] = useState("%");

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [updatingVal, setUpdatingVal] = useState<number>(0);

  const overview = useMemo(() => computeKpiOverview(kpis, tasks), [kpis, tasks]);

  const canEditKpi = (kpi: ProjectKpi) => {
    if (canManageSharedKpi) return true;
    return Boolean(editableDepartment) && kpi.scope === editableDepartment;
  };

  const handleSaveGoal = () => {
    onUpdateSharedGoal?.(goalDraft.trim());
    setEditingGoal(false);
  };

  const handleAddKpi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveKpis || !newTitle.trim()) return;
    const scope = canManageSharedKpi ? newScope : editableDepartment || "SHARED";
    const entry: ProjectKpi = {
      id: `kpi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newTitle.trim(),
      scope,
      metricUnit: newUnit.trim() || "%",
      targetValue: Math.max(1, Number(newTarget) || 100),
      currentValue: Math.max(0, Number(newCurrent) || 0),
    };
    onSaveKpis([...kpis, entry]);
    setNewTitle("");
    setNewTarget(100);
    setNewCurrent(0);
    setNewUnit("%");
    setShowAddForm(false);
  };

  const handleCommitUpdate = (kpi: ProjectKpi) => {
    if (!onSaveKpis) return;
    const safeVal = Math.max(0, Number(updatingVal) || 0);
    onSaveKpis(kpis.map((item) => (item.id === kpi.id ? { ...item, currentValue: safeVal } : item)));
    setUpdatingId(null);
  };

  const handleDeleteKpi = (id: string) => {
    if (!onSaveKpis) return;
    onSaveKpis(kpis.filter((item) => item.id !== id));
  };

  const renderKpiRow = (kpi: ProjectKpi) => {
    const pct = computeKpiProgressPct(kpi);
    const linkedCount = overview.linkedTaskCountByKpi[kpi.id] || 0;
    const editable = canEditKpi(kpi);
    const barColor =
      pct >= 90
        ? "bg-emerald-600"
        : pct >= 60
        ? "bg-blue-600"
        : pct >= 30
        ? "bg-amber-500"
        : "bg-red-500";

    return (
      <div
        key={kpi.id}
        className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {kpi.scope === "SHARED" ? (
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                  KPI Bersama
                </span>
              ) : (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 rounded">
                  {kpi.scope}
                </span>
              )}
              {linkedCount > 0 && (
                <span className="text-[10px] font-mono text-slate-500">
                  {linkedCount} rencana terhubung
                </span>
              )}
            </div>
            <div className="text-xs font-semibold text-slate-900 mt-1 leading-snug">
              {kpi.title}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono text-sm font-bold text-slate-900 tabular-nums mr-1">
              {pct}%
            </span>
            {editable && onSaveKpis && updatingId !== kpi.id && (
              <button
                type="button"
                onClick={() => {
                  setUpdatingId(kpi.id);
                  setUpdatingVal(kpi.currentValue);
                }}
                title="Perbarui capaian aktual"
                className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            {canManageSharedKpi && onSaveKpis && (
              <button
                type="button"
                onClick={() => handleDeleteKpi(kpi.id)}
                title="Hapus KPI"
                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            style={{ width: `${pct}%` }}
            className={`h-full ${barColor} transition-all duration-300`}
          />
        </div>

        {updatingId === kpi.id ? (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="number"
              min={0}
              step="any"
              value={updatingVal}
              onChange={(e) => setUpdatingVal(Number(e.target.value))}
              className="w-28 h-7 px-2 text-xs font-mono bg-white border border-blue-400 rounded-md focus:outline-none"
            />
            <span className="text-[11px] text-slate-500 font-mono">
              / {kpi.targetValue} {kpi.metricUnit}
            </span>
            <button
              type="button"
              onClick={() => handleCommitUpdate(kpi)}
              className="inline-flex items-center gap-1 px-2.5 h-7 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
            >
              <Check className="w-3 h-3" />
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setUpdatingId(null)}
              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="text-[11px] font-mono text-slate-600 tabular-nums">
            Capaian: <strong className="text-slate-900">{kpi.currentValue}</strong> /{" "}
            {kpi.targetValue} {kpi.metricUnit}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Tujuan Bersama dan KPI Proyek"
      className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Target className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Tujuan Bersama &amp; KPI Divisi
            </h2>
            {overview.sharedKpis.length > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 tabular-nums">
                KPI Bersama: {overview.sharedAvgPct}%
              </span>
            )}
            {overview.departmentKpis.length > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded-full bg-teal-50 text-teal-700 border border-teal-200 tabular-nums">
                KPI Divisi: {overview.departmentAvgPct}%
              </span>
            )}
          </div>

          {editingGoal ? (
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                placeholder="Contoh: Mencapai 100% kesiapan Go-Live & 500 pelanggan pertama"
                className="flex-1 h-9 px-3 text-xs bg-white border border-blue-400 rounded-lg focus:outline-none"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveGoal}
                  className="px-3 h-9 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Simpan Tujuan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(sharedGoal);
                    setEditingGoal(false);
                  }}
                  className="px-2.5 h-9 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-slate-600">
                {sharedGoal ? (
                  <>
                    <strong className="text-slate-900">Target Bersama:</strong> {sharedGoal}
                  </>
                ) : (
                  "Belum ada rumusan tujuan bersama. Tambahkan agar seluruh divisi selaras pada 1 KPI utama."
                )}
              </p>
              {canManageSharedKpi && onUpdateSharedGoal && (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(sharedGoal);
                    setEditingGoal(true);
                  }}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  {sharedGoal ? "Ubah" : "+ Tetapkan Tujuan"}
                </button>
              )}
            </div>
          )}
        </div>

        {canAddAnyKpi && onSaveKpis && (
          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setNewScope(canManageSharedKpi ? "SHARED" : editableDepartment || "SHARED");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer shrink-0 self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah KPI</span>
          </button>
        )}
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddKpi}
          className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Nama KPI / Target *
            </label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Contoh: Akuisisi leads awal"
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Cakupan
            </label>
            <select
              value={canManageSharedKpi ? newScope : editableDepartment || "SHARED"}
              disabled={!canManageSharedKpi}
              onChange={(e) => setNewScope(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
            >
              {canManageSharedKpi && <option value="SHARED">KPI Bersama</option>}
              {(canManageSharedKpi
                ? departments
                : editableDepartment
                ? [editableDepartment]
                : departments
              ).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Aktual
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={newCurrent}
              onChange={(e) => setNewCurrent(Number(e.target.value))}
              className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Target
            </label>
            <input
              type="number"
              min={1}
              step="any"
              required
              value={newTarget}
              onChange={(e) => setNewTarget(Number(e.target.value))}
              className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 flex gap-1.5">
            <input
              type="text"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="%"
              aria-label="Satuan KPI"
              className="w-16 h-9 px-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="flex-1 h-9 px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            KPI Bersama ({overview.sharedKpis.length})
          </div>
          {overview.sharedKpis.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 text-center">
              Belum ada KPI Bersama terdaftar.
            </div>
          ) : (
            <div className="space-y-2.5">{overview.sharedKpis.map(renderKpiRow)}</div>
          )}
        </div>

        <div className="xl:col-span-6 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            KPI per Divisi ({overview.departmentKpis.length})
          </div>
          {overview.departmentKpis.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 text-center">
              Belum ada KPI Divisi terdaftar.
            </div>
          ) : (
            <div className="space-y-2.5">{overview.departmentKpis.map(renderKpiRow)}</div>
          )}
        </div>
      </div>
    </section>
  );
}
