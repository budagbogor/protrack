# Product Requirements Document (PRD) — LaunchTrack PMBOK

**Nama Produk:** LaunchTrack PMBOK (Program & Project Readiness Tracker)  
**Metodologi:** PMBOK Sederhana (5 Fase Siklus Proyek)  
**Bahasa Antarmuka:** Bahasa Indonesia (Formal Korporat)  
**Platform:** Web Aplikasi Responsif (Desktop & Mobile)  

---

## 1. Ringkasan Eksekutif & Visi Produk

**LaunchTrack PMBOK** adalah aplikasi web manajemen proyek kolaboratif dan pemantauan eksekutif yang menyederhanakan kerangka kerja **PMBOK (Project Management Body of Knowledge)** menjadi 5 fase operasional yang praktis dan mudah dipahami oleh pengguna non-teknis.

Aplikasi ini dirancang fleksibel untuk memantau proyek dalam rentang waktu apa pun—mulai dari inisiatif jangka pendek (3–6 bulan), proyek tahunan (1 tahun), hingga program multi-tahun (2–3 tahun atau tanggal kustom)—dengan dukungan pemantauan progres real-time lintas departemen, visualisasi Gantt adaptif, persistensi data lokal, serta modul analisis risiko dan draf pengingat PIC berbasis Gemini AI.

---

## 2. Permasalahan & Sasaran Bisnis

### 2.1 Permasalahan yang Diselesaikan
1. Pelacakan kesiapan proyek lintas departemen kerap terfragmentasi di banyak spreadsheet terpisah sehingga manajemen sulit menilai kesiapan aktual proyek secara menyeluruh.
2. Penerapan PMBOK versi lengkap sering kali terlalu kompleks dan birokratis untuk tim operasional harian.
3. Keterlambatan awal (*missed start*) dan penurunan laju progres sering tidak terdeteksi hingga mendekati tenggat Go-Live.
4. PMO dan pimpinan proyek menghabiskan waktu lama untuk merangkum status risiko dan menyusun pesan tindak lanjut manual ke masing-masing PIC.

### 2.2 Sasaran Produk
- Menyediakan satu sumber kebenaran (*single source of truth*) progres proyek lintas divisi dalam antarmuka formal dan terstruktur.
- Menyederhanakan tata kelola PMBOK ke dalam 5 fase yang intuitif serta mendukung proyek multi-bulan maupun multi-tahun.
- Mendeteksi deviasi jadwal secara otomatis berdasarkan tanggal acuan dan mempercepat koordinasi melalui draf pengingat siap salin.

---

## 3. Pengguna & Kontrol Akses (Role Switcher)

Aplikasi menyediakan simulasi akses multi-departemen melalui pemilih peran (*Role / Department Switcher*) di bilah atas:

| Peran / Cakupan | Hak Tampil & Akses | Fokus Penggunaan |
| :--- | :--- | :--- |
| **Manajemen / PMO (`Semua Departemen`)** | Melihat dan menyunting seluruh rencana kerja lintas departemen, memantau seluruh metrik agregat, mengatur Konfigurasi Proyek, mengelola divisi, serta melakukan ekspor/impor/reset data. | Pemantauan kesiapan menyeluruh, identifikasi bottleneck lintas divisi, dan eskalasi pengingat PIC. |
| **PIC / Kepala Departemen** *(Default: Operation, Supply Chain, Merchandise, Human Capital, Engineering, Marketing + Divisi Kustom)* | Memfokuskan dashboard, daftar rencana kerja, timeline, dan analisis AI pada departemen terpilih; tugas departemen lain ditandai *read-only* di tabel agar pembaruan tetap terfokus. | Memperbarui persentase progres (%), status pelaksanaan, kendala/blocker, serta menambah rencana kerja divisi. |

---

## 4. Kerangka PMBOK Sederhana (5 Fase Siklus Proyek)

Setiap rencana kerja (`ActionTask`) diklasifikasikan ke dalam salah satu dari 5 fase siklus proyek berikut:

1. **01. Inisiasi** — Penetapan tujuan, ruang lingkup, struktur tim, dan mandat awal proyek (termasuk Piagam Proyek Ringkas di menu Konfigurasi Proyek).
2. **02. Perencanaan** — Penyusunan jadwal, anggaran, standar kerja, desain, dan rencana pengadaan.
3. **03. Eksekusi** — Pelaksanaan pekerjaan inti, pengembangan, pengadaan, dan koordinasi operasional.
4. **04. Pemantauan & Pengendalian** — Pengujian kualitas (UAT), simulasi, audit progres, dan pengendalian risiko.
5. **05. Penutupan** — Serah terima hasil akhir, kesiapan Go-Live, dan penyelesaian administratif.

---

## 5. Persyaratan Fungsional (Functional Requirements)

### FR-01: Navigasi, Countdown & Simulasi Tanggal Acuan
- **Sidebar Navigasi:** Menampilkan judul proyek aktif, target tanggal Go-Live, hitung mundur sisa hari kalender & sisa hari kerja efektif, PIC utama proyek, progres waktu berjalan, serta menu navigasi (*Ringkasan Eksekutif*, *Rencana Kerja*, *Analisis & Pengingat*, *Konfigurasi Proyek*, *Panduan Sistem*).
- **Tanggal Acuan Simulasi:** Pemilih tanggal di header memungkinkan manajemen mensimulasikan tanggal evaluasi tertentu dalam rentang proyek untuk melihat kalkulasi deviasi, garis acuan Timeline/Gantt, dan analisis AI secara akurat.

### FR-02: Konfigurasi Proyek (Piagam Proyek & Rentang Waktu Fleksibel)
- **Piagam Proyek Ringkas & Identitas:** Pengaturan Judul Proyek, Kode Referensi Proyek, Label Periode, serta Tujuan & Ruang Lingkup Proyek (*Project Charter*).
- **Penanggung Jawab & Tata Kelola:** Pengaturan Project Manager / PIC Utama, email/kontak koordinator, dan *Project Sponsor*.
- **Kalender & Preset Durasi:** Tombol preset cepat **3 Bulan**, **6 Bulan**, **1 Tahun**, **2 Tahun**, dan **3 Tahun** (otomatis menghitung Batas Akhir Pelaksanaan, Target Go-Live, dan Label Periode), input tanggal kustom, serta pilihan hari kerja efektif (`Senin–Jumat`, `Senin–Sabtu`, `Setiap Hari`).
- **Parameter Evaluasi & Ambang Risiko:** Pengaturan Peringatan Tenggat (`H-N` hari), Toleransi Keterlambatan (`%`), Jendela *Critical Path* (hari), dan Prioritas Default rencana baru.

### FR-03: Ringkasan Eksekutif (Executive Dashboard)
- **4 Kartu KPI Utama:**
  1. **Tingkat Kesiapan (%):** Persentase realisasi rata-rata dibandingkan target jadwal ideal (*expected pace*) pada tanggal acuan beserta selisih delta.
  2. **Rencana Selesai:** Rasio tugas `Completed` terhadap total rencana kerja.
  3. **Dalam Pelaksanaan:** Jumlah tugas `In Progress` dan informasi tugas `Not Started`.
  4. **Deviasi & Risiko:** Total tugas berstatus `At Risk` dan `Overdue`.
- **Strip Siklus Proyek (5 Fase PMBOK):** 5 kartu interaktif yang menampilkan jumlah tugas selesai, persentase capaian fase, jumlah deviasi, dan bar warna status. Mengklik kartu fase langsung membuka tab Rencana Kerja terfilter pada fase tersebut.
- **Grafik Interaktif (Recharts):**
  - *Capaian per Departemen* (Bar Chart klik-untuk-filter per departemen) dan *Tren Periode* (Area Chart perbandingan *Realisasi Aktual* vs *Target Jadwal* dengan titik checkpoint adaptif untuk proyek berdurasi bulanan hingga multi-tahun).
  - *Distribusi Status* (Donut Chart untuk 5 klasifikasi status: Selesai [Hijau], Sedang Berjalan [Biru], Berisiko [Kuning/Amber], Terlambat [Merah], Belum Mulai [Abu-abu]).
- **Daftar Critical Path:** Daftar tugas berprioritas *Kritis*/*Tinggi* atau mendekati tenggat dalam jendela *Critical Path* serta tugas terlambat, lengkap dengan tombol pembaruan cepat.

### FR-04: Pelacakan Rencana Kerja (Tabel & Timeline/Gantt)
- **Mode Tabel Interaktif:**
  - Filter multi-kriteria: Pencarian teks (ID, judul, PIC, catatan), Departemen, **Fase PMBOK**, Periode/Bulan, Status, dan Prioritas.
  - Menampilkan ID, Judul & Deskripsi, Departemen, Fase PMBOK, PIC, Jadwal Mulai–Selesai, **Progress Slider cepat (0–100%)**, Badge Status, Prioritas, serta Catatan/Kendala terbaru.
  - Penanda *read-only* untuk tugas departemen lain saat mode akses departemen aktif.
- **Formulir Tambah/Ubah & Modal Pembaruan Progres:**
  - Input lengkap rencana kerja termasuk penambahan **+ Divisi Baru** secara inline dan pemilihan Fase PMBOK.
  - Modal Pembaruan Progres dilengkapi slider persentase (kelipatan 5%), tombol preset (`0%`, `25%`, `50%`, `75%`, `100%`), pembaruan status otomatis, pencatatan kendala/blocker, nama PIC pengubah, dan **Riwayat Log Pembaruan** kronologis.
- **Mode Timeline / Gantt:**
  - Pengelompokan **Per Departemen** atau **Per Fase PMBOK**.
  - Skala kolom header otomatis: kolom **Bulanan** untuk proyek ≤14 bulan dan kolom **Kuartalan (`Q1 '27`, dst.)** untuk proyek >14 bulan hingga multi-tahun.
  - Garis vertikal merah penanda Tanggal Acuan Simulasi serta batang progres yang dapat diklik untuk membuka modal pembaruan.

### FR-05: Manajemen Divisi, Ekspor/Impor & Reset Data
- **Kelola Departemen / Divisi:** Tambah divisi baru secara dinamis dan hapus divisi yang belum memiliki rencana kerja terkait.
- **Ekspor & Impor Data:**
  - **Unduh CSV:** Menghasilkan berkas CSV siap buka di Excel/Google Sheets mencakup seluruh kolom termasuk Fase PMBOK, progres, status, kendala, dan log terakhir.
  - **Ekspor & Impor JSON:** Cadangan dan pemulihan seluruh state (tugas, departemen, konfigurasi proyek, tanggal simulasi) dengan normalisasi otomatis untuk berkas JSON lama.
- **Reset & Data Simulasi:**
  - *Hapus Semua Data Sekarang*: Mengosongkan rencana kerja menjadi 0 item (dengan opsi mereset daftar departemen ke 6 default) agar siap diisi data aktual dari awal.
  - *Muat Data Simulasi*: Memulihkan 20 data contoh realistis lintas 6 departemen dan 5 fase PMBOK.

### FR-06: Modul Analisis & Pengingat Berbasis AI
- **Radar Deteksi Deviasi Otomatis (4 Kategori):**
  1. *Belum Dimulai (Lewat Jadwal)* — Melewati tanggal mulai dengan progres 0%.
  2. *Progres Tertinggal* — Sedang berjalan namun selisih di bawah jadwal ideal melebihi toleransi (`behindTolerancePct`).
  3. *H-N Tenggat / Overdue* — Belum selesai dan masuk batas `dueSoonDays` atau melewati tenggat.
  4. *Belum Tuntas (Lewat Tenggat)* — Melewati tanggal rencana selesai dengan progres <100%.
- **4 Fitur Analisis & Pengingat (Gemini AI Server-Side):**
  1. **Audit Risiko:** Evaluasi status proyek (*AMAN*, *PERLU PERHATIAN*, *BERISIKO TINGGI*), evaluasi per Fase PMBOK dan departemen tertinggal, analisis bottleneck, serta proyeksi 14 hari ke depan.
  2. **Draf Pengingat PIC:** Output JSON terstruktur berisi draf pesan formal siap salin (tombol *Salin Pesan* untuk WhatsApp/Email) per departemen/PIC beserta tingkat urgensi (*Kritis*, *Tinggi*, *Sedang*).
  3. **Rekomendasi Tindak Lanjut:** 3–5 langkah aksi prioritas mingguan lengkap dengan PIC, tenggat eksekusi, dan dampak kesiapan.
  4. **Konsultasi Data (Chat Interaktif):** Tanya jawab bebas berbasis data proyek real-time dan riwayat percakapan, dilengkapi pertanyaan cepat.

### FR-07: Panduan Operasional Sistem
- Halaman dokumentasi terintegrasi yang memuat 4 tahap penggunaan, penjelasan ringkas 5 Fase PMBOK, tabel klasifikasi status warna, serta referensi teknis pengelolaan data.

---

## 6. Model Data & Persistensi

Seluruh data tersimpan otomatis di `localStorage` browser melalui lapisan repositori terpusat sehingga mudah dimigrasikan ke backend database (seperti PostgreSQL/Supabase atau Firestore) di masa depan:

### 6.1 Entitas `ActionTask`
- `id` (`string`) — Kode unik berbasis prefiks departemen (contoh: `OPS-01`, `SC-02`)
- `title` (`string`) — Nama rencana kerja
- `description` (`string`) — Deskripsi dan target keluaran
- `department` (`string`) — Nama departemen/divisi
- `phase` (`PmbokPhase`) — Salah satu dari 5 fase PMBOK
- `pic` (`string`) — Nama penanggung jawab
- `startDate` (`string`, `YYYY-MM-DD`) — Tanggal mulai rencana
- `deadline` (`string`, `YYYY-MM-DD`) — Tanggal target selesai
- `progress` (`number`, `0–100`) — Persentase realisasi
- `status` (`TaskStatus`) — `Completed` | `In Progress` | `At Risk` | `Overdue` | `Not Started`
- `priority` (`TaskPriority`) — `Kritis` | `Tinggi` | `Sedang` | `Rendah`
- `lastUpdateNote` (`string`) & `blockerNote` (`string?`)
- `lastUpdatedBy` (`string`), `lastUpdatedAt` (`string`), `logs` (`UpdateLog[]`)

### 6.2 Entitas `ProjectConfig`
- Identitas & Charter: `projectTitle`, `projectCode`, `programPeriodLabel`, `projectDescription`
- Tata Kelola: `projectLead`, `projectLeadContact`, `sponsorName`
- Kalender: `startDate`, `endDate`, `goLiveDate`, `workdays` (`mon-fri` | `mon-sat` | `all-days`)
- Parameter Evaluasi: `dueSoonDays`, `behindTolerancePct`, `criticalWindowDays`, `defaultPriority`

---

## 7. Arsitektur Teknis & Persyaratan Non-Fungsional

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, dan Lucide React.
- **Backend Proxy:** Node.js + Express (`server.ts`) pada port 3000 yang melayani frontend SPA serta endpoint AI `/api/health`, `/api/ai/analyze`, dan `/api/ai/chat` menggunakan SDK resmi `@google/genai`.
- **Keamanan:** `GEMINI_API_KEY` diproses secara eksklusif di sisi server dan tidak pernah diekspos ke sisi klien.
- **Kualitas UI/UX:** Desain korporat bersih, angka tabular (`tabular-nums`), tidak menggunakan dialog browser natif (`alert`/`confirm`), dan responsif di berbagai ukuran layar.

---

## 8. Indikator Keberhasilan Produk (Success Metrics)

1. **Ketercakupan Tata Kelola:** 100% rencana kerja lintas departemen terklasifikasi dalam 5 fase PMBOK dan terpantau pada satu dashboard terpusat.
2. **Kecepatan Deteksi Deviasi:** Setiap tugas yang terlambat mulai atau tertinggal melebihi ambang toleransi terdeteksi otomatis berdasarkan tanggal acuan.
3. **Efisiensi Koordinasi:** Waktu penyusunan draf tindak lanjut untuk PIC lintas departemen berkurang secara signifikan melalui fitur generator pengingat siap salin.
