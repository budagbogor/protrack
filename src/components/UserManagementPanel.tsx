import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import {
  ROLE_LABELS,
  type AppSessionUser,
  type AppUserRole,
} from "../types/actionPlan";

export interface UserPrefillData {
  name: string;
  email?: string;
  department?: string;
  phone?: string;
}

interface UserManagementPanelProps {
  currentUser: AppSessionUser;
  departments: string[];
  prefill?: UserPrefillData | null;
  onPrefillConsumed?: () => void;
  title?: string;
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "LT-";
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function normalizeWaDigits(raw?: string): string {
  const d = (raw || "").replace(/[^0-9]/g, "");
  if (!d) return "";
  return d.startsWith("0") ? `62${d.slice(1)}` : d;
}

const ROLE_BADGE_CLASS: Record<AppUserRole, string> = {
  super_admin: "bg-purple-50 text-purple-700 border-purple-200",
  admin: "bg-blue-50 text-blue-700 border-blue-200",
  dept_lead: "bg-teal-50 text-teal-700 border-teal-200",
  member: "bg-slate-100 text-slate-700 border-slate-200",
};

const ADMIN_DEFAULT_DEPARTMENT = "PMO / Project Manager";

export function UserManagementPanel({
  currentUser,
  departments,
  prefill,
  onPrefillConsumed,
  title = "Manajemen Akun Login & Hak Akses",
}: UserManagementPanelProps) {
  const isSuperAdmin = currentUser.role === "super_admin";
  const isAdminOrAbove = isSuperAdmin || currentUser.role === "admin";

  const [users, setUsers] = useState<AppSessionUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppUserRole>("member");
  const [department, setDepartment] = useState(departments[0] || "");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState(() => generateTempPassword());
  const [sendEmailInvite, setSendEmailInvite] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [shareCard, setShareCard] = useState<{
    name: string;
    email: string;
    role: AppUserRole;
    password: string;
    phone?: string;
    action: "dibuat" | "direset";
  } | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const handleRoleChange = (nextRole: AppUserRole) => {
    setRole(nextRole);
    if (nextRole === "admin") {
      setDepartment(ADMIN_DEFAULT_DEPARTMENT);
    } else if (department === ADMIN_DEFAULT_DEPARTMENT) {
      setDepartment(departments[0] || "");
    }
  };

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/users");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat daftar akun.");
      setUsers(Array.isArray(data.users) ? (data.users as AppSessionUser[]) : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat daftar akun.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  useEffect(() => {
    if (prefill) {
      setName(prefill.name || "");
      setEmail(prefill.email || "");
      setDepartment(prefill.department || departments[0] || "");
      setPhone(prefill.phone || "");
      setRole("member");
      setPassword(generateTempPassword());
      setErrorMsg(null);
      onPrefillConsumed?.();
      document.getElementById("rbac-name-input")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [prefill]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    setShareCard(null);
    try {
      const res = await fetch("/api/auth/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          role: isAdminOrAbove
            ? role === "super_admin" && !isSuperAdmin
              ? "admin"
              : role
            : role === "dept_lead"
            ? "dept_lead"
            : "member",
          department,
          phone: phone.trim(),
          password,
          sendEmailInvite,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat akun login.");
      const created = data.user as AppSessionUser;
      setShareCard({
        name: created.name,
        email: created.email,
        role: created.role,
        password,
        phone: created.phone,
        action: "dibuat",
      });
      setNoticeMsg(
        data.emailSent
          ? `Akun ${created.name} berhasil dibuat & info login telah dikirim ke email.`
          : data.emailError
          ? `Akun ${created.name} dibuat (email tidak terkirim: ${data.emailError}). Bagikan info login di bawah.`
          : `Akun ${created.name} berhasil dibuat. Bagikan info login di bawah.`
      );
      setName("");
      setEmail("");
      setPhone("");
      setPassword(generateTempPassword());
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal membuat akun.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (
    target: AppSessionUser,
    patch: { role?: AppUserRole; isActive?: boolean; resetPassword?: string }
  ) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch(`/api/auth/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui akun.");
      if (patch.resetPassword) {
        setShareCard({
          name: target.name,
          email: target.email,
          role: target.role,
          password: patch.resetPassword,
          phone: target.phone,
          action: "direset",
        });
        setNoticeMsg(`Password untuk ${target.name} berhasil direset.`);
      } else {
        setNoticeMsg(`Data akun ${target.name} diperbarui.`);
      }
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memperbarui akun.");
    }
  };

  const handleDeleteUser = async (target: AppSessionUser) => {
    if (!isSuperAdmin) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/auth/users/${target.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus akun.");
      setNoticeMsg(`Akun ${target.name} telah dihapus.`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus akun.");
    }
  };

  const buildShareText = (card: NonNullable<typeof shareCard>) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return [
      `Halo ${card.name},`,
      `Berikut akses login LaunchTrack Anda (password baru ${card.action}):`,
      `Peran: ${ROLE_LABELS[card.role]}`,
      `Email: ${card.email}`,
      `Password Sementara: ${card.password}`,
      origin ? `Link Aplikasi: ${origin}` : "",
      `Mohon segera login dan ganti password Anda melalui menu Profil di kanan atas.`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  return (
    <section className="w-full bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isAdminOrAbove
                ? "Anda dapat membuat & mengatur akun Admin, Kepala Divisi, maupun Member proyek."
                : "Admin dapat membuat & mengatur akun Kepala Divisi dan Member proyek."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200/90 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Segarkan</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {errorMsg}
        </div>
      )}
      {noticeMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
          {noticeMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left column: Share card + Create form */}
        <div className="xl:col-span-5 space-y-4">
          {shareCard && (
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2.5">
              <div className="text-xs font-bold text-blue-900">
                Info Login Siap Dibagikan — {shareCard.name}
              </div>
              <pre className="p-3 rounded-lg bg-white border border-blue-200 text-[11px] font-mono text-slate-800 whitespace-pre-wrap">
                {buildShareText(shareCard)}
              </pre>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(buildShareText(shareCard));
                    setCopiedShare(true);
                    setTimeout(() => setCopiedShare(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedShare ? "Tersalin" : "Salin Info Login"}</span>
                </button>
                <a
                  href={`https://wa.me/${normalizeWaDigits(shareCard.phone)}?text=${encodeURIComponent(
                    buildShareText(shareCard)
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Kirim via WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShareCard(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {/* Create User Form */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            autoComplete="off"
            className="p-5 rounded-xl bg-slate-50/80 border border-slate-200/90 space-y-4"
          >
            <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-blue-600" />
              <span>Buat Akun Login Baru</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rbac-name-input"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  id="rbac-name-input"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Email Login <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Peran Akses
                </label>
                <select
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value as AppUserRole)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {isAdminOrAbove && <option value="admin">Admin (Project Leader)</option>}
                  <option value="dept_lead">Kepala Divisi (Kelola Divisi)</option>
                  <option value="member">Member / User (Update Tugas)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Departemen / Divisi{" "}
                  {role === "dept_lead" && <span className="text-red-500">*</span>}
                </label>
                <select
                  value={department}
                  required={role === "dept_lead"}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {role === "admin" && (
                    <>
                      <option value={ADMIN_DEFAULT_DEPARTMENT}>
                        PMO / Project Manager (Lintas Divisi)
                      </option>
                      <option value="">Lintas Divisi</option>
                    </>
                  )}
                  {role === "dept_lead" && <option value="">Pilih Divisi...</option>}
                  {role !== "admin" && role !== "dept_lead" && (
                    <option value="">Lintas Divisi</option>
                  )}
                  {departments
                    .filter((d) => d !== ADMIN_DEFAULT_DEPARTMENT)
                    .map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                </select>
                {role === "admin" && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Opsional: pilih PMO / Project Manager untuk peran lintas divisi, atau pilih divisi asal.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  No. WhatsApp
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="62812..."
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Password Sementara <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 karakter"
                    className="flex-1 min-w-0 h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setPassword(generateTempPassword())}
                    className="px-2.5 h-9 text-[11px] font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                    title="Buat password acak"
                  >
                    Acak
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendEmailInvite}
                  onChange={(e) => setSendEmailInvite(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Kirim otomatis info login via Email (Resend) bila aktif</span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50 shadow-xs"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                <span>Buat Akun Login</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right column: Users Table */}
        {(() => {
          const visibleUsers = isSuperAdmin
            ? users
            : users.filter((u) => u.role !== "super_admin");
          return (
            <div className="xl:col-span-7 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Daftar Akun Terdaftar ({visibleUsers.length})</span>
              </div>
              {visibleUsers.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                  Memuat atau belum ada akun lain.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-xl overflow-hidden">
                  {visibleUsers.map((u) => {
                const isSelf = u.id === currentUser.id;
                const canManageTarget =
                  isSuperAdmin ||
                  (currentUser.role === "admin" && u.role !== "super_admin");
                return (
                  <div
                    key={u.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      u.isActive ? "bg-white" : "bg-slate-50/70 opacity-75"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">{u.name}</span>
                        {isSelf && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Anda
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            ROLE_BADGE_CLASS[u.role]
                          }`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                        {!u.isActive && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {u.email}
                        {u.department ? ` · ${u.department}` : ""}
                        {u.phone ? ` · WA: ${u.phone}` : ""}
                      </div>
                    </div>

                    {canManageTarget && !isSelf && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {(isSuperAdmin || currentUser.role === "admin") && (
                          <select
                            value={u.role}
                            onChange={(e) =>
                              void handleUpdateUser(u, { role: e.target.value as AppUserRole })
                            }
                            aria-label={`Ubah peran ${u.name}`}
                            className="h-7 px-2 text-[11px] bg-white border border-slate-300 rounded-md"
                          >
                            {isAdminOrAbove && <option value="admin">Admin</option>}
                            <option value="dept_lead">Kepala Divisi</option>
                            <option value="member">Member</option>
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateUser(u, { resetPassword: generateTempPassword() })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                          title="Reset password sementara"
                        >
                          <KeyRound className="w-3 h-3" />
                          Reset PW
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateUser(u, { isActive: !u.isActive })}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                          title={u.isActive ? "Nonaktifkan akun" : "Aktifkan akun"}
                        >
                          {u.isActive ? (
                            <UserX className="w-3 h-3 text-amber-600" />
                          ) : (
                            <UserCheck className="w-3 h-3 text-emerald-600" />
                          )}
                          {u.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        {isAdminOrAbove && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(u)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Hapus akun permanen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
          );
        })()}
      </div>
    </section>
  );
}
