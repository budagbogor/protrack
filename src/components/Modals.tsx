import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Check,
  History,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  ActionTask,
  Department,
  PMBOK_PHASES,
  PRIORITY_OPTIONS,
  PmbokPhase,
  ProjectConfig,
  TaskPriority,
  TaskStatus,
} from "../types/actionPlan";
import { clampDateToRange, formatDateIndo } from "../utils/trackerAnalytics";
import { StatusIndicator } from "./StatusBadge";

interface UpdateProgressModalProps {
  task: ActionTask | null;
  simulatedDate: string;
  onClose: () => void;
  onSave: (
    taskId: string,
    payload: {
      progress: number;
      status: TaskStatus;
      note: string;
      blockerNote: string;
      updatedBy: string;
    }
  ) => void;
}

export function UpdateProgressModal({
  task,
  simulatedDate,
  onClose,
  onSave,
}: UpdateProgressModalProps) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<TaskStatus>("In Progress");
  const [note, setNote] = useState("");
  const [blockerNote, setBlockerNote] = useState("");
  const [updatedBy, setUpdatedBy] = useState("");

  useEffect(() => {
    if (task) {
      setProgress(task.progress);
      setStatus(task.status);
      setNote(task.lastUpdateNote || "");
      setBlockerNote(task.blockerNote || "");
      setUpdatedBy(task.pic);
    }
  }, [task]);

  if (!task) return null;

  const handleProgressChange = (val: number) => {
    setProgress(val);
    if (val === 100) {
      setStatus("Completed");
    } else if (val === 0 && status === "Completed") {
      setStatus("Not Started");
    } else if (val > 0 && status === "Not Started") {
      setStatus("In Progress");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(task.id, {
      progress,
      status,
      note: note.trim() || "Pembaruan progres rencana kerja.",
      blockerNote: blockerNote.trim(),
      updatedBy: updatedBy.trim() || task.pic,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-update-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">{task.id}</span>
              <span aria-hidden="true">·</span>
              <span>{task.department}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">{task.phase}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Tenggat {formatDateIndo(task.deadline, true)}
              </span>
            </div>
            <h2
              id="modal-update-title"
              className="mt-1 text-base font-semibold text-slate-900 leading-snug"
            >
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors shrink-0"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="progress-range"
                className="text-sm font-medium text-slate-800"
              >
                Persentase Realisasi
              </label>
              <span className="font-mono text-xl font-bold text-blue-700 tabular-nums">
                {progress}%
              </span>
            </div>
            <input
              id="progress-range"
              type="range"
              min={0}
              max={100}
              step={5}
              value={progress}
              onChange={(e) => handleProgressChange(Number(e.target.value))}
              className="w-full progress-slider"
            />
            <div className="flex flex-wrap items-center gap-2">
              {[0, 25, 50, 75, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleProgressChange(preset)}
                  className={`px-3 py-1 text-xs font-mono font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                    progress === preset
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="task-status-select"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Status Pelaksanaan
              </label>
              <select
                id="task-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                <option value="Not Started">Belum Mulai (Not Started)</option>
                <option value="In Progress">Sedang Berjalan (In Progress)</option>
                <option value="At Risk">Berisiko / Tertunda (At Risk)</option>
                <option value="Overdue">Terlambat / Terkendala (Overdue)</option>
                <option value="Completed">Selesai (Completed)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="updated-by-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Diperbarui Oleh (PIC)
              </label>
              <input
                id="updated-by-input"
                type="text"
                value={updatedBy}
                onChange={(e) => setUpdatedBy(e.target.value)}
                placeholder="Nama penanggung jawab"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="update-note-input"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Catatan Realisasi Terkini
            </label>
            <textarea
              id="update-note-input"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ringkasan pencapaian terkini"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="blocker-note-input"
              className="flex items-center gap-1.5 text-sm font-medium text-slate-700 mb-1.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span>Kendala / Hambatan (Opsional)</span>
            </label>
            <textarea
              id="blocker-note-input"
              rows={2}
              value={blockerNote}
              onChange={(e) => setBlockerNote(e.target.value)}
              placeholder="Catat kendala teknis atau operasional apabila ada"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mb-2.5">
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Riwayat Pembaruan ({task.logs.length})</span>
            </div>
            {task.logs.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Belum ada riwayat pembaruan.
              </p>
            ) : (
              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {task.logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 py-2 px-3 bg-slate-50 border border-slate-200/80 rounded-lg text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-slate-700 font-medium">
                        <span>{log.updatedBy}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {log.timestamp}
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{log.note}</p>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {log.previousProgress}% → {log.newProgress}%
                      </span>
                      <div>
                        <StatusIndicator status={log.status} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Tanggal acuan: {formatDateIndo(simulatedDate, true)}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Simpan</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TaskFormModalProps {
  isOpen: boolean;
  editingTask: ActionTask | null;
  departments: string[];
  defaultDepartment: Department;
  projectConfig: ProjectConfig;
  onQuickAddDepartment: (name: string) => boolean;
  onClose: () => void;
  onSubmit: (
    data: Omit<ActionTask, "id" | "logs" | "lastUpdatedAt" | "lastUpdatedBy">,
    existingId?: string
  ) => void;
}

export function TaskFormModal({
  isOpen,
  editingTask,
  departments,
  defaultDepartment,
  projectConfig,
  onQuickAddDepartment,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState<Department>(defaultDepartment);
  const [phase, setPhase] = useState<PmbokPhase>("Eksekusi");
  const [pic, setPic] = useState("");
  const [startDate, setStartDate] = useState(projectConfig.startDate);
  const [deadline, setDeadline] = useState(projectConfig.endDate);
  const [priority, setPriority] = useState<TaskPriority>(projectConfig.defaultPriority);
  const [status, setStatus] = useState<TaskStatus>("Not Started");
  const [progress, setProgress] = useState(0);
  const [lastUpdateNote, setLastUpdateNote] = useState("");
  const [blockerNote, setBlockerNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [addingDeptInline, setAddingDeptInline] = useState(false);
  const [newDeptName, setNewDeptName] = useState("");

  useEffect(() => {
    if (isOpen) {
      setErrorMsg("");
      setAddingDeptInline(false);
      setNewDeptName("");
      if (editingTask) {
        setTitle(editingTask.title);
        setDescription(editingTask.description);
        setDepartment(editingTask.department);
        setPhase(editingTask.phase || "Eksekusi");
        setPic(editingTask.pic);
        setStartDate(editingTask.startDate);
        setDeadline(editingTask.deadline);
        setPriority(editingTask.priority);
        setStatus(editingTask.status);
        setProgress(editingTask.progress);
        setLastUpdateNote(editingTask.lastUpdateNote);
        setBlockerNote(editingTask.blockerNote || "");
      } else {
        setTitle("");
        setDescription("");
        setDepartment(
          departments.includes(defaultDepartment)
            ? defaultDepartment
            : departments[0] || "Operation"
        );
        setPhase("Perencanaan");
        setPic("");
        setStartDate(
          clampDateToRange("2027-02-10", projectConfig.startDate, projectConfig.endDate)
        );
        setDeadline(
          clampDateToRange("2027-03-10", projectConfig.startDate, projectConfig.endDate)
        );
        setPriority(projectConfig.defaultPriority);
        setStatus("Not Started");
        setProgress(0);
        setLastUpdateNote("Rencana kerja terdaftar.");
        setBlockerNote("");
      }
    }
  }, [isOpen, editingTask, defaultDepartment, departments, projectConfig]);

  if (!isOpen) return null;

  const handleInlineAddDept = () => {
    const trimmed = newDeptName.trim();
    if (!trimmed) {
      setErrorMsg("Nama departemen atau divisi wajib diisi.");
      return;
    }
    const created = onQuickAddDepartment(trimmed);
    if (created) {
      setDepartment(trimmed);
      setNewDeptName("");
      setAddingDeptInline(false);
      setErrorMsg("");
    } else {
      setErrorMsg(`Departemen "${trimmed}" sudah terdaftar.`);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !pic.trim()) {
      setErrorMsg("Nama rencana kerja dan PIC penanggung jawab wajib diisi.");
      return;
    }
    if (startDate > deadline) {
      setErrorMsg("Tanggal mulai tidak boleh melebihi rencana selesai.");
      return;
    }
    onSubmit(
      {
        title: title.trim(),
        description:
          description.trim() ||
          `Persiapan operasional lintas departemen menuju Go-Live ${formatDateIndo(projectConfig.goLiveDate, true)}.`,
        department,
        phase,
        pic: pic.trim(),
        startDate,
        deadline,
        progress,
        status: progress === 100 ? "Completed" : status,
        priority,
        lastUpdateNote:
          lastUpdateNote.trim() || "Menunggu pembaruan progres dari PIC.",
        blockerNote: blockerNote.trim() || undefined,
      },
      editingTask?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-task-form-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <h2
            id="modal-task-form-title"
            className="text-base font-semibold text-slate-900"
          >
            {editingTask
              ? `Ubah Rencana Kerja (${editingTask.id})`
              : "Tambah Rencana Kerja Departemen"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Tutup form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Nama Rencana Kerja
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Kurasi SKU Promo Pembukaan & Display Gerai"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Deskripsi & Target Keluaran
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan target keluaran utama"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  Departemen / Divisi
                </label>
                <button
                  type="button"
                  onClick={() => setAddingDeptInline((v) => !v)}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  {addingDeptInline ? "Batal" : "+ Divisi Baru"}
                </button>
              </div>
              {addingDeptInline ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Nama divisi baru"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button
                    type="button"
                    onClick={handleInlineAddDept}
                    className="px-2.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shrink-0"
                  >
                    Tambah
                  </button>
                </div>
              ) : (
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                PIC (Penanggung Jawab)
              </label>
              <input
                type="text"
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Nama lengkap penanggung jawab"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Fase PMBOK
            </label>
            <select
              value={phase}
              onChange={(e) => setPhase(e.target.value as PmbokPhase)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              {PMBOK_PHASES.map((ph, idx) => (
                <option key={ph} value={ph}>
                  0{idx + 1}. {ph}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Waktu Mulai
              </label>
              <input
                type="date"
                min={projectConfig.startDate}
                max={projectConfig.endDate}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Rencana Selesai
              </label>
              <input
                type="date"
                min={projectConfig.startDate}
                max={projectConfig.endDate}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Prioritas
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                <option value="Not Started">Belum Mulai</option>
                <option value="In Progress">Sedang Berjalan</option>
                <option value="At Risk">Berisiko</option>
                <option value="Overdue">Terlambat</option>
                <option value="Completed">Selesai</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Progres Awal (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={progress}
                onChange={(e) =>
                  setProgress(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Catatan Terkini
            </label>
            <input
              type="text"
              value={lastUpdateNote}
              onChange={(e) => setLastUpdateNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Kendala / Hambatan (Opsional)
            </label>
            <input
              type="text"
              value={blockerNote}
              onChange={(e) => setBlockerNote(e.target.value)}
              placeholder="Kosongkan apabila tidak ada kendala"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              {editingTask ? "Simpan Perubahan" : "Simpan Rencana"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DepartmentModalProps {
  isOpen: boolean;
  departments: string[];
  tasks: ActionTask[];
  onClose: () => void;
  onAddDepartment: (name: string) => boolean;
  onRemoveDepartment: (name: string) => boolean;
}

export function DepartmentModal({
  isOpen,
  departments,
  tasks,
  onClose,
  onAddDepartment,
  onRemoveDepartment,
}: DepartmentModalProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setName("");
      setError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Nama departemen atau divisi wajib diisi.");
      return;
    }
    const ok = onAddDepartment(trimmed);
    if (ok) {
      setName("");
      setError("");
    } else {
      setError(`Departemen "${trimmed}" sudah terdaftar.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-dept-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2
              id="modal-dept-title"
              className="text-base font-semibold text-slate-900"
            >
              Kelola Departemen & Divisi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Tutup modal departemen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <form onSubmit={handleAdd} className="space-y-2">
            <label
              htmlFor="new-dept-input"
              className="block text-sm font-medium text-slate-700"
            >
              Tambah Departemen / Divisi Baru
            </label>
            <div className="flex items-center gap-2">
              <input
                id="new-dept-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder="Contoh: Legal & Compliance, Finance"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah</span>
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </form>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500">
              Departemen Terdaftar ({departments.length})
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {departments.map((dept) => {
                const count = tasks.filter((t) => t.department === dept).length;
                return (
                  <div
                    key={dept}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white text-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900">{dept}</span>
                      <span className="ml-2 text-xs font-mono text-slate-500 tabular-nums">
                        ({count} item)
                      </span>
                    </div>
                    {count === 0 && departments.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => onRemoveDepartment(dept)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Hapus departemen"
                        aria-label={`Hapus ${dept}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {count > 0 ? "Aktif" : "Default"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DataManagementModalProps {
  isOpen: boolean;
  totalTasks: number;
  onClose: () => void;
  onExportCSV: () => void;
  onExportJSON: () => void;
  onImportClick: () => void;
  onClearAll: (resetDepartments: boolean) => void;
  onRestoreSeed: () => void;
}

export function DataManagementModal({
  isOpen,
  totalTasks,
  onClose,
  onExportCSV,
  onExportJSON,
  onImportClick,
  onClearAll,
  onRestoreSeed,
}: DataManagementModalProps) {
  const [resetDepts, setResetDepts] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setResetDepts(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-reset-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <h2
            id="modal-reset-title"
            className="text-base font-semibold text-slate-900"
          >
            Cadangan & Reset Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Tutup modal data"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Ekspor & Impor ({totalTasks} item)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onExportCSV}
                className="px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100/70 transition-colors"
              >
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={onExportJSON}
                className="px-3 py-2 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100/70 transition-colors"
              >
                Ekspor JSON
              </button>
              <button
                type="button"
                onClick={onImportClick}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Impor JSON
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Pengaturan Ulang Basis Data
            </div>

            <div className="p-4 rounded-lg border border-red-200 bg-red-50/50 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-red-900">
                  Kosongkan Seluruh Rencana Kerja
                </h3>
                <p className="text-xs text-red-800/80 mt-1">
                  Menghapus seluruh data saat ini menjadi 0 item untuk pengisian data baru.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetDepts}
                  onChange={(e) => setResetDepts(e.target.checked)}
                  className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span>Kembalikan daftar departemen ke konfigurasi awal (6 departemen)</span>
              </label>

              <button
                type="button"
                onClick={() => onClearAll(resetDepts)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hapus Semua Data Sekarang</span>
              </button>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Data Simulasi Awal
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Memuat 20 data simulasi awal.
                </p>
              </div>
              <button
                type="button"
                onClick={onRestoreSeed}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Muat Data Simulasi
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
