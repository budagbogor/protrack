# LaunchTrack — Enterprise Project Governance & AI Monitoring

**LaunchTrack** adalah aplikasi web manajemen, kolaborasi lintas divisi, dan pemantauan proyek berbasis **React + TypeScript + Express + Neon Postgres** dengan **Agen AI Manajer Proyek**, penjadwalan **Predecessor (MS Project)**, **KPI Bersama & KPI Divisi**, **Alur Review & Persetujuan**, **Intervensi Leader & Recovery Plan**, serta **pengingat otomatis Email (Resend) & WhatsApp (Fonnte)**.

- **URL Produksi (Vercel):** https://protrack-dusky.vercel.app
- **Dokumentasi Lengkap:**
  - [Panduan Pengguna Lengkap](docs/PANDUAN_PENGGUNA.md)
  - [Arsitektur Teknis, Skema DB & Referensi API](docs/ARSITEKTUR_DAN_API.md)

---

## Fitur Utama

| Kategori | Kapabilitas |
| :--- | :--- |
| **Multi-Proyek & Kalender Kerja** | Kelola banyak proyek dalam satu workspace, preset durasi (3 bln – 3 thn), mode hari kerja (`Sen–Jum`, `Sen–Sab`, `7 hari`), serta kalkulasi otomatis hari libur nasional Indonesia (2026–2028). |
| **4-Role RBAC (Neon Auth Session)** | Autentikasi aman (`scrypt` + cookie `HttpOnly` HMAC-SHA256 `lt_session`) untuk 4 peran: **Super Admin**, **Admin (Project Leader)**, **Kepala Divisi (`dept_lead`)**, dan **Member**. |
| **Predecessor (MS Project)** | Relasi jadwal `Finish-to-Start (FS)`, `Start-to-Start (SS)`, `Finish-to-Finish (FF)`, `Start-to-Finish (SF)`, dan `Manual` lengkap dengan `Lag / Lead`, kalkulasi berjenjang (`A → B → C`), dan deteksi siklus otomatis. |
| **Kolaborasi Lintas Divisi** | Setiap aktivitas memiliki 1 **Departemen Utama (Lead)** serta opsi **Divisi Terlibat** (multi-select) atau **`All Team`**, tanpa *double-counting* di grafik capaian. |
| **Tujuan Bersama, KPI & Bobot Tugas** | Tetapkan **Tujuan Bersama (`sharedGoal`)**, **KPI Bersama**, dan **KPI per Divisi** dengan capaian aktual terukur serta **Bobot Tugas (`1–10`)** untuk perhitungan kesiapan proyek berbobot. |
| **Alur Persetujuan Rencana** | Rencana dari Kepala Divisi otomatis masuk **`Menunggu Review`**, lalu Project Leader dapat **`Setujui`** atau **`Minta Revisi`** dengan catatan alasan tertulis. |
| **Intervensi Leader & Audit Trail** | Tab **Intervensi & Pemulihan** mendukung arahan **Perhatian / Red Flag Kritis** (opsional auto-kirim Email/WA), **Recovery Plan**, dan **Jejak Audit** perubahan jadwal/PIC/persetujuan. |
| **Cross-Department Bottleneck** | Deteksi otomatis (langsung & transitif) atas tugas terlambat/berisiko yang sedang menahan divisi lain di **Ringkasan Eksekutif** & **Timeline Gantt**. |
| **Agen AI Manajer (7 Provider)** | Mendukung Google Gemini, OpenAI, OpenRouter, Anthropic Claude, DeepSeek, Groq, dan Custom/Ollama. Kredensial disimpan terenkripsi **AES-256-GCM write-only** di Neon DB. |
| **Jon — Asisten AI Pakar Proyek** | Floating AI assistant (`Tanya Jon`) berpengalaman 10+ tahun (PMBOK, Microsoft Project, Primavera, Jira, Asana) yang membaca LIVE seluruh proyek, aktivitas, KPI, Predecessor, bottleneck, review, intervensi, dan log di Neon DB menggunakan API key AI global aplikasi. |
| **Notifikasi & Autopilot 24/7** | Pengiriman otomatis via **Resend (Email)** dan **Fonnte (WhatsApp / Grup WA)**, anti-spam 1x/hari tercatat di Neon DB, mendukung penjadwal lokal & Vercel Cron. |
| **Laporan PDF & Excel** | Ekspor **Laporan PDF** eksekutif (grafik, analisa & rekomendasi), **Ekspor/Impor Excel (`.xlsx`)**, dan pemulihan hapus (*Undo*). |

---

## Matriks 4 Peran & Hak Akses

| Hak Akses / Fitur | Super Admin | Admin (Project Leader) | Kepala Divisi | Member |
| :--- | :---: | :---: | :---: | :---: |
| Konfigurasi AI Vault, Email/WA Vault, Hapus Semua Data, Hapus Akun | ✅ | ❌ | ❌ | ❌ |
| Kelola Akun Admin / Super Admin | ✅ | ❌ | ❌ | ❌ |
| Kelola Akun Kepala Divisi & Member | ✅ | ✅ | ❌ | ❌ |
| Buat / Hapus Proyek, Konfigurasi Proyek, Kunci Baseline | ✅ | ✅ | ❌ | ❌ |
| Kelola Tujuan Bersama & KPI Bersama | ✅ | ✅ | ❌ | ❌ |
| Setujui / Minta Revisi Rencana & Kirim Intervensi / Red Flag | ✅ | ✅ | ❌ | ❌ |
| Tambah / Edit Rencana & KPI Divisi | ✅ (Semua) | ✅ (Semua) | ✅ (Divisinya saja)* | ❌ |
| Update Progres, Diskusi & Recovery Plan | ✅ | ✅ | ✅ | ✅ |
| Lihat Dashboard, Timeline Gantt, PDF/Excel & Agen AI | ✅ | ✅ | ✅ | ✅ |

*\*Rencana yang dibuat atau diubah oleh Kepala Divisi otomatis berstatus **Menunggu Review** hingga disetujui oleh Project Leader.*

---

## Stack Teknologi

- **Frontend:** React 19, TypeScript, Vite 8 (Rolldown code-splitting), Tailwind CSS v4, Recharts, Lucide Icons, jsPDF + html2canvas, `read-excel-file` / `write-excel-file`
- **Backend / API:** Express 4 (dibagi antara `server.ts` lokal dan Vercel Serverless Function `api/index.ts`)
- **Database & Cloud:** Neon Postgres (`pg`), Neon Auth, Neon Realtime
- **Integrasi:** Multi-provider AI API, Resend (Email), Fonnte (WhatsApp Gateway)

---

## Menjalankan di Lokal

1. **Instal dependensi:**
   ```bash
   npm install
   ```
2. **Siapkan environment variable:**
   Salin `.env.example` menjadi `.env`, lalu isi minimal:
   - `DATABASE_URL` — connection string Neon Postgres Anda
   - `AI_VAULT_SECRET` — string acak panjang (mis. 64 hex) untuk enkripsi AES-256-GCM vault & tanda tangan sesi `lt_session`
   - Opsional (bisa juga diisi langsung dari menu **Pengaturan** di dalam aplikasi): `GEMINI_API_KEY`, `RESEND_API_KEY`, `FONNTE_TOKEN`, `CRON_SECRET`.
3. **Jalankan migrasi database:**
   ```bash
   npx tsx scripts/migrate.ts
   ```
4. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`. Saat tabel `app_users` masih kosong, aplikasi otomatis menampilkan layar **Buat Akun Super Admin Pertama**.

---

## Perintah Pengujian & Build

```bash
# Type check ketat
npx tsc --noEmit --noUnusedLocals --noUnusedParameters

# Unit test (27 test / 6 suite)
npm test

# Build produksi frontend + bundle server
npm run build
```

---

## Deploy ke Vercel

1. Hubungkan repository ke proyek Vercel (sudah dikonfigurasi lewat [vercel.json](vercel.json) dan [api/index.ts](api/index.ts)).
2. Tambahkan variabel environment di **Vercel Dashboard → Settings → Environment Variables**:
   - Wajib: `DATABASE_URL`, `AI_VAULT_SECRET`
   - Opsional/Global: `APP_URL`, `CRON_SECRET`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS`, `FONNTE_TOKEN`, `FONNTE_COUNTRY_CODE`, `FONNTE_GROUP_ID`, `MANAGER_EMAIL`, `NEON_AUTH_*`, `NEON_REALTIME_*`.
3. Pastikan domain Vercel terdaftar di **Neon Auth Trusted Domains** dan `allowedOrigins` di [neon.ts](neon.ts).
4. Setelah redeploy, Super Admin dapat mengelola API Key AI, Email (Resend), WhatsApp (Fonnte), dan akun tim langsung melalui menu **Pengaturan**.
