import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  KeyRound,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { NumericInput } from "./NumericInput";
import type { ActionTask, AppSessionUser, TeamMember } from "../types/actionPlan";
import { UserManagementPanel, type UserPrefillData } from "./UserManagementPanel";

interface ProjectMembersViewProps {
  projectTitle: string;
  members: TeamMember[];
  departments: string[];
  tasks: ActionTask[];
  currentUser?: AppSessionUser | null;
  readOnly?: boolean;
  onAddMember: (member: Omit<TeamMember, "id">) => void;
  onUpdateMember: (member: TeamMember) => void;
  onDeleteMember: (id: string) => void;
  onOpenUpdateModal?: (task: ActionTask) => void;
}

function normalizeWaDigits(raw?: string): string {
  const digits = (raw || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

function isEmailValid(raw?: string): boolean {
  const val = (raw || "").trim();
  return val.length > 4 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
}

export function ProjectMembersView({
  projectTitle,
  members,
  departments,
  tasks,
  currentUser,
  readOnly = false,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onOpenUpdateModal,
}: ProjectMembersViewProps) {
  const [loginPrefill, setLoginPrefill] = useState<UserPrefillData | null>(null);
  const canManageUsers =
    !readOnly &&
    Boolean(currentUser && (currentUser.role === "super_admin" || currentUser.role === "admin"));
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState(departments[0] || "Operation");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [capacityPct, setCapacityPct] = useState(100);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<TeamMember | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const getMemberTasks = (memberName: string) => {
    const q = memberName.trim().toLowerCase();
    if (!q) return [];
    return tasks.filter(
      (t) =>
        t.pic.trim().toLowerCase() === q ||
        t.pic.toLowerCase().includes(q) ||
        (t.assignees || []).some((a) => a.trim().toLowerCase() === q)
    );
  };

  const getActiveTasks = (memberName: string) =>
    getMemberTasks(memberName).filter((t) => t.status !== "Completed");

  // Detect PICs used in tasks that are not yet registered in this project's member list
  const unregisteredPics = useMemo(() => {
    const memberNamesLower = new Set(members.map((m) => m.name.trim().toLowerCase()));
    const map = new Map<string, { name: string; department: string; count: number }>();
    for (const t of tasks) {
      const picName = (t.pic || "").trim();
      if (!picName || picName === "-") continue;
      const key = picName.toLowerCase();
      if (memberNamesLower.has(key)) continue;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          name: picName,
          department: t.department || departments[0] || "Operation",
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [members, tasks, departments]);

  const stats = useMemo(() => {
    const readyEmail = members.filter((m) => isEmailValid(m.email)).length;
    const readyWa = members.filter((m) => normalizeWaDigits(m.phone).length >= 8).length;
    const totalActiveTasks = tasks.filter((t) => t.status !== "Completed").length;
    return {
      totalMembers: members.length,
      readyEmail,
      readyWa,
      totalActiveTasks,
    };
  }, [members, tasks]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (deptFilter !== "ALL" && m.department !== deptFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q) ||
        (m.phone || "").toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, deptFilter]);

  const handlePrefillUnregistered = (picName: string, picDept: string) => {
    setName(picName);
    setDepartment(departments.includes(picDept) ? picDept : departments[0] || "Operation");
    setRole("PIC Proyek");
    setFormError(null);
    const inputEl = document.getElementById("member-name-input");
    inputEl?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      document.getElementById("member-email-input")?.focus();
    }, 250);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError("Nama lengkap member wajib diisi.");
      return;
    }
    const exists = members.some(
      (m) => m.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (exists) {
      setFormError(`Member "${trimmedName}" sudah terdaftar di proyek ini.`);
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !isEmailValid(trimmedEmail)) {
      setFormError("Format alamat email tidak valid.");
      return;
    }

    onAddMember({
      name: trimmedName,
      role: role.trim() || "PIC Proyek",
      department: department || departments[0] || "Operation",
      email: trimmedEmail || undefined,
      phone: phone.trim() || undefined,
      capacityPct: Math.min(100, Math.max(10, Number(capacityPct) || 100)),
      notes: notes.trim() || undefined,
    });
    setName("");
    setRole("");
    setEmail("");
    setPhone("");
    setCapacityPct(100);
    setNotes("");
    setFormError(null);
  };

  const handleSaveEdit = () => {
    if (!editDraft) return;
    const trimmedName = editDraft.name.trim();
    if (!trimmedName) {
      setEditError("Nama member tidak boleh kosong.");
      return;
    }
    const duplicate = members.some(
      (m) =>
        m.id !== editDraft.id &&
        m.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      setEditError(`Nama "${trimmedName}" sudah digunakan member lain.`);
      return;
    }
    const trimmedEmail = (editDraft.email || "").trim();
    if (trimmedEmail && !isEmailValid(trimmedEmail)) {
      setEditError("Format alamat email tidak valid.");
      return;
    }
    onUpdateMember({
      ...editDraft,
      name: trimmedName,
      role: editDraft.role.trim() || "PIC Proyek",
      email: trimmedEmail || undefined,
      phone: (editDraft.phone || "").trim() || undefined,
      capacityPct: Math.min(100, Math.max(10, Number(editDraft.capacityPct) || 100)),
      notes: (editDraft.notes || "").trim() || undefined,
    });
    setEditingId(null);
    setEditDraft(null);
    setEditError(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Intro + KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5">
          <div className="text-xs font-medium text-slate-500">Total Member</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.totalMembers}
            </span>
            <span className="text-[11px] text-slate-500 truncate">
              di proyek ini
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5">
          <div className="text-xs font-medium text-slate-500">Siap Email Otomatis</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {stats.readyEmail}
            </span>
            <span className="text-[11px] text-slate-500">
              /{stats.totalMembers} lengkap
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5">
          <div className="text-xs font-medium text-slate-500">Siap WhatsApp</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
              {stats.readyWa}
            </span>
            <span className="text-[11px] text-slate-500">
              /{stats.totalMembers} lengkap
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5">
          <div className="text-xs font-medium text-slate-500">Tugas Aktif</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.totalActiveTasks}
            </span>
            <span className="text-[11px] text-slate-500">belum tuntas</span>
          </div>
        </div>
      </section>

      {/* Unregistered PICs Smart Banner */}
      {!readOnly && unregisteredPics.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-900">
                {unregisteredPics.length} PIC di Action Plan Belum Terdaftar di Member Proyek
              </div>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Daftarkan agar Agen AI, Email otomatis (Resend), dan pengingat WhatsApp memiliki alamat kontak yang lengkap.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pl-6">
            {unregisteredPics.map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => handlePrefillUnregistered(item.name, item.department)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                <UserPlus className="w-3 h-3 text-amber-700" />
                <span>+ Daftarkan {item.name}</span>
                <span className="text-[10px] font-mono text-amber-600">
                  ({item.count} tugas)
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Manual Add Member Form */}
      {!readOnly && (
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-600" />
              <span>Tambah Member Proyek</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan penanggung jawab proyek{" "}
              <strong className="text-slate-700">{projectTitle}</strong> secara manual beserta kontak Email &amp; WhatsApp.
            </p>
          </div>
        </div>

        {formError && (
          <div className="px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
            {formError}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="member-name-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Nama Lengkap <span className="text-red-500">*</span>
              </label>
              <input
                id="member-name-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="member-role-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Jabatan / Peran
              </label>
              <input
                id="member-role-input"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Contoh: Lead Operasional"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="member-dept-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Departemen / Divisi
              </label>
              <select
                id="member-dept-input"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-4">
              <label
                htmlFor="member-email-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Alamat Email (Resend / Autopilot)
              </label>
              <input
                id="member-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@perusahaan.com"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="member-phone-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                No. WhatsApp
              </label>
              <input
                id="member-phone-input"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="62812... / 0812..."
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="member-capacity-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Alokasi (%)
              </label>
              <NumericInput
                id="member-capacity-input"
                integer
                min={10}
                max={100}
                value={capacityPct}
                fallbackValue={100}
                placeholder="100"
                onValueChange={setCapacityPct}
                className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="member-notes-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Catatan / Tanggung Jawab
              </label>
              <input
                id="member-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Opsional"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah ke Proyek</span>
            </button>
          </div>
        </form>
      </section>
      )}

      {/* Member Directory */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Daftar Member Proyek ({filteredMembers.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, email, WA..."
                className="h-8 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 w-48"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="Filter Departemen Member"
              className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Divisi</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredMembers.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-700">
              {members.length === 0
                ? "Belum ada member terdaftar di proyek ini."
                : "Tidak ada member yang sesuai dengan pencarian."}
            </p>
            <p className="text-[11px] text-slate-500">
              Gunakan form di atas untuk menambahkan penanggung jawab proyek beserta alamat Email dan nomor WhatsApp-nya.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredMembers.map((m) => {
              const memberTasks = getMemberTasks(m.name);
              const activeTasks = getActiveTasks(m.name);
              const utilizationPct = Math.min(100, Math.round((activeTasks.length / 4) * 100));
              const waDigits = normalizeWaDigits(m.phone);
              const hasValidEmail = isEmailValid(m.email);
              const isEditing = editingId === m.id && editDraft;

              return (
                <div key={m.id} className="p-4 hover:bg-slate-50/40 transition-colors">
                  {isEditing ? (
                    <div className="space-y-3 bg-blue-50/40 p-3.5 rounded-lg border border-blue-200">
                      {editError && (
                        <div className="text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded">
                          {editError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={editDraft.name}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, name: e.target.value })
                          }
                          placeholder="Nama lengkap *"
                          className="h-8 px-2.5 text-xs bg-white border border-blue-400 rounded-md"
                        />
                        <input
                          type="text"
                          value={editDraft.role}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, role: e.target.value })
                          }
                          placeholder="Jabatan / Peran"
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                        <select
                          value={editDraft.department}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, department: e.target.value })
                          }
                          className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          {departments.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="email"
                          value={editDraft.email || ""}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, email: e.target.value })
                          }
                          placeholder="Email"
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                        <input
                          type="text"
                          value={editDraft.phone || ""}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, phone: e.target.value })
                          }
                          placeholder="No. WhatsApp"
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                        <NumericInput
                          integer
                          min={10}
                          max={100}
                          value={editDraft.capacityPct ?? 100}
                          fallbackValue={100}
                          onValueChange={(next) =>
                            setEditDraft({
                              ...editDraft,
                              capacityPct: next,
                            })
                          }
                          placeholder="Alokasi %"
                          className="h-8 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                        />
                        <input
                          type="text"
                          value={editDraft.notes || ""}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, notes: e.target.value })
                          }
                          placeholder="Catatan / Tanggung jawab"
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="h-8 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Simpan Perubahan
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                            setEditError(null);
                          }}
                          className="h-8 px-3 text-xs text-slate-600 bg-white border border-slate-300 rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{m.name}</span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {m.role}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                            {m.department}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            Alokasi {m.capacityPct ?? 100}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {hasValidEmail ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <Mail className="w-3.5 h-3.5" />
                              <span>{m.email}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 text-[11px]">
                              <Mail className="w-3.5 h-3.5" />
                              <span>Email belum diisi</span>
                            </span>
                          )}

                          {waDigits ? (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-mono text-[11px]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{m.phone}</span>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400 text-[11px]">
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>No. WA belum diisi</span>
                            </span>
                          )}
                        </div>

                        {m.notes && (
                          <p className="text-xs text-slate-600">{m.notes}</p>
                        )}

                        {memberTasks.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {memberTasks.slice(0, 5).map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => onOpenUpdateModal?.(t)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded border cursor-pointer ${
                                  t.status === "Completed"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : t.status === "Overdue"
                                    ? "bg-red-50 text-red-700 border-red-200"
                                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400"
                                }`}
                                title={`Klik untuk buka detail ${t.id}`}
                              >
                                <span className="font-mono font-semibold">{t.id}</span>
                                <span className="max-w-[160px] truncate">{t.title}</span>
                                <span className="font-mono">{t.progress}%</span>
                              </button>
                            ))}
                            {memberTasks.length > 5 && (
                              <span className="text-[10px] text-slate-500">
                                +{memberTasks.length - 5} tugas lainnya
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end lg:self-start">
                        <div className="w-28">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mb-0.5">
                            <span>{activeTasks.length} aktif</span>
                            <span>{utilizationPct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${utilizationPct}%` }}
                              className={`h-full ${
                                activeTasks.length >= 4
                                  ? "bg-red-500"
                                  : activeTasks.length >= 2
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                              }`}
                            />
                          </div>
                        </div>

                        {!readOnly && (
                          <>
                            {canManageUsers && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLoginPrefill({
                                    name: m.name,
                                    email: m.email,
                                    department: m.department,
                                    phone: m.phone,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                                title="Buatkan akun login untuk member ini"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Buat Login</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(m.id);
                                setEditDraft({ ...m });
                                setEditError(null);
                                setConfirmDeleteId(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-blue-700 hover:border-blue-300 hover:bg-blue-50 cursor-pointer"
                              title="Edit member"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Edit</span>
                            </button>

                            {confirmDeleteId === m.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteMember(m.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-[11px] text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(m.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 cursor-pointer"
                                title="Hapus member"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {canManageUsers && currentUser && (
        <UserManagementPanel
          currentUser={currentUser}
          departments={departments}
          prefill={loginPrefill}
          onPrefillConsumed={() => setLoginPrefill(null)}
          title="Akun Login Member Proyek"
        />
      )}
    </div>
  );
}
