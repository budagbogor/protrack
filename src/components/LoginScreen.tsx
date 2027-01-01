import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, ShieldCheck } from "lucide-react";
import type { AppSessionUser } from "../types/actionPlan";

interface LoginScreenProps {
  needsBootstrap: boolean;
  onAuthenticated: (user: AppSessionUser) => void;
}

export function LoginScreen({ needsBootstrap, onAuthenticated }: LoginScreenProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (needsBootstrap) {
      if (!name.trim()) {
        setErrorMsg("Nama lengkap Super Admin wajib diisi.");
        return;
      }
      if (password.length < 8) {
        setErrorMsg("Password Super Admin minimal 8 karakter.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Konfirmasi password tidak cocok.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsBootstrap ? "/api/auth/bootstrap" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          needsBootstrap
            ? { name: name.trim(), email: email.trim(), password }
            : { email: email.trim(), password }
        ),
      });
      const data = await res.json();
      if (!res.ok || !data?.user) {
        setErrorMsg(data?.error || "Gagal memproses autentikasi.");
        return;
      }
      onAuthenticated(data.user as AppSessionUser);
    } catch {
      setErrorMsg("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 py-6 bg-slate-900 text-white space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
              {needsBootstrap ? (
                <ShieldCheck className="w-5 h-5 text-white" />
              ) : (
                <Lock className="w-5 h-5 text-white" />
              )}
            </div>
            <div>
              <div className="font-display text-lg font-bold tracking-tight">LaunchTrack</div>
              <div className="text-[11px] text-slate-300">
                {needsBootstrap
                  ? "Inisialisasi Akun Super Admin Pertama"
                  : "Sistem Manajemen & Pemantauan Proyek"}
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {needsBootstrap ? (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
              Belum ada akun terdaftar. Buat akun <strong>Super Admin</strong> pertama Anda untuk mengamankan aplikasi dan mengelola akun Admin &amp; Member proyek.
            </div>
          ) : (
            <div>
              <h1 className="text-base font-bold text-slate-900">Masuk ke Akun Anda</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Gunakan email dan password yang diberikan oleh Admin atau Super Admin.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {needsBootstrap && (
            <div>
              <label
                htmlFor="login-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nama Lengkap
              </label>
              <input
                id="login-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Super Admin"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Alamat Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@perusahaan.com"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Password {needsBootstrap && "(min. 8 karakter)"}
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete={needsBootstrap ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password..."
                className="w-full h-10 pl-3 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsBootstrap && (
            <div>
              <label
                htmlFor="login-confirm"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Konfirmasi Password
              </label>
              <input
                id="login-confirm"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password..."
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {needsBootstrap ? "Buat Super Admin & Masuk" : "Masuk"}
            </span>
          </button>

          {!needsBootstrap && (
            <p className="text-[11px] text-slate-500 text-center pt-1">
              Belum memiliki akun? Hubungi Super Admin atau Admin proyek untuk dibuatkan akses login.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
