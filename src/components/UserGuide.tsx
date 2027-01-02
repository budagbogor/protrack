import { useState } from "react";
import {
  BellRing,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  FolderPlus,
  GitBranch,
  Link2,
  Mail,
  MessageCircle,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";
import {
  APPROVAL_STATUS_LABELS,
  PMBOK_PHASES,
  STATUS_COLORS,
  STATUS_LABELS,
  type AppUserRole,
  type TaskStatus,
} from "../types/actionPlan";

interface UserGuideProps {
  userRole: AppUserRole;
  onOpenNewProject?: () => void;
  onOpenAddTask?: () => void;
  onOpenDeptManager?: () => void;
  onOpenResetModal?: () => void;
  onGoToView: (view: "dashboard" | "tracker" | "members" | "ai" | "settings") => void;
}

type GuideTab = "schedule" | "governance" | "resend" | "fonnte" | "autopilot";

const SIMPLE_PHASE_INFO: Record<(typeof PMBOK_PHASES)[number], string> = {
  Inisiasi: "Mulai proyek: tentukan tujuan bersama, tim, dan target utama.",
  Perencanaan: "Buat rencana: susun jadwal, Predecessor, bobot, dan KPI divisi.",
  Eksekusi: "Kerjakan: jalankan tugas sesuai urutan jadwal dan kolaborasi divisi.",
  "Pemantauan & Pengendalian":
    "Cek & kawal: pantau bottleneck lintas divisi, progres, dan intervensi.",
  Penutupan: "Selesaikan: serah terima hasil akhir dan siap dipakai (Go-Live).",
};

const ROLE_CARDS = [
  {
    role: "Super Admin",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    summary: "Akses penuh sistem, keamanan, dan kredensial global.",
    points: [
      "Atur AI Vault, Email (Resend) & WA (Fonnte) terenkripsi di menu Pengaturan.",
      "Kelola akun semua peran (termasuk Admin & hapus akun).",
      "Akses reset seluruh data & seluruh fungsi Project Leader.",
    ],
  },
  {
    role: "Admin (Project Leader)",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    summary: "Pengendali utama proyek, KPI bersama, review, dan intervensi.",
    points: [
      "Buat/hapus proyek, kunci Baseline, & tetapkan Tujuan/KPI Bersama.",
      "Setujui atau Minta Revisi usulan rencana dari tiap Kepala Divisi.",
      "Kirim Intervensi / Red Flag, kelola akun Kepala Divisi & Member.",
    ],
  },
  {
    role: "Kepala Divisi",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
    summary: "Menyusun rencana & KPI khusus divisinya sendiri.",
    points: [
      "Tambah/edit rencana kerja & KPI khusus divisinya (terkunci ke divisinya).",
      "Lihat divisi lain secara read-only (termasuk pasang Predecessor lintas divisi).",
      "Usulan rencana otomatis berstatus Menunggu Review hingga disahkan Leader.",
    ],
  },
  {
    role: "Member",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    summary: "Pelaksana lapangan yang memperbarui progres & diskusi.",
    points: [
      "Perbarui progres (%), status, catatan, dan kendala harian.",
      "Kirim tanggapan, saran, atau eskalasi di tab Diskusi & Saran.",
      "Isi Rencana Pemulihan (Recovery Plan) saat diminta Leader.",
    ],
  },
];

const FAQS = [
  {
    q: "Mengapa tombol '+ Tambah Rencana' tidak bisa diklik?",
    a: "Setiap rencana kerja wajib terikat pada satu Proyek Utama (kalender, divisi, PIC, dan daftar Predecessor). Saat belum ada proyek, tombol otomatis nonaktif — buat proyek utama terlebih dahulu lewat tombol biru 'Mulai Project Baru' di sidebar kiri atas.",
  },
  {
    q: "Bagaimana cara kerja peran Kepala Divisi dan alur persetujuan rencana?",
    a: "Buat akun berperan 'Kepala Divisi' (wajib memilih 1 Departemen/Divisi) di menu Pengaturan → Pengguna & Akses atau Member Proyek. Kepala Divisi bebas menyusun rencana divisinya sendiri; otomatis berstatus 'Menunggu Review'. Project Leader lalu mengklik badge 'Menunggu Review' di Rencana Kerja untuk memilih 'Setujui' atau 'Minta Revisi' beserta catatan alasan.",
  },
  {
    q: "Apa beda Finish-to-Start, Start-to-Start, Finish-to-Finish, Start-to-Finish, dan Manual?",
    a: "Seperti di Microsoft Project: FS mulai setelah predecessor selesai; SS mulai bersama predecessor; FF selesai bersama predecessor; SF selesai saat predecessor mulai berjalan; Manual bebas diatur tanggalnya. Tersedia juga Lag/Lead (hari kerja), perhitungan libur nasional otomatis, pergeseran berjenjang (cascade), dan pencegahan siklus.",
  },
  {
    q: "Bagaimana mencatat aktivitas bersama lintas divisi tanpa hitung ganda di grafik?",
    a: "Pilih 1 'Departemen Utama (Lead)' (atau pilih 'All Team (Seluruh Divisi)') lalu tandai chip 'Divisi Terlibat / Kolaborator' secara opsional. Tugas kolaborasi dan All Team tetap terlihat saat memfilter divisi terkait, namun grafik Capaian per Departemen tetap menghitung berdasarkan Lead saja sehingga tidak double-counting.",
  },
  {
    q: "Bagaimana fungsi Tujuan Bersama, KPI Divisi, dan Bobot Tugas?",
    a: "Di Ringkasan Eksekutif tersedia panel 'Tujuan Bersama & KPI Divisi'. Project Leader menetapkan Tujuan Bersama dan KPI Bersama/Divisi; Kepala Divisi dapat memperbarui capaian KPI divisinya. Setiap rencana juga punya 'Bobot Tugas (1–10)' dan tautan KPI sehingga tugas strategis memberi kontribusi lebih besar pada persentase kesiapan proyek.",
  },
  {
    q: "Bagaimana cara Leader melakukan intervensi jika ada divisi yang menghambat divisi lain?",
    a: "Di Ringkasan Eksekutif, kartu merah 'Hambatan Lintas Divisi' otomatis menampilkan tugas terlambat/berisiko yang menahan laju divisi lain (termasuk badge 'Menahan N divisi' di Gantt). Klik tombol 'Intervensi' untuk membuka tab 'Intervensi & Pemulihan', kirim arahan Perhatian/Red Flag (opsional kirim otomatis Email/WA), dan minta PIC mengisi Recovery Plan. Semua terekam di Jejak Audit tab Riwayat.",
  },
  {
    q: "Di mana mengatur API Key AI, Resend (Email), dan Fonnte (WhatsApp)?",
    a: "Khusus Super Admin, seluruh kredensial kini dipusatkan di menu 'Pengaturan' (tab AI Provider & Model dan Email & WhatsApp Auto). Nilai disimpan terenkripsi AES-256-GCM write-only di Neon DB dan berlaku global untuk seluruh proyek serta server Vercel.",
  },
  {
    q: "Bagaimana jika salah menghapus tugas atau ingin cadangan offline?",
    a: "Segera setelah menghapus tugas, klik tombol 'Urungkan' di notifikasi pojok kanan bawah untuk memulihkannya. Untuk cadangan offline, gunakan menu 'Laporan' untuk mengunduh Laporan PDF atau Ekspor Excel (.xlsx) maupun tab 'Cadangan & Reset Data' di menu Pengaturan.",
  },
];

export function UserGuide({
  userRole,
  onOpenNewProject,
  onOpenAddTask,
  onOpenDeptManager,
  onOpenResetModal,
  onGoToView,
}: UserGuideProps) {
  const isSuperAdmin = userRole === "super_admin";
  const isAdminOrAbove = userRole === "super_admin" || userRole === "admin";
  const canPlanTasks = isAdminOrAbove || userRole === "dept_lead";

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [setupTab, setSetupTab] = useState<GuideTab>("schedule");

  const activeTab: GuideTab =
    !isAdminOrAbove &&
    (setupTab === "resend" || setupTab === "fonnte" || setupTab === "autopilot")
      ? "schedule"
      : setupTab;

  const visibleRoleCards = isSuperAdmin
    ? ROLE_CARDS
    : ROLE_CARDS.filter((c) => c.role !== "Super Admin");

  const visibleFaqs = FAQS.filter((faq) => {
    if (!isAdminOrAbove && faq.q.includes("API Key AI")) return false;
    return true;
  }).map((faq) => {
    if (!isAdminOrAbove && faq.q.includes("salah menghapus tugas")) {
      return {
        ...faq,
        a: "Segera setelah menghapus tugas, klik tombol 'Urungkan' di notifikasi pojok kanan bawah untuk memulihkannya. Untuk cadangan offline, gunakan menu 'Laporan' untuk mengunduh Laporan PDF atau Ekspor Excel (.xlsx).",
      };
    }
    return faq;
  });

  const steps: Array<{
    num: string;
    title: string;
    desc: string;
    icon: typeof FolderPlus;
    actionLabel: string;
    onAction?: () => void;
  }> = [
    {
      num: "01",
      title: "Buat Project & Tujuan Bersama",
      desc: "Klik Mulai Project Baru di sidebar kiri. Isi identitas, jadwal, mode hari kerja, divisi, lalu tetapkan Tujuan Bersama & KPI di Ringkasan Eksekutif.",
      icon: FolderPlus,
      actionLabel: "Mulai Project Baru",
      onAction: isAdminOrAbove ? onOpenNewProject : undefined,
    },
    {
      num: "02",
      title: "Susun Rencana, Predecessor & Bobot",
      desc: "Tiap divisi mengisi kegiatan lengkap dengan Lead/Kolaborator atau All Team, Predecessor (FS/SS/FF/SF/Manual), Bobot (1–10), dan tautan KPI.",
      icon: Plus,
      actionLabel: "Tambah Rencana",
      onAction: canPlanTasks ? onOpenAddTask : undefined,
    },
    {
      num: "03",
      title: "Review, Setujui & Pantau Progres",
      desc: "Leader menyetujui usulan Kepala Divisi (Menunggu Review → Disetujui / Perlu Revisi). Tim rutin memperbarui progres (%) di tabel atau Timeline Gantt.",
      icon: ShieldCheck,
      actionLabel: "Buka Rencana Kerja",
      onAction: () => onGoToView("tracker"),
    },
    {
      num: "04",
      title: "Tangani Bottleneck & Pengingat Otomatis",
      desc: "Pantau kartu Hambatan Lintas Divisi, kirim Intervensi/Red Flag + Recovery Plan, dan manfaatkan Agen AI, Email (Resend) & WA (Fonnte) otomatis.",
      icon: BellRing,
      actionLabel: "Buka Analisis & Pengingat",
      onAction: () => onGoToView("ai"),
    },
  ];

  const statusList: Array<{ status: TaskStatus; meaning: string }> = [
    { status: "Completed", meaning: "Pekerjaan sudah beres 100%." },
    { status: "In Progress", meaning: "Sedang dikerjakan dan masih sesuai jadwal." },
    { status: "At Risk", meaning: "Progres mulai tertinggal atau mendekati batas waktu." },
    { status: "Overdue", meaning: "Sudah melewati batas waktu atau ada kendala penghambat." },
    { status: "Not Started", meaning: "Belum mulai dikerjakan (progres 0%)." },
  ];

  const guideTabs: Array<{
    id: GuideTab;
    label: string;
    icon: typeof Mail;
    activeClass: string;
  }> = [
    {
      id: "schedule",
      label: "1. Predecessor & Kolaborasi",
      icon: Link2,
      activeClass: "bg-indigo-600 text-white border-indigo-600",
    },
    {
      id: "governance",
      label: "2. KPI, Approval & Intervensi",
      icon: Target,
      activeClass: "bg-teal-600 text-white border-teal-600",
    },
    ...(isAdminOrAbove
      ? [
          {
            id: "resend" as GuideTab,
            label: "3. Email Otomatis (Resend)",
            icon: Mail,
            activeClass: "bg-blue-600 text-white border-blue-600",
          },
          {
            id: "fonnte" as GuideTab,
            label: "4. WhatsApp & Grup (Fonnte)",
            icon: MessageCircle,
            activeClass: "bg-emerald-600 text-white border-emerald-600",
          },
          {
            id: "autopilot" as GuideTab,
            label: "5. Layanan AI, Jadwal & Env",
            icon: BellRing,
            activeClass: "bg-slate-900 text-white border-slate-900",
          },
        ]
      : []),
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Pusat Panduan &amp; Dokumentasi LaunchTrack
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isAdminOrAbove
              ? "Panduan lengkap alur kerja tim, penjadwalan MS Project, KPI bersama, persetujuan rencana, intervensi leader, serta integrasi AI, Email & WhatsApp."
              : "Panduan lengkap alur kerja tim, penjadwalan MS Project, KPI bersama, persetujuan rencana, dan intervensi leader."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdminOrAbove && onOpenDeptManager && (
            <button
              type="button"
              onClick={onOpenDeptManager}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Kelola Divisi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onGoToView("dashboard")}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lihat Ringkasan</span>
          </button>
        </div>
      </section>

      {/* 4 Langkah Mulai Cepat */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-blue-700">
                    LANGKAH {step.num}
                  </span>
                  <Icon className="w-4 h-4 text-slate-400" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {step.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {step.desc}
                </p>
              </div>
              {step.onAction && (
                <div>
                  <button
                    type="button"
                    onClick={step.onAction}
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100/70 transition-colors cursor-pointer"
                  >
                    {step.actionLabel}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Matriks Peran */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              {isSuperAdmin ? "Matriks 4 Peran & Hak Akses" : "Matriks Peran & Hak Akses"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pembagian wewenang jelas antara pengelola sistem, Project Leader, Kepala Divisi, dan pelaksana.
            </p>
          </div>
        </div>
        <div
          className={
            isSuperAdmin
              ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
              : "grid grid-cols-1 sm:grid-cols-3 gap-4"
          }
        >
          {visibleRoleCards.map((card) => (
            <div
              key={card.role}
              className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2.5"
            >
              <span
                className={`inline-flex px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${card.badge}`}
              >
                {card.role}
              </span>
              <p className="text-xs font-medium text-slate-800 leading-snug">
                {card.summary}
              </p>
              <ul className="space-y-1.5 text-[11px] text-slate-600 leading-relaxed">
                {card.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-1.5">
                    <span className="w-1 h-1 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Pusat Panduan Fitur & Integrasi (5 Tab) */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              {isAdminOrAbove
                ? "Panduan Mendalam Fitur & Integrasi Otomatis"
                : "Panduan Mendalam Fitur Proyek"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdminOrAbove
                ? "Pilih topik di bawah untuk mempelajari penjadwalan, tata kelola KPI & intervensi, serta pengaturan AI, Resend, dan Fonnte."
                : "Pilih topik di bawah untuk mempelajari penjadwalan, kolaborasi lintas divisi, KPI bersama, serta alur persetujuan dan intervensi."}
            </p>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {guideTabs.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSetupTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? item.activeClass
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {activeTab === "schedule" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-7 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>5 Mode Predecessor (Standar Microsoft Project)</span>
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Tipe</th>
                        <th className="px-3.5 py-2.5 font-semibold">Perilaku Otomatis</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">Manual</td>
                        <td className="px-3.5 py-2.5">Tanggal mulai &amp; selesai bebas diatur manual tanpa predecessor.</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-indigo-700 whitespace-nowrap">FS (Finish-to-Start)</td>
                        <td className="px-3.5 py-2.5">Aktivitas baru mulai pada hari kerja berikutnya setelah predecessor selesai (+ lag).</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-indigo-700 whitespace-nowrap">SS (Start-to-Start)</td>
                        <td className="px-3.5 py-2.5">Aktivitas mulai bersamaan dengan mulainya predecessor (+ lag).</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-indigo-700 whitespace-nowrap">FF (Finish-to-Finish)</td>
                        <td className="px-3.5 py-2.5">Aktivitas selesai bersamaan dengan selesainya predecessor (+ lag).</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-indigo-700 whitespace-nowrap">SF (Start-to-Finish)</td>
                        <td className="px-3.5 py-2.5">Aktivitas selesai saat predecessor mulai berjalan (+ lag).</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  <strong>Lag / Lead:</strong> angka positif = jeda hari kerja (mis. <code className="font-mono bg-slate-100 px-1 rounded">+2</code>), angka negatif = overlap/percepatan (mis. <code className="font-mono bg-slate-100 px-1 rounded">-1</code>). Akhir pekan dan tanggal merah nasional Indonesia (2026–2028) dilewati otomatis, rantai <code className="font-mono">A → B → C</code> ikut bergeser otomatis, dan sistem menolak siklus melingkar.
                </p>
              </div>

              <div className="xl:col-span-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-teal-600" />
                  <span>Kolaborasi Lintas Divisi &amp; All Team</span>
                </h4>
                <div className="space-y-2.5 text-xs text-slate-700">
                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <div className="font-semibold text-slate-900">1. Departemen Utama (Lead)</div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Setiap aktivitas tetap punya 1 divisi penanggung jawab utama agar akuntabilitas jelas dan grafik <em>Capaian per Departemen</em> bebas hitung ganda (double-count).
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200/80 space-y-1">
                    <div className="font-semibold text-teal-900">2. Divisi Terlibat / Kolaborator (Opsional)</div>
                    <p className="text-[11px] text-teal-800 leading-relaxed">
                      Pilih chip divisi pendukung (mis. <em>+ Marketing, + Engineering</em>) atau klik <strong>Semua Divisi</strong>. Saat divisi tersebut memfilter tampilannya, tugas kolaborasi otomatis ikut terlihat.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200/80 space-y-1">
                    <div className="font-semibold text-indigo-900">3. Opsi All Team (Seluruh Divisi)</div>
                    <p className="text-[11px] text-indigo-800 leading-relaxed">
                      Cocok untuk aktivitas bersama seperti <em>Kick-off, Review Bersama, UAT, atau Go/No-Go</em>. Tugas tampil di semua filter divisi dan menjadi satu grup rapi di Timeline Gantt.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "governance" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs text-slate-700">
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Target className="w-4 h-4 text-indigo-600" />
                  <span>Tujuan Bersama, KPI &amp; Bobot Tugas</span>
                </div>
                <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>• Tetapkan <strong>Tujuan Bersama</strong> &amp; <strong>KPI Bersama / Divisi</strong> langsung di panel atas <em>Ringkasan Eksekutif</em>.</li>
                  <li>• <strong>Kepala Divisi</strong> dapat menambah dan memperbarui angka aktual KPI milik divisinya sendiri.</li>
                  <li>• Atur <strong>Bobot Tugas (1–10)</strong> dan tautan KPI di modal Tambah/Edit Rencana — tugas berbobot besar memberi pengaruh lebih tinggi pada persentase kesiapan proyek.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Alur Review &amp; Persetujuan Rencana</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Rencana baru atau revisi yang dibuat oleh <strong>Kepala Divisi</strong> otomatis masuk status{" "}
                  <strong className="text-amber-800">{APPROVAL_STATUS_LABELS.pending_approval}</strong>.
                  Project Leader dapat mengklik badge <strong>Menunggu Review</strong> di toolbar Rencana Kerja lalu memilih:
                </p>
                <ul className="space-y-1 text-[11px] text-slate-600">
                  <li>• <strong>Setujui</strong> — mengesahkan rencana menjadi bagian jadwal resmi.</li>
                  <li>• <strong>Minta Revisi</strong> — mengirim catatan perbaikan ke divisi terkait.</li>
                  <li>• Setelah diperbaiki, Kepala Divisi mengklik <strong>Ajukan Review</strong>.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-red-50/60 border border-red-200/80 space-y-2">
                <div className="flex items-center gap-2 font-bold text-red-900">
                  <Flag className="w-4 h-4 text-red-600" />
                  <span>Intervensi Terstruktur &amp; Recovery Plan</span>
                </div>
                <p className="text-[11px] leading-relaxed text-red-800">
                  Buka tab <strong>Intervensi &amp; Pemulihan</strong> (ikon bendera pada baris tugas atau tombol <strong>Intervensi</strong> di Dashboard). Project Leader dapat mengirim arahan <strong>Perhatian</strong> / <strong>Red Flag Kritis</strong> lengkap dengan notifikasi otomatis (In-App + Email/WA jika aktif). PIC &amp; Kepala Divisi lalu wajib mengisi langkah &amp; target tanggal <strong>Recovery Plan</strong>.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <BellRing className="w-4 h-4 text-amber-600" />
                  <span>Hambatan Lintas Divisi &amp; Jejak Audit</span>
                </div>
                <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>• Sistem menelusuri rantai <em>Predecessor</em> untuk mendeteksi tugas terlambat yang menahan divisi lain (kartu <strong>Hambatan Lintas Divisi</strong> + badge <em>Menahan N divisi</em> di Gantt).</li>
                  <li>• Tab <strong>Riwayat</strong> di detail tugas menyimpan <strong>Jejak Audit</strong> otomatis: perubahan jadwal, realokasi PIC, keputusan review, intervensi, dan recovery plan.</li>
                </ul>
              </div>
            </div>
          )}

          {isAdminOrAbove && activeTab === "resend" && (
            <div className="space-y-4">
              <ol className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs text-slate-700">
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Daftar Akun Resend</div>
                    <p>
                      Buka <strong>resend.com</strong> dan buat akun gratis (kuota gratis hingga 3.000 email/bulan).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Buat &amp; Simpan API Key di Pengaturan</div>
                    <p>
                      Di Resend buka <strong>API Keys → Create API Key</strong> (izin <em>Sending access</em>), salin kunci <code className="font-mono bg-slate-100 px-1 rounded">re_...</code> lalu tempel di menu <strong>Pengaturan → Email &amp; WhatsApp (Auto)</strong> (dienkripsi AES-256-GCM di Neon Vault; juga mendukung env <code className="font-mono">RESEND_API_KEY</code>).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 lg:col-span-2">
                  <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="space-y-1.5 leading-relaxed flex-1">
                    <div className="font-semibold text-slate-900">Pilih Mode Pengirim (Uji Coba vs Produksi)</div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-0.5">
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                        <div className="font-bold">Mode Uji Coba (Tanpa Domain)</div>
                        <p>
                          Biarkan <code className="font-mono bg-amber-100 px-1 rounded">onboarding@resend.dev</code>. Resend membatasi pengiriman hanya ke <strong>email pemilik akun Resend Anda</strong>.
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 space-y-1">
                        <div className="font-bold">Mode Produksi (Kirim ke Semua PIC)</div>
                        <p>
                          Tambahkan &amp; verifikasi DNS domain Anda di <strong>Resend → Domains</strong>, lalu isi Email Pengirim mis. <code className="font-mono">notifikasi@domainanda.com</code>.
                        </p>
                      </div>
                    </div>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    4
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Lengkapi Email Member &amp; Uji Kirim</div>
                    <p>
                      Isi alamat email setiap PIC di <strong>Member Proyek</strong>, lalu gunakan tombol <strong>Uji Kirim Email</strong> di tab <strong>Pengaturan → Email &amp; WhatsApp (Auto)</strong>.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    5
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Undangan Login &amp; Notifikasi Intervensi</div>
                    <p>
                      Setelah aktif, Resend otomatis dapat mengirim info login akun baru, ringkasan harian Manajer, pengingat deadline, serta peringatan Red Flag Intervensi.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          )}

          {isAdminOrAbove && activeTab === "fonnte" && (
            <div className="space-y-4">
              <ol className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs text-slate-700">
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Siapkan Nomor WA Khusus Bot</div>
                    <p>
                      Gunakan 1 kartu SIM terpisah (mis. profil <em>LaunchTrack Assistant</em>) agar terpisah dari nomor pribadi utama.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Add Device &amp; Scan QR di Fonnte</div>
                    <p>
                      Daftar di <strong>fonnte.com</strong> → <strong>Device → Add Device → Connect</strong>, lalu scan QR Code dari menu <strong>Perangkat Tertaut</strong> di WhatsApp HP bot hingga status <strong>Connected</strong>.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Simpan Token di Menu Pengaturan</div>
                    <p>
                      Salin <strong>Token</strong> perangkat Fonnte, tempel ke <strong>Pengaturan → Email &amp; WhatsApp (Auto) → FONNTE_TOKEN</strong>, lalu simpan (dienkripsi di Neon Vault).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    4
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">(Opsional) Hubungkan ke Grup Proyek</div>
                    <p>
                      Masukkan nomor bot ke grup WA proyek, klik <strong>Ambil Daftar Grup WA</strong>, lalu pilih ID grup (<code className="font-mono">...@g.us</code>) atau pasang per proyek di <strong>Konfigurasi Proyek</strong>.
                    </p>
                  </div>
                </li>
              </ol>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-[11px] text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5 leading-relaxed">
                  <div className="font-bold text-slate-900">Tips Aman Anti-Blokir WhatsApp</div>
                  <p>
                    Pisahkan nomor bot dari nomor pribadi, minta anggota tim menyimpan nomor bot di kontak HP mereka, dan gunakan proteksi anti-spam bawaan LaunchTrack (jeda kirim otomatis + batas maksimal 1x/hari per isu).
                  </p>
                </div>
              </div>
            </div>
          )}

          {isAdminOrAbove && activeTab === "autopilot" && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200/80 text-xs text-blue-950 leading-relaxed space-y-1.5">
                <p>
                  <strong>Multi-Provider AI Global:</strong> Super Admin dapat mengatur 7 provider AI (Google Gemini, OpenAI, OpenRouter, Anthropic Claude, DeepSeek, Groq, atau Custom / Ollama) di menu <strong>Pengaturan → AI Provider &amp; Model</strong>. API key wajib lolos uji koneksi sebelum disimpan terenkripsi di server.
                </p>
                <p>
                  <strong>Asisten Manajemen Proyek (Jon):</strong> Klik ikon asisten di pojok kanan bawah dari halaman mana saja untuk konsultasi berbasis data aktual (aktivitas, KPI, Predecessor, hambatan lintas divisi, review, dan intervensi).
                </p>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Variabel Environment</th>
                      <th className="px-3.5 py-2.5 font-semibold">Fungsi</th>
                      <th className="px-3.5 py-2.5 font-semibold">Wajib?</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">DATABASE_URL</td>
                      <td className="px-3.5 py-2">Connection string Neon Postgres utama</td>
                      <td className="px-3.5 py-2 font-semibold text-red-700">Wajib</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">AI_VAULT_SECRET</td>
                      <td className="px-3.5 py-2">Kunci enkripsi konfigurasi server &amp; tanda tangan sesi login</td>
                      <td className="px-3.5 py-2 font-semibold text-red-700">Wajib (Produksi)</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">CRON_SECRET</td>
                      <td className="px-3.5 py-2">Token Bearer pengaman endpoint <code className="font-mono">GET /api/autopilot/cron</code></td>
                      <td className="px-3.5 py-2 text-slate-500">Opsional (Cron)</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">GEMINI_API_KEY</td>
                      <td className="px-3.5 py-2">Fallback global Google Gemini (bila belum diisi via Vault Pengaturan)</td>
                      <td className="px-3.5 py-2 text-slate-500">Opsional</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">RESEND_API_KEY</td>
                      <td className="px-3.5 py-2">Fallback global email otomatis Resend</td>
                      <td className="px-3.5 py-2 text-slate-500">Opsional</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">FONNTE_TOKEN</td>
                      <td className="px-3.5 py-2">Fallback global WhatsApp otomatis Fonnte</td>
                      <td className="px-3.5 py-2 text-slate-500">Opsional</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 leading-relaxed text-slate-700">
                  <div className="font-bold text-slate-900">Mode Lokal (Server Berjalan)</div>
                  <p>
                    Aktifkan <strong>Autopilot Otomatis</strong> di menu Pengaturan (atau <code className="font-mono bg-white px-1 border border-slate-200 rounded">AUTOPILOT_ENABLED=true</code>). Server memindai proyek setiap hari kerja dan mengirim pengingat terjadwal (maks. 1x/hari per isu).
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 leading-relaxed text-slate-700">
                  <div className="font-bold text-slate-900">Mode Cloud / Vercel Cron (24/7)</div>
                  <p>
                    Isi <code className="font-mono bg-white px-1 border border-slate-200 rounded">CRON_SECRET</code> di Vercel Environment Variables, lalu jadwalkan pemanggilan <code className="font-mono">GET /api/autopilot/cron</code> dengan header <code className="font-mono">Authorization: Bearer &lt;CRON_SECRET&gt;</code>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Quick Jump Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onGoToView("members")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              <span>Buka Member Proyek</span>
            </button>
            {isAdminOrAbove && (
              <button
                type="button"
                onClick={() => onGoToView("settings")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Buka Konfigurasi Proyek</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onGoToView("ai")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Analisis &amp; Pengingat</span>
            </button>
          </div>
        </div>
      </section>

      {/* 5 Tahap Proyek */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            5 Tahap Proyek (Versi Sederhana)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Setiap kegiatan dikelompokkan ke salah satu tahap ini agar progres proyek mudah dibaca.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PMBOK_PHASES.map((phase, idx) => (
            <div
              key={phase}
              className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5"
            >
              <div className="text-[11px] font-mono font-semibold text-blue-700">
                TAHAP 0{idx + 1}
              </div>
              <div className="text-xs font-semibold text-slate-900">
                {phase}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {SIMPLE_PHASE_INFO[phase]}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Arti Warna Status & Persetujuan */}
        <section className="xl:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Arti Warna Status &amp; Persetujuan
            </h3>
            {isAdminOrAbove && onOpenResetModal && (
              <button
                type="button"
                onClick={onOpenResetModal}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Pengaturan &amp; Reset
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {statusList.map((item) => {
              const cfg = STATUS_COLORS[item.status];
              return (
                <div
                  key={item.status}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3"
                >
                  <span
                    className={`inline-flex items-center justify-center px-2.5 py-1 text-xs font-medium rounded border w-40 shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border}`}
                  >
                    {STATUS_LABELS[item.status]}
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.meaning}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Status Persetujuan Rencana
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="px-2 py-0.5 font-semibold rounded border bg-slate-100 text-slate-600 border-slate-200">
                {APPROVAL_STATUS_LABELS.draft}
              </span>
              <span className="px-2 py-0.5 font-semibold rounded border bg-amber-50 text-amber-800 border-amber-200">
                {APPROVAL_STATUS_LABELS.pending_approval}
              </span>
              <span className="px-2 py-0.5 font-semibold rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                {APPROVAL_STATUS_LABELS.approved}
              </span>
              <span className="px-2 py-0.5 font-semibold rounded border bg-red-50 text-red-700 border-red-200">
                {APPROVAL_STATUS_LABELS.revision_requested}
              </span>
            </div>
          </div>
        </section>

        {/* Tanya Jawab Umum */}
        <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Pertanyaan yang Sering Ditanyakan (FAQ)
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-xl overflow-hidden">
            {visibleFaqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs text-slate-600 leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
