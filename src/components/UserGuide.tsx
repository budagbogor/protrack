import { useState } from "react";
import {
  BellRing,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Plus,
  UserCheck,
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
  onGoToView: (view: "dashboard" | "tracker" | "ai") => void;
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
    q: "Bagaimana cara kerja Email Otomatis (Resend) & Autopilot?",
    a: "Lengkapi alamat email setiap anggota tim di menu \"Member Proyek\", lalu isi RESEND_API_KEY di file .env server. Di menu Analisis & Pengingat, klik tombol \"Email & Autopilot\" untuk melakukan Uji Kirim Email, menjalankan Simulasi Autopilot (Dry Run), atau mengirim email HTML otomatis langsung dari server ke inbox PIC. Riwayat pengiriman dan proteksi anti-spam (maksimal 1x/hari untuk isu yang sama) tercatat otomatis di Neon DB.",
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
      desc: "Buka menu Analisis & Pengingat agar Agen AI memantau deviasi jadwal, pergeseran baseline, dan diskusi tim. Kirim pengingat langsung ke inbox PIC lewat Resend (atau autopilot terjadwal), notifikasi in-app, maupun draf WhatsApp.",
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
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Panduan Singkat Cara Pakai
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Ikuti 4 langkah mudah ini untuk mulai mengatur dan memantau setiap proyek baru Anda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenDeptManager}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Kelola Divisi</span>
          </button>
          <button
            type="button"
            onClick={() => onGoToView("dashboard")}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lihat Ringkasan</span>
          </button>
        </div>
      </section>

      {/* 4 Langkah Mudah */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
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

      {/* 5 Tahap Proyek (PMBOK Sederhana) */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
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

      {/* Arti Warna Status */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Arti Warna & Status Pekerjaan
          </h3>
          <button
            type="button"
            onClick={onOpenResetModal}
            className="text-xs font-medium text-blue-600 hover:underline"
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
                className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
              >
                <span
                  className={`inline-flex items-center justify-center px-2.5 py-1 text-xs font-medium rounded border w-44 shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border}`}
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
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
          Pertanyaan yang Sering Ditanyakan
        </h3>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.q} className="bg-white">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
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
  );
}
