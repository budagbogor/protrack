import React, { useEffect, useState } from "react";
import { NumericInput } from "./NumericInput";
import {
  Building2,
  Calendar,
  Check,
  Sliders,
  UserCheck,
} from "lucide-react";
import {
  DEFAULT_PROJECT_CONFIG,
  PRIORITY_OPTIONS,
  ProjectConfig,
  TaskPriority,
  WORKDAYS_LABELS,
  WorkdaysMode,
} from "../types/actionPlan";
import {
  addDaysToDate,
  addMonthsToDate,
  countWorkdays,
  diffDays,
  formatDateIndo,
} from "../utils/trackerAnalytics";

interface ProjectSettingsProps {
  config: ProjectConfig;
  departmentsCount: number;
  tasksCount: number;
  onSaveConfig: (next: ProjectConfig) => void;
  onOpenDeptManager: () => void;
}

const DURATION_PRESETS: Array<{ label: string; months: number }> = [
  { label: "3 Bulan", months: 3 },
  { label: "6 Bulan", months: 6 },
  { label: "1 Tahun", months: 12 },
  { label: "2 Tahun", months: 24 },
  { label: "3 Tahun", months: 36 },
];

export function ProjectSettings({
  config,
  departmentsCount,
  tasksCount,
  onSaveConfig,
  onOpenDeptManager,
}: ProjectSettingsProps) {
  const [form, setForm] = useState<ProjectConfig>(config);
  const [errorMsg, setErrorMsg] = useState("");
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    setForm(config);
    setIsDirty(false);
    setErrorMsg("");
  }, [config]);

  const updateField = <K extends keyof ProjectConfig>(
    key: K,
    value: ProjectConfig[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setErrorMsg("");
  };

  const applyDurationPreset = (months: number) => {
    const start = form.startDate || DEFAULT_PROJECT_CONFIG.startDate;
    const end = addDaysToDate(addMonthsToDate(start, months), -1);
    const goLive = addDaysToDate(end, 1);
    const startYear = start.slice(0, 4);
    const endYear = end.slice(0, 4);
    const periodLabel =
      months === 3
        ? `Kuartal ${startYear}`
        : months === 6
        ? `Semester ${startYear}`
        : months === 12
        ? `Tahun ${startYear}`
        : `Periode ${startYear}–${endYear}`;

    setForm((prev) => ({
      ...prev,
      endDate: end,
      goLiveDate: goLive,
      programPeriodLabel: periodLabel,
    }));
    setIsDirty(true);
    setErrorMsg("");
  };

  const totalCalendarDays =
    form.startDate && form.endDate && form.startDate <= form.endDate
      ? diffDays(form.startDate, form.endDate) + 1
      : 0;

  const totalWorkdays =
    form.startDate && form.endDate && form.startDate <= form.endDate
      ? countWorkdays(form.startDate, form.endDate, form.workdays)
      : 0;

  const gapToGoLive =
    form.endDate && form.goLiveDate && form.endDate <= form.goLiveDate
      ? diffDays(form.endDate, form.goLiveDate)
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.projectTitle.trim()) {
      setErrorMsg("Judul proyek wajib diisi.");
      return;
    }
    if (!form.projectLead.trim()) {
      setErrorMsg("PIC utama proyek wajib diisi.");
      return;
    }
    if (!form.startDate || !form.endDate || !form.goLiveDate) {
      setErrorMsg("Seluruh tanggal kalender proyek wajib diisi.");
      return;
    }
    if (form.startDate > form.endDate) {
      setErrorMsg("Tanggal mulai proyek tidak boleh melebihi tanggal akhir proyek.");
      return;
    }
    if (form.endDate > form.goLiveDate) {
      setErrorMsg("Tanggal akhir pelaksanaan tidak boleh melebihi target selesai / Go-Live.");
      return;
    }

    onSaveConfig({
      ...form,
      projectTitle: form.projectTitle.trim(),
      projectCode: form.projectCode.trim() || DEFAULT_PROJECT_CONFIG.projectCode,
      programPeriodLabel:
        form.programPeriodLabel.trim() || DEFAULT_PROJECT_CONFIG.programPeriodLabel,
      projectDescription: form.projectDescription.trim(),
      sharedGoal: (form.sharedGoal || "").trim(),
      projectLead: form.projectLead.trim(),
      projectLeadContact: form.projectLeadContact.trim(),
      sponsorName: form.sponsorName.trim() || DEFAULT_PROJECT_CONFIG.sponsorName,
      dueSoonDays: Math.min(60, Math.max(1, Number(form.dueSoonDays) || 3)),
      behindTolerancePct: Math.min(
        50,
        Math.max(5, Number(form.behindTolerancePct) || 15)
      ),
      criticalWindowDays: Math.min(
        60,
        Math.max(1, Number(form.criticalWindowDays) || 7)
      ),
    });
    setIsDirty(false);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Pengaturan & Konfigurasi Proyek
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
            {config.projectCode} · {formatDateIndo(config.startDate, true)} –{" "}
            {formatDateIndo(config.endDate, true)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isDirty ? "Simpan Perubahan" : "Simpan Konfigurasi"}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-xl">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
      {/* 1. Identitas & Piagam Proyek Ringkas (PMBOK Inisiasi) */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Sliders className="w-4 h-4 text-blue-600" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">
            Piagam Proyek Ringkas & Identitas
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="cfg-title"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Judul Proyek / Program
            </label>
            <input
              id="cfg-title"
              type="text"
              value={form.projectTitle}
              onChange={(e) => updateField("projectTitle", e.target.value)}
              placeholder="Contoh: Transformasi Sistem ERP 2027"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cfg-code"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Kode Referensi Proyek
            </label>
            <input
              id="cfg-code"
              type="text"
              value={form.projectCode}
              onChange={(e) => updateField("projectCode", e.target.value)}
              placeholder="PRJ-2027-01"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="cfg-type"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Jenis Proyek
            </label>
            <select
              id="cfg-type"
              value={form.projectType || "Umum"}
              onChange={(e) => updateField("projectType", e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              <option value="Umum">Proyek Umum</option>
              <option value="Produk / IT">Produk / IT &amp; Software</option>
              <option value="Operasional / Buka Cabang">Operasional / Buka Cabang</option>
              <option value="Konstruksi">Konstruksi &amp; Infrastruktur</option>
              <option value="Marketing / Event">Marketing / Campaign / Event</option>
              <option value="Kustom">Kustom</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="cfg-period-label"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Label Periode
            </label>
            <input
              id="cfg-period-label"
              type="text"
              value={form.programPeriodLabel}
              onChange={(e) => updateField("programPeriodLabel", e.target.value)}
              placeholder="Tahun 2027"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="cfg-desc"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tujuan & Ruang Lingkup Proyek (Project Charter)
            </label>
            <input
              id="cfg-desc"
              type="text"
              value={form.projectDescription}
              onChange={(e) => updateField("projectDescription", e.target.value)}
              placeholder="Sasaran utama dan batasan ruang lingkup proyek"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="cfg-shared-goal"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tujuan Bersama (Shared Goal / KPI Utama Lintas Divisi)
            </label>
            <input
              id="cfg-shared-goal"
              type="text"
              value={form.sharedGoal || ""}
              onChange={(e) => updateField("sharedGoal", e.target.value)}
              placeholder="Contoh: 100% kesiapan Go-Live tepat waktu & 500 pelanggan pertama di kuartal berjalan"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600"
            />
          </div>
        </div>
      </section>

      {/* 2. Penanggung Jawab & Divisi */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Penanggung Jawab Proyek (PIC) & Tata Kelola
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenDeptManager}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Kelola Divisi ({departmentsCount})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="cfg-lead"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Project Manager / PIC Utama
            </label>
            <input
              id="cfg-lead"
              type="text"
              value={form.projectLead}
              onChange={(e) => updateField("projectLead", e.target.value)}
              placeholder="Nama Project Manager"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cfg-contact"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Email / Kontak Koordinator
            </label>
            <input
              id="cfg-contact"
              type="text"
              value={form.projectLeadContact}
              onChange={(e) => updateField("projectLeadContact", e.target.value)}
              placeholder="pmo@perusahaan.co.id"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-sponsor"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Project Sponsor
            </label>
            <input
              id="cfg-sponsor"
              type="text"
              value={form.sponsorName}
              onChange={(e) => updateField("sponsorName", e.target.value)}
              placeholder="Komite Eksekutif / Direksi"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="cfg-wa-group"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              ID Grup WhatsApp Proyek (Fonnte — Opsional)
            </label>
            <input
              id="cfg-wa-group"
              type="text"
              value={form.whatsappGroupId || ""}
              onChange={(e) => updateField("whatsappGroupId", e.target.value.trim())}
              placeholder="Contoh: 120363xxxxxx@g.us (kosongkan jika memakai default FONNTE_GROUP_ID di .env)"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Ambil ID Grup dari menu <strong>Analisis &amp; Pengingat → Email, WA &amp; Autopilot → Ambil Daftar Grup WA</strong> setelah nomor bot terhubung di Fonnte.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Kalender & Rentang Waktu Fleksibel */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Kalender & Rentang Waktu Proyek
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DURATION_PRESETS.map((preset) => (
              <button
                key={preset.months}
                type="button"
                onClick={() => applyDurationPreset(preset.months)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cfg-start"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tanggal Mulai Proyek
            </label>
            <input
              id="cfg-start"
              type="date"
              value={form.startDate}
              onChange={(e) => updateField("startDate", e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cfg-end"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Batas Akhir Pelaksanaan
            </label>
            <input
              id="cfg-end"
              type="date"
              value={form.endDate}
              onChange={(e) => updateField("endDate", e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cfg-golive"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Target Selesai / Go-Live
            </label>
            <input
              id="cfg-golive"
              type="date"
              value={form.goLiveDate}
              onChange={(e) => updateField("goLiveDate", e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cfg-workdays"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Kalender Hari Kerja
            </label>
            <select
              id="cfg-workdays"
              value={form.workdays}
              onChange={(e) =>
                updateField("workdays", e.target.value as WorkdaysMode)
              }
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              {(Object.keys(WORKDAYS_LABELS) as WorkdaysMode[]).map((mode) => (
                <option key={mode} value={mode}>
                  {WORKDAYS_LABELS[mode]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-lg flex items-center justify-between">
            <span className="text-slate-600">Durasi Kalender</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {totalCalendarDays} hari
            </span>
          </div>
          <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-lg flex items-center justify-between">
            <span className="text-slate-600">Hari Kerja Efektif</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {totalWorkdays} hari kerja
            </span>
          </div>
          <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-lg flex items-center justify-between">
            <span className="text-slate-600">Jeda ke Target Go-Live</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {gapToGoLive !== null ? `${gapToGoLive} hari` : "-"}
            </span>
          </div>
        </div>
      </section>

      {/* 4. Ambang Pemantauan & Evaluasi */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Parameter Evaluasi &amp; Ambang Risiko
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            {tasksCount} rencana kerja aktif
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cfg-duesoon"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Peringatan Tenggat (H-N Hari)
            </label>
            <NumericInput
              id="cfg-duesoon"
              integer
              min={1}
              max={60}
              value={form.dueSoonDays}
              fallbackValue={3}
              placeholder="3"
              onValueChange={(next) => updateField("dueSoonDays", next)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-behind"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Toleransi Keterlambatan (%)
            </label>
            <NumericInput
              id="cfg-behind"
              integer
              min={5}
              max={50}
              value={form.behindTolerancePct}
              fallbackValue={15}
              placeholder="15"
              onValueChange={(next) => updateField("behindTolerancePct", next)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-critical"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Jendela Critical Path (Hari)
            </label>
            <NumericInput
              id="cfg-critical"
              integer
              min={1}
              max={60}
              value={form.criticalWindowDays}
              fallbackValue={7}
              placeholder="7"
              onValueChange={(next) => updateField("criticalWindowDays", next)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-prio"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Prioritas Default Rencana Baru
            </label>
            <select
              id="cfg-prio"
              value={form.defaultPriority}
              onChange={(e) =>
                updateField("defaultPriority", e.target.value as TaskPriority)
              }
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
      </div>
    </form>
  );
}
