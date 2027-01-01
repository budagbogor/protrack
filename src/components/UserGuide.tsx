import { useState } from "react";
import {
  BellRing,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Mail,
  MessageCircle,
  Plus,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  PMBOK_PHASES,
  STATUS_COLORS,
  STATUS_LABELS,
  TaskStatus,
} from "../types/actionPlan";

interface UserGuideProps {
  onOpenNewProject: () => void;
  onOpenAddTask: () => void;
  onOpenDeptManager: () => void;
  onOpenResetModal: () => void;
  onGoToView: (view: "dashboard" | "tracker" | "members" | "ai" | "settings") => void;
}

const SIMPLE_PHASE_INFO: Record<(typeof PMBOK_PHASES)[number], string> = {
  Inisiasi: "Mulai proyek: tentukan tujuan, tim, dan target utama.",
  Perencanaan: "Buat rencana: susun jadwal, biaya, dan daftar pekerjaan.",
  Eksekusi: "Kerjakan: jalankan semua tugas sesuai rencana.",
  "Pemantauan & Pengendalian": "Cek & kawal: uji hasil, pantau progres, dan tangani kendala.",
  Penutupan: "Selesaikan: serah terima hasil dan siap dipakai (Go-Live).",
};

const FAQS = [
  {
    q: "Bagaimana cara membuat proyek baru?",
    a: "Klik tombol biru \"Mulai Project Baru\" di menu kiri atas. Ikuti 3 langkah singkat: isi data proyek, masukkan daftar kegiatan & target, lalu klik \"Mulai Project & Pantau\". Anda juga bisa memakai template siap pakai atau mulai dari kosong.",
  },
  {
    q: "Bagaimana cara pindah atau menghapus proyek?",
    a: "Gunakan dropdown \"Project Aktif\" di menu kiri atas untuk berpindah antar proyek. Semua proyek punya data dan jadwal masing-masing. Untuk menghapus proyek, klik tombol \"Hapus\" kecil di sebelah kanan dropdown (minimal tersisa 1 proyek).",
  },
  {
    q: "Di mana data saya disimpan? Apakah aman kalau halaman ditutup?",
    a: "Seluruh data proyek, rencana kerja, komentar tim, baseline, PIC, dan notifikasi tersimpan otomatis di database cloud Neon Postgres (neondb). Anda juga dapat login lewat menu \"Akun / Neon DB\" untuk memisahkan workspace pribadi serta mengaktifkan sinkronisasi Realtime. Untuk cadangan offline, gunakan \"Ekspor Excel (.xlsx)\" dan \"Laporan PDF\".",
  },
  {
    q: "Bagaimana kalau saya salah hapus tugas?",
    a: "Jangan panik! Setelah menghapus tugas, akan muncul notifikasi di pojok kanan bawah selama beberapa detik. Klik tombol \"Urungkan\" untuk mengembalikannya seperti semula.",
  },
  {
    q: "Bagaimana cara kerja Baseline dan diskusi tim?",
    a: "Saat rencana kerja dibuat (atau saat menekan \"Kunci Baseline\"), jadwal awal tersimpan sebagai acuan. Anda bebas menyesuaikan tanggal mulai, durasi hari kerja (libur nasional otomatis dilewati), dan tenggat tanpa menghapus baseline. Setiap anggota tim dapat memberi tanggapan, saran, atau eskalasi di tab \"Diskusi & Saran\" pada detail tugas.",
  },
  {
    q: "Bagaimana cara mengaktifkan fitur Agen AI (Multi-Provider)?",
    a: "Klik tombol \"AI Key\" di bagian kanan atas untuk memilih salah satu dari 7 provider (Google Gemini, OpenAI, OpenRouter, Anthropic Claude, DeepSeek, Groq, atau Custom / Ollama), mengatur Base URL, menempel API Key (dienkripsi AES-256-GCM write-only), memilih model via Fetch Model, dan menguji koneksi sebelum menyimpan. Anda juga dapat mengisi GEMINI_API_KEY langsung di file .env server agar berlaku global.",
  },
  {
    q: "Bagaimana cara kerja Email Otomatis (Resend), WhatsApp (Fonnte) & Autopilot?",
    a: "Lengkapi alamat email dan no. WhatsApp tiap anggota tim di menu \"Member Proyek\". Isi RESEND_API_KEY (untuk email) dan/atau FONNTE_TOKEN (setelah scan QR nomor bot di dashboard fonnte.com) di file .env server. Di menu Analisis & Pengingat, klik tombol \"Resend / Email\" atau \"Fonnte / WA\" untuk Uji Kirim, Ambil Daftar Grup WA, menjalankan Simulasi Autopilot (Dry Run), atau mengirim langsung dari server. Riwayat kirim dan anti-spam 1x/hari tercatat di Neon DB.",
  },
];

export function UserGuide({
  onOpenNewProject,
  onOpenAddTask,
  onOpenDeptManager,
  onOpenResetModal,
  onGoToView,
}: UserGuideProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [setupTab, setSetupTab] = useState<"resend" | "fonnte" | "autopilot">("resend");

  const steps = [
    {
      num: "01",
      title: "Buat Project Baru",
      desc: "Klik tombol Mulai Project Baru di menu kiri. Isi nama proyek, penanggung jawab, tanggal mulai–selesai, dan pilih template kegiatan (atau mulai dari kosong).",
      icon: FolderPlus,
      actionLabel: "Mulai Project Baru",
      onAction: onOpenNewProject,
    },
    {
      num: "02",
      title: "Isi Daftar Kegiatan & Target",
      desc: "Tambahkan divisi jika perlu, lalu catat setiap pekerjaan lengkap dengan penanggung jawab (PIC), jadwal mulai–selesai, tahap proyek, dan tingkat prioritas.",
      icon: Plus,
      actionLabel: "Tambah Kegiatan",
      onAction: onOpenAddTask,
    },
    {
      num: "03",
      title: "Update Progres Secara Rutin",
      desc: "Pilih divisi Anda di menu atas, lalu geser angka progres (%) di tabel Rencana Kerja atau klik batang jadwal di Timeline Gantt untuk mencatat hasil dan kendala.",
      icon: UserCheck,
      actionLabel: "Buka Rencana Kerja",
      onAction: () => onGoToView("tracker"),
    },
    {
      num: "04",
      title: "Cek Risiko & Kirim Pengingat",
      desc: "Buka menu Analisis & Pengingat agar Agen AI memantau deviasi jadwal, pergeseran baseline, dan diskusi tim. Kirim pengingat otomatis ke inbox PIC (Resend), WhatsApp PIC/Grup (Fonnte), maupun notifikasi in-app.",
      icon: BellRing,
      actionLabel: "Buka Analisis & Pengingat",
      onAction: () => onGoToView("ai"),
    },
  ];

  const statusList: Array<{ status: TaskStatus; meaning: string }> = [
    {
      status: "Completed",
      meaning: "Pekerjaan sudah beres 100%.",
    },
    {
      status: "In Progress",
      meaning: "Sedang dikerjakan dan masih sesuai jadwal.",
    },
    {
      status: "At Risk",
      meaning: "Progres mulai tertinggal atau sudah dekat batas waktu.",
    },
    {
      status: "Overdue",
      meaning: "Sudah melewati batas waktu atau ada kendala yang menghambat.",
    },
    {
      status: "Not Started",
      meaning: "Belum mulai dikerjakan (progres 0%).",
    },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Panduan Singkat Cara Pakai
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Ikuti 4 langkah mudah ini untuk mulai mengatur dan memantau setiap proyek baru Anda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDeptManager}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Kelola Divisi</span>
          </button>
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

      {/* 4 Langkah Mudah */}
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
              <div>
                <button
                  type="button"
                  onClick={step.onAction}
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100/70 transition-colors"
                >
                  {step.actionLabel}
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Panduan Setting Resend, Fonnte & Autopilot */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
              Panduan Setting Email (Resend), WhatsApp (Fonnte) &amp; Autopilot
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ikuti panduan langkah demi langkah di bawah ini untuk mengaktifkan pengiriman pengingat otomatis ke email dan WhatsApp PIC maupun grup tim.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSetupTab("resend")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                setupTab === "resend"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1. Email Otomatis (Resend)</span>
            </button>
            <button
              type="button"
              onClick={() => setSetupTab("fonnte")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                setupTab === "fonnte"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>2. WhatsApp &amp; Grup (Fonnte)</span>
            </button>
            <button
              type="button"
              onClick={() => setSetupTab("autopilot")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                setupTab === "autopilot"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              <span>3. Autopilot &amp; Referensi .env</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {setupTab === "resend" && (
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
                    <div className="font-semibold text-slate-900">Buat &amp; Tempel API Key ke .env</div>
                    <p>
                      Di dashboard Resend buka menu <strong>API Keys → Create API Key</strong> (izin <em>Sending access</em>), lalu salin kunci yang diawali <code className="font-mono bg-slate-100 px-1 rounded">re_...</code> dan tempel ke variabel <code className="font-mono bg-slate-100 px-1 rounded">RESEND_API_KEY=</code> di file <code className="font-mono bg-slate-100 px-1 rounded">.env</code> server (jangan dibagikan ke publik/Git).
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
                          Biarkan <code className="font-mono bg-amber-100 px-1 rounded">EMAIL_FROM_ADDRESS=onboarding@resend.dev</code>. Resend membatasi pengiriman hanya ke <strong>alamat email pemilik akun Resend Anda</strong>.
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 space-y-1">
                        <div className="font-bold">Mode Produksi (Kirim ke Semua PIC)</div>
                        <p>
                          Buka <strong>Domains → Add Domain</strong> di Resend, tambahkan DNS (SPF/DKIM) pada domain Anda hingga status <em>Verified</em>, lalu ubah <code className="font-mono bg-emerald-100 px-1 rounded">EMAIL_FROM_ADDRESS</code> ke mis. <code className="font-mono">notifikasi@domainanda.com</code>.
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
                    <div className="font-semibold text-slate-900">(Opsional) Ringkasan Harian Manajer</div>
                    <p>
                      Isi <code className="font-mono bg-slate-100 px-1 rounded">MANAGER_EMAIL=</code> di <code className="font-mono">.env</code> agar Manajer/PMO otomatis menerima email ringkasan eksekutif harian saat ada peringatan aktif.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    5
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Lengkapi Email Member &amp; Uji Kirim</div>
                    <p>
                      Masukkan alamat email setiap penanggung jawab di menu <strong>Member Proyek</strong>, restart server (<code className="font-mono">npm run dev</code>), lalu buka <strong>Analisis &amp; Pengingat → Resend / Email → Tes Email</strong> untuk memastikan email masuk ke inbox.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          )}

          {setupTab === "fonnte" && (
            <div className="space-y-4">
              <ol className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs text-slate-700">
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Siapkan Nomor WhatsApp Khusus Bot</div>
                    <p>
                      Gunakan 1 kartu SIM baru khusus asisten kantor (mis. diberi nama profil <em>LaunchTrack Assistant</em>) dan aktifkan di aplikasi WhatsApp / WhatsApp Business di HP.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Daftar &amp; Login ke Dashboard Fonnte</div>
                    <p>
                      Buka <strong>fonnte.com</strong>, daftar akun baru, lalu masuk ke dashboard Fonnte (<code className="font-mono">md.fonnte.com</code>).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Add Device → Connect → Scan QR Code</div>
                    <p>
                      Di Fonnte buka menu <strong>Device → Add Device</strong>, isi nama &amp; nomor WA bot lalu simpan. Klik <strong>Connect</strong> untuk memunculkan QR Code, lalu dari HP nomor bot buka <strong>Perangkat Tertaut (Linked Devices) → Tautkan Perangkat</strong> dan scan QR hingga status berubah menjadi <strong>Connected</strong> (hijau).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    4
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Salin Token Perangkat ke .env</div>
                    <p>
                      Di baris perangkat yang sudah <em>Connected</em>, klik tombol <strong>Token</strong>, salin nilainya, lalu tempel ke <code className="font-mono bg-slate-100 px-1 rounded">FONNTE_TOKEN=</code> di file <code className="font-mono bg-slate-100 px-1 rounded">.env</code> server (jangan lupa restart server).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    5
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">(Opsional) Hubungkan ke Grup WhatsApp Proyek</div>
                    <p>
                      Masukkan nomor WA bot ke dalam Grup WhatsApp proyek Anda. Di LaunchTrack buka <strong>Analisis &amp; Pengingat → Fonnte / WA → Ambil Daftar Grup WA</strong>, klik <strong>Salin ID</strong> pada grup yang diinginkan (format <code className="font-mono">120363...@g.us</code>), lalu tempel ke <strong>Konfigurasi Proyek → ID Grup WhatsApp Proyek</strong> (atau isi <code className="font-mono">FONNTE_GROUP_ID=</code> di <code className="font-mono">.env</code> untuk grup default).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    6
                  </span>
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-semibold text-slate-900">Isi Nomor WA PIC &amp; Uji Kirim</div>
                    <p>
                      Pastikan setiap anggota tim sudah memiliki nomor WA (<code className="font-mono">0812...</code> atau <code className="font-mono">62812...</code>) di menu <strong>Member Proyek</strong>. Gunakan tombol <strong>Tes WA</strong> di panel <strong>Analisis &amp; Pengingat</strong> untuk menguji pengiriman ke nomor pribadi maupun ID grup.
                    </p>
                  </div>
                </li>
              </ol>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-[11px] text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 leading-relaxed">
                  <div className="font-bold text-slate-900">Tips Aman Agar Nomor WhatsApp Tidak Diblokir</div>
                  <p>
                    Selalu pisahkan nomor bot dari nomor pribadi utama, minta anggota tim menyimpan nomor bot di kontak HP mereka, dan manfaatkan proteksi anti-spam bawaan LaunchTrack (jeda kirim otomatis 2–5 detik + batas maksimal 1x/hari untuk isu yang sama per PIC).
                  </p>
                </div>
              </div>
            </div>
          )}

          {setupTab === "autopilot" && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Variabel .env</th>
                      <th className="px-3 py-2 font-semibold">Fungsi</th>
                      <th className="px-3 py-2 font-semibold">Contoh Nilai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">RESEND_API_KEY</td>
                      <td className="px-3 py-2">API Key Resend untuk kirim email otomatis</td>
                      <td className="px-3 py-2 font-mono text-slate-500">re_xxxxxxxxx</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">EMAIL_FROM_NAME</td>
                      <td className="px-3 py-2">Nama pengirim di inbox PIC</td>
                      <td className="px-3 py-2 font-mono text-slate-500">LaunchTrack AI Manager</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">EMAIL_FROM_ADDRESS</td>
                      <td className="px-3 py-2">Alamat pengirim (sandbox atau domain terverifikasi)</td>
                      <td className="px-3 py-2 font-mono text-slate-500">onboarding@resend.dev</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">MANAGER_EMAIL</td>
                      <td className="px-3 py-2">Opsional: penerima ringkasan eksekutif harian</td>
                      <td className="px-3 py-2 font-mono text-slate-500">pmo@perusahaan.com</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">FONNTE_TOKEN</td>
                      <td className="px-3 py-2">Token perangkat Fonnte setelah scan QR</td>
                      <td className="px-3 py-2 font-mono text-slate-500">(salin dari dashboard Fonnte)</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">FONNTE_COUNTRY_CODE</td>
                      <td className="px-3 py-2">Kode negara default untuk normalisasi nomor 08...</td>
                      <td className="px-3 py-2 font-mono text-slate-500">62</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">FONNTE_GROUP_ID</td>
                      <td className="px-3 py-2">Opsional: ID Grup WA default lintas proyek</td>
                      <td className="px-3 py-2 font-mono text-slate-500">120363xxxxxx@g.us</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">AUTOPILOT_ENABLED</td>
                      <td className="px-3 py-2">Aktifkan penjadwal otomatis lokal (Sen–Jum)</td>
                      <td className="px-3 py-2 font-mono text-slate-500">true / false</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">AUTOPILOT_SEND_HOUR</td>
                      <td className="px-3 py-2">Jam lokal mulai kirim harian (0–23)</td>
                      <td className="px-3 py-2 font-mono text-slate-500">8</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">CRON_SECRET</td>
                      <td className="px-3 py-2">Token pengaman endpoint Vercel Cron</td>
                      <td className="px-3 py-2 font-mono text-slate-500">(string acak panjang)</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 leading-relaxed text-slate-700">
                  <div className="font-bold text-slate-900">Mode Lokal (Server Berjalan)</div>
                  <p>
                    Set <code className="font-mono bg-white px-1 border border-slate-200 rounded">AUTOPILOT_ENABLED=true</code> di <code className="font-mono">.env</code> lalu restart server. Setiap hari kerja mulai jam <code className="font-mono">AUTOPILOT_SEND_HOUR</code>, agen otomatis memindai proyek di Neon DB dan mengirim Email/WA.
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 leading-relaxed text-slate-700">
                  <div className="font-bold text-slate-900">Mode Cloud / Vercel Cron (24/7)</div>
                  <p>
                    Atur seluruh variabel di <strong>Vercel Environment Variables</strong>, isi <code className="font-mono">CRON_SECRET</code>, lalu jadwalkan pemanggilan <code className="font-mono">GET /api/autopilot/cron</code> dengan header <code className="font-mono">Authorization: Bearer &lt;CRON_SECRET&gt;</code>. Anti-spam tercatat permanen di Neon DB.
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
            <button
              type="button"
              onClick={() => onGoToView("settings")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Buka Konfigurasi Proyek</span>
            </button>
            <button
              type="button"
              onClick={() => onGoToView("ai")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Analisis &amp; Pengingat (Tes Kirim)</span>
            </button>
          </div>
        </div>
      </section>

      {/* 5 Tahap Proyek (PMBOK Sederhana) */}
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
      {/* Arti Warna Status */}
      <section className="xl:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Arti Warna & Status Pekerjaan
          </h3>
          <button
            type="button"
            onClick={onOpenResetModal}
            className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
          >
            Cadangan & Reset Data
          </button>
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
      </section>

      {/* Tanya Jawab Umum */}
      <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
          Pertanyaan yang Sering Ditanyakan
        </h3>
        <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-xl overflow-hidden">
          {FAQS.map((faq, idx) => {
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
