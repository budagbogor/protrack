import React, { useMemo, useRef, useState } from "react";
import { Check, Pencil, Plus, Target, Trash2, X } from "lucide-react";
import type { ActionTask, Department, ProjectKpi } from "../types/actionPlan";
import { computeKpiOverview, computeKpiProgressPct } from "../utils/trackerAnalytics";
import { sanitizeNumericTyping } from "../utils/numericInput";
import { NumericInput } from "./NumericInput";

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

interface KpiEditDraft {
  title: string;
  scope: string;
  currentValue: number;
  targetValue: number;
  metricUnit: string;
  weight: string;
}

const KPI_UNIT_SUGGESTIONS = [
  "%",
  "unit",
  "leads",
  "pelanggan",
  "outlet",
  "SKU",
  "dokumen",
  "Rp Juta",
  "orang",
  "hari",
];

function formatKpiNumber(value: number): string {
  const safe = Number(value);
  if (!Number.isFinite(safe)) return "0";
  return safe.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

function formatWeightedContribution(pct: number, weight?: number): string | null {
  const w = Number(weight);
  if (!Number.isFinite(w) || w <= 0) return null;
  const contrib = (pct * w) / 100;
  return contrib.toFixed(1).replace(/\.0$/, "");
}

function parseOptionalWeight(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(Math.min(100, num) * 100) / 100;
}

function getPctColorClasses(pct: number): { bar: string; badge: string } {
  if (pct >= 90) {
    return {
      bar: "bg-emerald-600",
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (pct >= 60) {
    return {
      bar: "bg-blue-600",
      badge: "bg-blue-50 text-blue-700 border-blue-200",
    };
  }
  if (pct >= 30) {
    return {
      bar: "bg-amber-500",
      badge: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    bar: "bg-red-500",
    badge: "bg-red-50 text-red-700 border-red-200",
  };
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
  const [newWeight, setNewWeight] = useState<string>("");
  const [justAddedHint, setJustAddedHint] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<KpiEditDraft>({
    title: "",
    scope: "SHARED",
    currentValue: 0,
    targetValue: 100,
    metricUnit: "%",
    weight: "",
  });

  const overview = useMemo(() => computeKpiOverview(kpis, tasks), [kpis, tasks]);

  const newPreviewPct = useMemo(
    () =>
      computeKpiProgressPct({
        id: "preview-new",
        title: "",
        scope: "SHARED",
        metricUnit: newUnit.trim() || "%",
        targetValue: Math.max(1, Number(newTarget) || 1),
        currentValue: Math.max(0, Number(newCurrent) || 0),
      }),
    [newCurrent, newTarget, newUnit]
  );

  const newPreviewColors = getPctColorClasses(newPreviewPct);
  const newParsedWeight = parseOptionalWeight(newWeight);
  const newPreviewContrib = formatWeightedContribution(newPreviewPct, newParsedWeight);
  const sharedRemainingWeight = Math.max(
    0,
    Math.round((100 - overview.sharedTotalWeight) * 100) / 100
  );

  const canEditKpi = (kpi: ProjectKpi) => {
    if (canManageSharedKpi) return true;
    return Boolean(editableDepartment) && kpi.scope === editableDepartment;
  };

  const openAddFormWithScope = (scopeValue: string) => {
    setNewScope(scopeValue);
    setJustAddedHint(null);
    setShowAddForm(true);
    requestAnimationFrame(() => titleInputRef.current?.focus());
  };

  const handleSaveGoal = () => {
    onUpdateSharedGoal?.(goalDraft.trim());
    setEditingGoal(false);
  };

  const addKpiEntry = (keepOpen: boolean) => {
    if (!onSaveKpis || !newTitle.trim()) return;
    const scope = canManageSharedKpi ? newScope : editableDepartment || "SHARED";
    const parsedWeight = parseOptionalWeight(newWeight);
    const entry: ProjectKpi = {
      id: `kpi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newTitle.trim(),
      scope,
      metricUnit: newUnit.trim() || "%",
      targetValue: Math.max(1, Number(newTarget) || 100),
      currentValue: Math.max(0, Number(newCurrent) || 0),
      ...(parsedWeight ? { weight: parsedWeight } : {}),
    };
    onSaveKpis([...kpis, entry]);
    setNewTitle("");
    setNewTarget(100);
    setNewCurrent(0);
    setNewUnit("%");
    setNewWeight("");
    if (keepOpen) {
      setJustAddedHint(
        `KPI "${entry.title}" berhasil ditambahkan — silakan tambah KPI berikutnya.`
      );
      requestAnimationFrame(() => titleInputRef.current?.focus());
    } else {
      setJustAddedHint(null);
      setShowAddForm(false);
    }
  };

  const handleAddKpi = (e: React.FormEvent) => {
    e.preventDefault();
    addKpiEntry(true);
  };

  const handleStartEdit = (kpi: ProjectKpi) => {
    setUpdatingId(kpi.id);
    setEditDraft({
      title: kpi.title,
      scope: kpi.scope,
      currentValue: kpi.currentValue,
      targetValue: kpi.targetValue,
      metricUnit: kpi.metricUnit,
      weight: kpi.weight && kpi.weight > 0 ? String(kpi.weight) : "",
    });
  };

  const handleCommitUpdate = (kpi: ProjectKpi) => {
    if (!onSaveKpis) return;
    const cleanTitle = editDraft.title.trim() || kpi.title;
    const safeCurrent = Math.max(0, Number(editDraft.currentValue) || 0);
    const safeTarget = Math.max(1, Number(editDraft.targetValue) || 1);
    const safeUnit = editDraft.metricUnit.trim() || "%";
    const safeScope = canManageSharedKpi ? editDraft.scope : kpi.scope;
    const safeWeight = parseOptionalWeight(editDraft.weight);
    onSaveKpis(
      kpis.map((item) =>
        item.id === kpi.id
          ? {
              ...item,
              title: cleanTitle,
              scope: safeScope,
              currentValue: safeCurrent,
              targetValue: safeTarget,
              metricUnit: safeUnit,
              weight: safeWeight,
            }
          : item
      )
    );
    setUpdatingId(null);
  };

  const handleDeleteKpi = (id: string) => {
    if (!onSaveKpis) return;
    if (updatingId === id) setUpdatingId(null);
    onSaveKpis(kpis.filter((item) => item.id !== id));
  };

  const renderKpiRow = (kpi: ProjectKpi, idx: number) => {
    const isEditing = updatingId === kpi.id;
    const pct = computeKpiProgressPct(kpi);
    const editPreviewPct = isEditing
      ? computeKpiProgressPct({
          ...kpi,
          currentValue: Math.max(0, Number(editDraft.currentValue) || 0),
          targetValue: Math.max(1, Number(editDraft.targetValue) || 1),
        })
      : pct;
    const displayPct = isEditing ? editPreviewPct : pct;
    const displayWeight = isEditing ? parseOptionalWeight(editDraft.weight) : kpi.weight;
    const weightedContrib = formatWeightedContribution(displayPct, displayWeight);
    const linkedCount = overview.linkedTaskCountByKpi[kpi.id] || 0;
    const editable = canEditKpi(kpi);
    const { bar: barColor, badge: badgeColor } = getPctColorClasses(displayPct);

    return (
      <div
        key={kpi.id}
        className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {kpi.scope === "SHARED" ? (
                <>
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-slate-200/80 text-slate-700 rounded">
                    #{idx + 1}
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                    KPI Bersama
                  </span>
                </>
              ) : (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 rounded">
                  {kpi.scope}
                </span>
              )}
              {displayWeight && displayWeight > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                  Bobot {displayWeight}%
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
              {displayPct}%
            </span>
            {editable && onSaveKpis && updatingId !== kpi.id && (
              <button
                type="button"
                onClick={() => handleStartEdit(kpi)}
                title="Edit KPI & perbarui capaian"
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
            style={{ width: `${displayPct}%` }}
            className={`h-full ${barColor} transition-all duration-300`}
          />
        </div>

        {updatingId === kpi.id ? (
          <div className="pt-1.5 space-y-2 border-t border-slate-200/80">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className={canManageSharedKpi ? "sm:col-span-8" : "sm:col-span-12"}>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Nama KPI
                </label>
                <input
                  type="text"
                  value={editDraft.title}
                  onChange={(e) =>
                    setEditDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full h-7 px-2 text-xs bg-white border border-blue-400 rounded-md focus:outline-none"
                />
              </div>
              {canManageSharedKpi && (
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                    Cakupan
                  </label>
                  <select
                    value={editDraft.scope}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, scope: e.target.value }))
                    }
                    className="w-full h-7 px-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none"
                  >
                    <option value="SHARED">KPI Bersama</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Aktual
                </label>
                <NumericInput
                  min={0}
                  step="any"
                  value={editDraft.currentValue}
                  fallbackValue={0}
                  placeholder="0"
                  onValueChange={(next) =>
                    setEditDraft((prev) => ({
                      ...prev,
                      currentValue: next,
                    }))
                  }
                  className="w-24 h-7 px-2 text-xs font-mono bg-white border border-blue-400 rounded-md focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Target
                </label>
                <NumericInput
                  min={1}
                  step="any"
                  value={editDraft.targetValue}
                  fallbackValue={100}
                  placeholder="100"
                  onValueChange={(next) =>
                    setEditDraft((prev) => ({
                      ...prev,
                      targetValue: next,
                    }))
                  }
                  className="w-24 h-7 px-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Bobot (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={editDraft.weight}
                  onFocus={(e) => {
                    const el = e.currentTarget;
                    if (editDraft.weight === "0") {
                      setEditDraft((prev) => ({ ...prev, weight: "" }));
                    } else {
                      requestAnimationFrame(() => el.select());
                    }
                  }}
                  onChange={(e) =>
                    setEditDraft((prev) => ({
                      ...prev,
                      weight: sanitizeNumericTyping(e.target.value, {
                        allowNegative: false,
                        allowDecimal: true,
                      }),
                    }))
                  }
                  placeholder="cth: 50"
                  aria-label="Bobot KPI persen"
                  className="w-20 h-7 px-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Satuan
                </label>
                <input
                  type="text"
                  list="kpi-unit-suggestions"
                  value={editDraft.metricUnit}
                  onChange={(e) =>
                    setEditDraft((prev) => ({ ...prev, metricUnit: e.target.value }))
                  }
                  placeholder="% / unit"
                  aria-label="Satuan KPI"
                  className="w-20 h-7 px-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none"
                />
              </div>
              <span
                className={`inline-flex items-center h-7 px-2 rounded-md border text-[11px] font-mono font-bold tabular-nums ${badgeColor}`}
              >
                → {editPreviewPct}%
                {weightedContrib ? ` (Skor ${weightedContrib}%)` : ""}
              </span>
              <div className="flex items-center gap-1 ml-auto">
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
                  aria-label="Batal edit KPI"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
            <span>
              Capaian:{" "}
              <strong className="text-slate-900">
                {formatKpiNumber(kpi.currentValue)}
              </strong>{" "}
              / {formatKpiNumber(kpi.targetValue)} {kpi.metricUnit}
            </span>
            {weightedContrib && (
              <span className="text-amber-800 font-semibold">
                Skor berbobot: {weightedContrib}%
              </span>
            )}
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
      <datalist id="kpi-unit-suggestions">
        {KPI_UNIT_SUGGESTIONS.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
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
                  "Belum ada rumusan tujuan bersama. Tambahkan agar seluruh divisi selaras pada target & KPI bersama."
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
              if (showAddForm) {
                setShowAddForm(false);
                setJustAddedHint(null);
              } else {
                openAddFormWithScope(
                  canManageSharedKpi ? "SHARED" : editableDepartment || "SHARED"
                );
              }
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
          className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-900">
            <span>
              Anda dapat menambahkan <strong>lebih dari 1 KPI Bersama</strong> maupun KPI per Divisi.
            </span>
            {justAddedHint && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{justAddedHint}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Nama KPI / Target *
              </label>
              <input
                ref={titleInputRef}
                type="text"
                required
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (justAddedHint) setJustAddedHint(null);
                }}
                placeholder="Contoh: Peningkatan Unit Entry / Sales"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="sm:col-span-3">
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
                Bobot (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={newWeight}
                onFocus={(e) => {
                  const el = e.currentTarget;
                  if (newWeight === "0") {
                    setNewWeight("");
                  } else {
                    requestAnimationFrame(() => el.select());
                  }
                }}
                onChange={(e) =>
                  setNewWeight(
                    sanitizeNumericTyping(e.target.value, {
                      allowNegative: false,
                      allowDecimal: true,
                    })
                  )
                }
                placeholder={
                  (canManageSharedKpi ? newScope : editableDepartment || "SHARED") ===
                    "SHARED" &&
                  overview.sharedTotalWeight > 0 &&
                  overview.sharedTotalWeight < 100
                    ? `Sisa ${sharedRemainingWeight}%`
                    : "cth: 50"
                }
                aria-label="Bobot KPI persen"
                className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Satuan
              </label>
              <input
                type="text"
                list="kpi-unit-suggestions"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="% / unit"
                aria-label="Satuan KPI"
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Aktual
              </label>
              <NumericInput
                min={0}
                step="any"
                value={newCurrent}
                fallbackValue={0}
                placeholder="0"
                onValueChange={setNewCurrent}
                className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Target
              </label>
              <NumericInput
                min={1}
                step="any"
                required
                value={newTarget}
                fallbackValue={100}
                placeholder="100"
                onValueChange={setNewTarget}
                className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-6 flex items-center h-9">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold tabular-nums max-w-full ${newPreviewColors.badge}`}
              >
                <span className="w-12 h-1.5 bg-white/80 rounded-full overflow-hidden border border-black/5 shrink-0">
                  <span
                    style={{ width: `${newPreviewPct}%` }}
                    className={`block h-full ${newPreviewColors.bar} transition-all duration-200`}
                  />
                </span>
                <span className="truncate">
                  Capaian: {formatKpiNumber(Math.max(0, Number(newCurrent) || 0))} /{" "}
                  {formatKpiNumber(Math.max(1, Number(newTarget) || 1))}{" "}
                  {newUnit.trim() || "%"} = {newPreviewPct}%
                  {newPreviewContrib ? ` · Skor berbobot: ${newPreviewContrib}%` : ""}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setJustAddedHint(null);
              }}
              className="px-3 h-8 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!newTitle.trim()}
              onClick={() => addKpiEntry(false)}
              className="px-3 h-8 text-xs font-semibold text-indigo-700 bg-white border border-indigo-300 hover:bg-indigo-50 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Simpan &amp; Tutup
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 h-8 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Simpan &amp; Tambah Lagi</span>
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                KPI Bersama ({overview.sharedKpis.length})
              </div>
              {overview.sharedTotalWeight > 0 && (
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full border tabular-nums ${
                    Math.abs(overview.sharedTotalWeight - 100) < 0.01
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {Math.abs(overview.sharedTotalWeight - 100) < 0.01
                    ? "Total Bobot: 100%"
                    : `Total Bobot: ${overview.sharedTotalWeight}% (ideal 100%)`}
                </span>
              )}
            </div>
            {canManageSharedKpi && onSaveKpis && (
              <button
                type="button"
                onClick={() => openAddFormWithScope("SHARED")}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah KPI Bersama</span>
              </button>
            )}
          </div>
          {overview.sharedKpis.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 text-center space-y-2">
              <div>Belum ada KPI Bersama terdaftar.</div>
              {canManageSharedKpi && onSaveKpis && (
                <button
                  type="button"
                  onClick={() => openAddFormWithScope("SHARED")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah KPI Bersama</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {overview.sharedKpis.map((kpi, idx) => renderKpiRow(kpi, idx))}
            </div>
          )}
        </div>

        <div className="xl:col-span-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                KPI per Divisi ({overview.departmentKpis.length})
              </div>
              {overview.departmentTotalWeight > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full border bg-teal-50 text-teal-700 border-teal-200 tabular-nums">
                  Total Bobot: {overview.departmentTotalWeight}%
                </span>
              )}
            </div>
            {canAddAnyKpi && onSaveKpis && (
              <button
                type="button"
                onClick={() =>
                  openAddFormWithScope(
                    editableDepartment || departments[0] || "SHARED"
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah KPI Divisi</span>
              </button>
            )}
          </div>
          {overview.departmentKpis.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 text-center">
              Belum ada KPI Divisi terdaftar.
            </div>
          ) : (
            <div className="space-y-2.5">
              {overview.departmentKpis.map((kpi, idx) => renderKpiRow(kpi, idx))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
