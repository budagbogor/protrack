import React, { useState } from "react";
import {
  AlertCircle,
  BellRing,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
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
        setErrorMsg(
          t("Nama lengkap Super Admin wajib diisi.", "Super Admin full name is required.")
        );
        return;
      }
      if (password.length < 8) {
        setErrorMsg(
          t(
            "Password Super Admin minimal 8 karakter.",
            "Super Admin password must be at least 8 characters."
          )
        );
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(
          t("Konfirmasi password tidak cocok.", "Password confirmation does not match.")
        );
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
        setErrorMsg(
          data?.error ||
            t("Gagal memproses autentikasi.", "Authentication failed.")
        );
        return;
      }
      onAuthenticated(data.user as AppSessionUser);
    } catch {
      setErrorMsg(
        t(
          "Tidak dapat menghubungi server. Periksa koneksi Anda.",
          "Unable to reach the server. Please check your connection."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pillars = [
    {
      icon: Database,
      title: t("Repositori Data Proyek Terpusat", "Centralized Project Repository"),
      desc: t(
        "Seluruh jadwal, target KPI, dokumen rencana kerja, dan riwayat pembaruan tersimpan dalam satu basis data.",
        "Schedules, KPI targets, action plans, and update histories are maintained in a single authoritative database."
      ),
    },
    {
      icon: BellRing,
      title: t(
        "Pemantauan Risiko & Pengingat Terjadwal",
        "Automated Risk & Schedule Alerts"
      ),
      desc: t(
        "Identifikasi keterlambatan, ketergantungan antar divisi, serta pengiriman notifikasi email dan WhatsApp secara teratur.",
        "Detect schedule slippage, cross-division dependencies, and send scheduled email and WhatsApp notifications."
      ),
    },
    {
      icon: Users,
      title: t(
        "Tata Kelola Akses 4 Peran",
        "Role-Based Access Governance (4 Roles)"
      ),
      desc: t(
        "Pemisahan wewenang terstruktur antara Super Admin, Admin, Kepala Divisi, dan Member proyek.",
        "Clear separation of duties across Super Admin, Admin, Department Lead, and project Member accounts."
      ),
    },
  ];

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#f5f7fb]">
      {/* Left Institutional Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 bg-slate-950 text-white p-12 xl:p-16 flex-col justify-between border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-600 text-white font-display font-bold text-xs flex items-center justify-center tracking-wide">
            LT
          </div>
          <div className="leading-tight">
            <div className="font-display text-lg font-bold tracking-tight text-white">
              LaunchTrack
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Project Management Office
            </div>
          </div>
        </div>

        <div className="max-w-lg space-y-8">
          <div className="space-y-3">
            <h2 className="font-display text-3xl xl:text-4xl font-bold leading-[1.15] tracking-tight text-white">
              {t(
                "Platform Tata Kelola & Pengendalian Proyek Terpadu.",
                "Enterprise Project Governance & Execution Platform."
              )}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              {t(
                "Pantau kesiapan lintas divisi, ketergantungan jadwal, pencapaian KPI, dan pelaporan eksekutif dalam satu ruang kerja terpusat.",
                "Monitor cross-departmental readiness, schedule dependencies, KPI alignment, and executive reporting in one centralized workspace."
              )}
            </p>
          </div>

          <div className="divide-y divide-slate-800 border-y border-slate-800">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="py-4 flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-md bg-slate-900 border border-slate-800 text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
          <span data-no-translate="true">© 2026 Mobeng — Product &amp; Service Development. All rights reserved.</span>
          <span className="shrink-0">{t("Khusus Pengguna Terdaftar", "Authorized Access Only")}</span>
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-7 xl:col-span-6 flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                {needsBootstrap ? (
                  <ShieldCheck className="w-4 h-4 text-white" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4 text-white" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-bold tracking-tight text-slate-900">
                  LaunchTrack
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {needsBootstrap
                    ? t(
                        "Inisialisasi Akun Super Admin",
                        "Initial Super Admin Setup"
                      )
                    : t(
                        "Sistem Manajemen & Pemantauan Proyek",
                        "Project Management & Monitoring System"
                      )}
                </div>
              </div>
            </div>
            <LanguageSwitch compact />
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
            {needsBootstrap ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                {t(
                  "Belum ada akun terdaftar. Buat akun Super Admin pertama untuk mengelola akses pengguna dan konfigurasi proyek.",
                  "No accounts exist yet. Create the first Super Admin account to manage user access and project settings."
                )}
              </div>
            ) : (
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  {t("Masuk ke Akun Anda", "Sign In to Your Account")}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    "Gunakan alamat email dan kata sandi yang terdaftar.",
                    "Use your registered email address and password."
                  )}
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {needsBootstrap && (
              <div>
                <label
                  htmlFor="login-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {t("Nama Lengkap", "Full Name")}
                </label>
                <input
                  id="login-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("Nama lengkap Super Admin", "Super Admin full name")}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {t("Alamat Email", "Email Address")}
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("nama@perusahaan.com", "name@company.com")}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {t("Password", "Password")}{" "}
                {needsBootstrap && t("(min. 8 karakter)", "(min. 8 characters)")}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={needsBootstrap ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("Masukkan password", "Enter password")}
                  className="w-full h-10 pl-3 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label={
                    showPassword
                      ? t("Sembunyikan password", "Hide password")
                      : t("Tampilkan password", "Show password")
                  }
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
                  {t("Konfirmasi Password", "Confirm Password")}
                </label>
                <input
                  id="login-confirm"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t("Ulangi password", "Re-enter password")}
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
                {t(
                  "Belum memiliki akun? Hubungi administrator proyek Anda.",
                  "Need an account? Contact your project administrator."
                )}
              </p>
            )}
          </form>
        </div>
        <footer
          data-no-translate="true"
          className="lg:hidden mt-6 text-center text-[11px] text-slate-500 px-4"
        >
          © 2026 Mobeng — Product &amp; Service Development. All rights reserved.
        </footer>
      </main>
    </div>
  );
}
