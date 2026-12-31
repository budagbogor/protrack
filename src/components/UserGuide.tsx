import { useState } from "react";
import {
  BellRing,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
  UserCheck,
} from "lucide-react";
import {
  PMBOK_PHASES,
  PMBOK_PHASE_DESCRIPTIONS,
  STATUS_COLORS,
  STATUS_LABELS,
  TaskStatus,
} from "../types/actionPlan";

interface UserGuideProps {
  onOpenAddTask: () => void;
  onOpenDeptManager: () => void;
  onOpenResetModal: () => void;
  onGoToView: (view: "dashboard" | "tracker" | "ai") => void;
}

const FAQS = [
  {
    q: "Penyimpanan dan Persistensi Data",
    a: "Seluruh data rencana kerja, daftar departemen, log pembaruan, dan tanggal acuan tersimpan otomatis pada penyimpanan lokal browser (localStorage). Gunakan menu Cadangan & Reset Data untuk ekspor JSON atau CSV.",
  },
  {
    q: "Penghapusan Data Simulasi Awal",
    a: "Buka menu Cadangan & Reset Data pada panel navigasi kiri, lalu pilih Hapus Semua Data Sekarang untuk mengosongkan daftar rencana kerja sebelum pengisian data aktual.",
  },
  {
    q: "Ekspor Laporan dan Pertukaran Data",
    a: "Pilih Unduh Excel (CSV) untuk pelaporan rapat manajemen, atau gunakan Ekspor/Impor JSON untuk mencadangkan dan memindahkan seluruh basis data antar perangkat.",
  },
  {
    q: "Fungsi Tanggal Acuan Simulasi",
    a: "Pengaturan tanggal di bilah atas menentukan titik acuan perhitungan deviasi jadwal (belum dimulai, tertinggal, H-3 tenggat, dan overdue) pada seluruh grafik serta modul analisis.",
  },
  {
    q: "Konfigurasi Modul Analisis & Pengingat",
    a: "Modul Analisis & Pengingat memproses data melalui server menggunakan GEMINI_API_KEY yang dikonfigurasi pada pengaturan lingkungan server.",
  },
];

export function UserGuide({
  onOpenAddTask,
  onOpenDeptManager,
  onOpenResetModal,
  onGoToView,
}: UserGuideProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const steps = [
    {
      num: "01",
      title: "Piagam Proyek & Rentang Kalender",
      desc: "Atur identitas proyek, PIC utama, durasi proyek (3 bulan, 6 bulan, 1 tahun, 2–3 tahun, atau tanggal kustom), serta target Go-Live pada menu Konfigurasi Proyek.",
      icon: RotateCcw,
      actionLabel: "Kelola & Reset Data",
      onAction: onOpenResetModal,
    },
    {
      num: "02",
      title: "Pengaturan Divisi & Rencana Kerja",
      desc: "Tambahkan divisi baru bila diperlukan, lalu catat rencana kerja beserta fase PMBOK, PIC, tanggal mulai, rencana selesai, dan prioritas.",
      icon: Plus,
      actionLabel: "Tambah Rencana Kerja",
      onAction: onOpenAddTask,
    },
    {
      num: "03",
      title: "Pembaruan Progres Departemen",
      desc: "Pilih departemen pada pemilih peran di bilah atas, lalu perbarui persentase realisasi, status, dan catatan kendala.",
      icon: UserCheck,
      actionLabel: "Buka Rencana Kerja",
      onAction: () => onGoToView("tracker"),
    },
    {
      num: "04",
      title: "Audit Risiko & Pengingat PIC",
      desc: "Tinjau deviasi jadwal pada menu Analisis & Pengingat untuk menyusun laporan audit risiko dan draf pesan pengingat PIC.",
      icon: BellRing,
      actionLabel: "Buka Analisis & Pengingat",
      onAction: () => onGoToView("ai"),
    },
  ];

  const statusList: Array<{ status: TaskStatus; meaning: string }> = [
    {
      status: "Completed",
      meaning: "Realisasi 100%, seluruh keluaran telah diselesaikan.",
    },
    {
      status: "In Progress",
      meaning: "Pelaksanaan berlangsung sesuai lini masa yang ditetapkan.",
    },
    {
      status: "At Risk",
      meaning: "Realisasi tertinggal >= 15% dari target jadwal atau mendekati tenggat (H-3).",
    },
    {
      status: "Overdue",
      meaning: "Melewati batas waktu rencana selesai atau terdapat kendala penghambat.",
    },
    {
      status: "Not Started",
      meaning: "Realisasi 0% dan belum memasuki tahap pelaksanaan.",
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Panduan Operasional Sistem (PMBOK Sederhana)
          </h2>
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
            <span>Ringkasan Eksekutif</span>
          </button>
        </div>
      </section>

      {/* Prosedur Operasional */}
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
                    TAHAP {step.num}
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

      {/* Siklus Proyek 5 Fase (PMBOK Sederhana) */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
          Siklus Manajemen Proyek (5 Fase PMBOK Sederhana)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PMBOK_PHASES.map((phase, idx) => (
            <div
              key={phase}
              className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5"
            >
              <div className="text-[11px] font-mono font-semibold text-blue-700">
                FASE 0{idx + 1}
              </div>
              <div className="text-xs font-semibold text-slate-900">
                {phase}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {PMBOK_PHASE_DESCRIPTIONS[phase]}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Klasifikasi Status */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
          Klasifikasi Status Pelaksanaan
        </h3>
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

      {/* Referensi Teknis */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
          Referensi Teknis & Pengelolaan Data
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
