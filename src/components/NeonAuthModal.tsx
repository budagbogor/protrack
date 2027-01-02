import React, { useState } from "react";
import { Cloud, Loader2, LogIn, LogOut, RefreshCw, UserPlus, X } from "lucide-react";
import { authClient, isNeonAuthConfigured } from "../lib/neonAuth";

function maskEmailDisplay(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "••••••";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${local.slice(0, 2)}${"*".repeat(Math.max(3, local.length - 2))}@${domain}`;
}

export interface NeonSessionUser {
  id: string;
  email: string;
  name?: string | null;
}

interface NeonAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: NeonSessionUser | null;
  realtimeStatus: string;
  isSyncing: boolean;
  onAuthChanged: () => void;
  onSyncNow: () => void;
}

export function NeonAuthModal({
  isOpen,
  onClose,
  user,
  realtimeStatus,
  isSyncing,
  onAuthChanged,
  onSyncNow,
}: NeonAuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authClient) {
      setError("Neon Auth belum dikonfigurasi (VITE_NEON_AUTH_URL kosong).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (mode === "signup") {
        const res = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.trim().split("@")[0],
        });
        if (res.error) {
          setError(res.error.message || "Gagal mendaftar akun.");
          return;
        }
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(res.error.message || "Email atau kata sandi salah.");
          return;
        }
      }
      setPassword("");
      onAuthChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan autentikasi.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!authClient) return;
    setLoading(true);
    try {
      await authClient.signOut();
      onAuthChanged();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="neon-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 id="neon-auth-title" className="text-sm font-bold text-slate-900">
                Akun & Cloud Sync (Neon)
              </h2>
              <p className="text-[11px] text-slate-500">
                Sinkronisasi Postgres & update langsung (Realtime).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog akun"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!isNeonAuthConfigured ? (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <code>VITE_NEON_AUTH_URL</code> belum tersedia. Pastikan <code>.env.local</code> terisi lalu restart server.
            </div>
          ) : user ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs space-y-1 select-none" onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()}>
                <div className="font-semibold text-emerald-900">
                  {user.name || maskEmailDisplay(user.email)}
                </div>
                <div className="text-emerald-700 font-mono text-[11px]">
                  {maskEmailDisplay(user.email)}
                </div>
                <div className="text-[11px] text-emerald-800 pt-1">
                  Status Realtime:{" "}
                  <span className="font-semibold">{realtimeStatus}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={onSyncNow}
                  className="flex-1 h-9 px-3 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Sync ke Cloud Sekarang</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSignOut()}
                  className="h-9 px-3 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              <div className="grid grid-cols-2 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === "signin"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === "signup"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Daftar Akun
                </button>
              </div>

              {mode === "signup" && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Hendra"
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.co.id"
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kata Sandi
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onCopy={(e) => e.preventDefault()}
                  onCut={(e) => e.preventDefault()}
                  placeholder="Minimal 8 karakter"
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 select-none"
                />
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-9 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : mode === "signup" ? (
                  <UserPlus className="w-3.5 h-3.5" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                <span>{mode === "signup" ? "Buat Akun & Aktifkan Sync" : "Masuk"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
