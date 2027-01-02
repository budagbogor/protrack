import React, { useEffect, useState } from "react";
import { Check, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import type { ActionTask, TeamMember } from "../types/actionPlan";
import { NumericInput } from "./NumericInput";

interface TeamResourceModalProps {
  isOpen: boolean;
  members: TeamMember[];
  departments: string[];
  tasks: ActionTask[];
  onClose: () => void;
  onAddMember: (member: Omit<TeamMember, "id">) => void;
  onUpdateMember: (member: TeamMember) => void;
  onDeleteMember: (id: string) => void;
}

export function TeamResourceModal({
  isOpen,
  members,
  departments,
  tasks,
  onClose,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
}: TeamResourceModalProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState(departments[0] || "Operation");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [capacityPct, setCapacityPct] = useState(100);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<TeamMember | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDepartment(departments[0] || "Operation");
      setEditingId(null);
      setEditDraft(null);
    }
  }, [isOpen, departments]);

  if (!isOpen) return null;

  const getActiveTaskCount = (memberName: string) =>
    tasks.filter(
      (t) =>
        t.status !== "Completed" &&
        (t.pic.toLowerCase().includes(memberName.toLowerCase()) ||
          (t.assignees || []).some((a) => a.toLowerCase() === memberName.toLowerCase()))
    ).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddMember({
      name: name.trim(),
      role: role.trim() || "PIC Proyek",
      department,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      capacityPct: Math.min(100, Math.max(10, Number(capacityPct) || 100)),
    });
    setName("");
    setRole("");
    setEmail("");
    setPhone("");
    setCapacityPct(100);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-600/10 text-blue-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 id="team-modal-title" className="text-sm font-bold text-slate-900">
                Manajemen Tim, PIC &amp; Sumber Daya
              </h2>
              <p className="text-[11px] text-slate-500">
                Atur jumlah personel bebas beserta peran, kontak reminder, dan beban tugas aktif.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal tim"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Create Member Form */}
          <form
            onSubmit={handleCreate}
            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800">
              Tambah Anggota Tim / PIC Baru
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap *"
                className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Jabatan / Peran"
                className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (untuk reminder)"
                className="sm:col-span-5 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="WhatsApp (62812...)"
                className="sm:col-span-4 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <div className="sm:col-span-3 flex gap-2">
                <NumericInput
                  integer
                  min={10}
                  max={100}
                  value={capacityPct}
                  fallbackValue={100}
                  placeholder="100"
                  onValueChange={setCapacityPct}
                  title="Kapasitas alokasi (%)"
                  className="w-16 h-9 px-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="flex-1 h-9 px-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          </form>

          {/* Member List */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500">
              Personel Terdaftar ({members.length})
            </div>
            {members.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                Belum ada anggota tim terdaftar. Tambahkan PIC di atas agar tugas, diskusi, dan push notification terarah ke orang yang tepat.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {members.map((m) => {
                  const activeCount = getActiveTaskCount(m.name);
                  const utilizationPct = Math.min(100, Math.round((activeCount / 4) * 100));
                  const isEditing = editingId === m.id && editDraft;

                  return (
                    <div key={m.id} className="p-3.5 bg-white">
                      {isEditing ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={editDraft.name}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, name: e.target.value })
                              }
                              className="h-8 px-2.5 text-xs border border-blue-400 rounded-md"
                            />
                            <input
                              type="text"
                              value={editDraft.role}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, role: e.target.value })
                              }
                              className="h-8 px-2.5 text-xs border border-slate-300 rounded-md"
                            />
                            <select
                              value={editDraft.department}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, department: e.target.value })
                              }
                              className="h-8 px-2 text-xs border border-slate-300 rounded-md"
                            >
                              {departments.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                            <input
                              type="email"
                              value={editDraft.email || ""}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, email: e.target.value })
                              }
                              placeholder="Email"
                              className="h-8 px-2.5 text-xs border border-slate-300 rounded-md"
                            />
                            <input
                              type="text"
                              value={editDraft.phone || ""}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, phone: e.target.value })
                              }
                              placeholder="WhatsApp"
                              className="h-8 px-2.5 text-xs border border-slate-300 rounded-md"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (editDraft.name.trim()) {
                                    onUpdateMember({
                                      ...editDraft,
                                      name: editDraft.name.trim(),
                                      role: editDraft.role.trim() || "PIC Proyek",
                                    });
                                  }
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="h-8 px-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-md inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="h-8 px-2.5 text-xs text-slate-600 bg-slate-100 rounded-md cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">
                                {m.name}
                              </span>
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                {m.role}
                              </span>
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                                {m.department}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                              {m.email || "Tanpa email"} · {m.phone || "Tanpa WA"} · Alokasi{" "}
                              {m.capacityPct ?? 100}%
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="w-24">
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mb-0.5">
                                <span>{activeCount} aktif</span>
                                <span>{utilizationPct}%</span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${utilizationPct}%` }}
                                  className={`h-full ${
                                    activeCount >= 4
                                      ? "bg-red-500"
                                      : activeCount >= 2
                                      ? "bg-amber-500"
                                      : "bg-emerald-500"
                                  }`}
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(m.id);
                                setEditDraft({ ...m });
                              }}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                              title="Edit personel"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMember(m.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Hapus personel"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
