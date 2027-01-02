import React, { useState } from "react";
import { AlertCircle, Cloud, Eye, EyeOff, Loader2, Lock, ShieldCheck, Sparkles, Users } from "lucide-react";
import type { AppSessionUser } from "../types/actionPlan";
import { LanguageSwitch, useLanguage } from "../i18n/LanguageContext";

interface LoginScreenProps {
  needsBootstrap: boolean;
  onAuthenticated: (user: AppSessionUser) => void;
}

export function LoginScreen({ needsBootstrap, onAuthenticated }: LoginScreenProps) {
  const { t } = useLanguage();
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#f5f7fb]">
      {/* Left Enterprise Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative overflow-hidden bg-slate-950 text-white p-12 xl:p-16 flex-col justify-between">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 18% 20%, rgba(37, 99, 235, 0.28), transparent 46%), radial-gradient(circle at 85% 80%, rgba(79, 70, 229, 0.24), transparent 48%)",
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-display font-bold text-sm flex items-center justify-center shadow-lg shadow-blue-900/30">
            LT
          </div>
          <div>
            <div className="font-display text-xl font-bold tracking-tight">LaunchTrack</div>
            <div className="text-[11px] font-medium uppercase tracking-widest text-slate-400">
              Enterprise PMO
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="space-y-3">
            <h2 className="font-display text-3xl xl:text-4xl font-bold leading-tight tracking-tight text-white">
              Kendalikan setiap proyek dengan presisi dan kecerdasan AI.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Pantau kesiapan lintas divisi, kendala jadwal, pengingat otomatis email &amp; WhatsApp, serta laporan eksekutif dalam satu workspace terpadu.
            </p>
          </div>

          <div className="space-y-3.5 pt-2">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Realtime Cloud Neon DB</div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Seluruh data proyek, log pengiriman, dan kredensial terenkripsi AES-256-GCM tersinkronisasi aman di cloud.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Agen AI Manajer Proyek</div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Deteksi keterlambatan, eskalasi otomatis, prediksi Go-Live, dan pengingat proaktif via Resend &amp; Fonnte.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Kontrol Akses 3 Peran</div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Pemisahan wewenang jelas antara Super Admin, Admin proyek, dan Member tim dengan sesi cookie terverifikasi.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-500">
          <span>LaunchTrack Workspace</span>
          <span>Enkripsi Write-Only AES-256-GCM</span>
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-7 xl:col-span-6 flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                {needsBootstrap ? (
                  <ShieldCheck className="w-5 h-5 text-white" />
                ) : (
                  <Lock className="w-5 h-5 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-bold tracking-tight text-slate-900">
                  LaunchTrack
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {needsBootstrap
                    ? t("Inisialisasi Akun Super Admin Pertama", "Initialize First Super Admin Account")
                    : t("Sistem Manajemen & Pemantauan Proyek", "Project Management & Monitoring System")}
                </div>
              </div>
            </div>
            <LanguageSwitch compact />
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {needsBootstrap ? (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
              Belum ada akun terdaftar. Buat akun <strong>Super Admin</strong> pertama Anda untuk mengamankan aplikasi dan mengelola akun Admin &amp; Member proyek.
            </div>
          ) : (
            <div>
              <h1 className="text-base font-bold text-slate-900">
                {t("Masuk ke Akun Anda", "Sign In to Your Account")}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  "Gunakan email dan password yang diberikan oleh Admin atau Super Admin.",
                  "Use the email and password provided by your Admin or Super Admin."
                )}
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
              {needsBootstrap
                ? t("Buat Super Admin & Masuk", "Create Super Admin & Sign In")
                : t("Masuk", "Sign In")}
            </span>
          </button>

          {!needsBootstrap && (
            <p className="text-[11px] text-slate-500 text-center pt-1">
              Belum memiliki akun? Hubungi Super Admin atau Admin proyek untuk dibuatkan akses login.
            </p>
          )}
        </form>
        </div>
      </main>
    </div>
  );
}
