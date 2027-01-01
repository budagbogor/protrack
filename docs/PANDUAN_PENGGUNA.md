# Panduan Pengguna Lengkap — LaunchTrack

Panduan operasional lengkap untuk **Super Admin**, **Admin (Project Leader)**, **Kepala Divisi**, dan **Member** dalam mengelola proyek lintas divisi menggunakan **LaunchTrack**.

---

## Daftar Isi
1. [Login & Inisialisasi Akun Pertama](#1-login--inisialisasi-akun-pertama)
2. [Manajemen Pengguna & 4 Peran](#2-manajemen-pengguna--4-peran)
3. [Memulai Proyek Baru (Wizard 3 Langkah)](#3-memulai-proyek-baru-wizard-3-langkah)
4. [Penjadwalan Predecessor (MS Project)](#4-penjadwalan-predecessor-ms-project)
5. [Kolaborasi Lintas Divisi & All Team](#5-kolaborasi-lintas-divisi--all-team)
6. [Tujuan Bersama, KPI & Bobot Tugas](#6-tujuan-bersama-kpi--bobot-tugas)
7. [Alur Review & Persetujuan Rencana](#7-alur-review--persetujuan-rencana)
8. [Intervensi Terstruktur Leader, Recovery Plan & Jejak Audit](#8-intervensi-terstruktur-leader-recovery-plan--jejak-audit)
9. [Deteksi Hambatan Lintas Divisi (Bottleneck)](#9-deteksi-hambatan-lintas-divisi-bottleneck)
10. [Agen AI Manajer, Email (Resend), WhatsApp (Fonnte) & Autopilot](#10-agen-ai-manajer-email-resend-whatsapp-fonnte--autopilot)
11. [Laporan PDF, Excel, Cadangan & Reset Data](#11-laporan-pdf-excel-cadangan--reset-data)
12. [Troubleshooting Umum](#12-troubleshooting-umum)

---

## 1. Login & Inisialisasi Akun Pertama

1. Buka aplikasi LaunchTrack (produksi: https://protrack-dusky.vercel.app atau lokal: `http://localhost:3000`).
2. Jika **belum ada akun** di database Neon (`app_users`), layar **Inisialisasi Akun Super Admin Pertama** otomatis tampil. Isi nama lengkap, email, dan password (minimal 8 karakter).
3. Setelah akun Super Admin pertama dibuat, halaman pendaftaran publik otomatis terkunci dan beralih ke **form login**.
4. Setiap pengguna dapat mengganti password sendiri lewat **Menu Profil (kanan atas) → Ganti Password**, serta keluar lewat **Keluar**.

---

## 2. Manajemen Pengguna & 4 Peran

Akun dikelola melalui **Pengaturan → Pengguna & Akses** (Super Admin) atau **Member Proyek** (Super Admin & Admin).

- **Super Admin:** Akses penuh termasuk kredensial AI/Email/WhatsApp (Neon Vault), pengelolaan akun semua peran, hapus akun, dan reset seluruh data proyek.
- **Admin (Project Leader):** Membuat/mengelola proyek, menyetujui atau meminta revisi rencana divisi, menetapkan Tujuan Bersama & KPI Bersama, mengirim Intervensi/Red Flag, menjalankan Email/WA & Autopilot, serta membuat akun **Kepala Divisi** dan **Member**.
- **Kepala Divisi (`dept_lead`):** Wajib terikat pada 1 divisi tertentu. Dapat menyusun/mengedit rencana dan KPI **khusus divisinya sendiri**, melihat divisi lain secara *read-only* (termasuk memilih *Predecessor* lintas divisi), dan mengajukan rencana ke Project Leader untuk ditinjau.
- **Member:** Memperbarui progres (`%`), mencatat kendala, ikut berdiskusi, dan mengisi *Recovery Plan* pada tugas yang relevan.

> **Tips:** Saat membuat akun baru, gunakan tombol **Acak** untuk password sementara, centang opsi **Kirim otomatis info login via Email (Resend)** (jika aktif), atau gunakan tombol **Salin Info Login** / **Kirim via WhatsApp**.

---

## 3. Memulai Proyek Baru (Wizard 3 Langkah)

Tombol **+ Tambah Rencana** otomatis **nonaktif** bila belum ada proyek utama — karena setiap rencana kerja wajib terikat pada satu proyek induk.

1. Klik tombol biru **Mulai Project Baru** di sidebar kiri atas.
2. **Langkah 1 — Identitas & Jadwal:** Isi judul proyek, kode proyek, jenis proyek, **PIC Utama**, **Project Sponsor** *(opsional: atasan/direksi/klien pemberi mandat)*, rentang tanggal, preset durasi (3 bln – 3 thn), mode hari kerja, daftar divisi, dan pilihan template awal.
3. **Langkah 2 — Input Activity Plan & Target Proyek:**
   - Tambahkan aktivitas beserta **Fase**, **Departemen Utama (Lead)**, **Divisi Terlibat / All Team**, **Predecessor (MS Project)**, **PIC**, **Mulai**, **Durasi (Hari Kerja)**, **Target Selesai**, dan **Prioritas**.
   - Tanggal target selesai otomatis melewati akhir pekan dan **hari libur nasional Indonesia (2026–2028)**.
   - Klik ikon **Pensil (`Edit`)** di setiap baris draf untuk mengubah aktivitas langsung di form atas (klik **Simpan** atau **Batal**).
4. **Langkah 3 — Konfirmasi:** Tinjau ringkasan lalu klik **Mulai Project & Pantau**.

---

## 4. Penjadwalan Predecessor (MS Project)

Tersedia di **Wizard Langkah 2** maupun di modal **Tambah / Edit Rencana**.

| Tipe Predecessor | Arti & Perilaku Jadwal Otomatis | Contoh |
| :--- | :--- | :--- |
| **Manual (Tanpa Predecessor)** | Tanggal mulai & selesai bebas diatur manual. | Survey pasar dimulai tanggal bebas. |
| **Finish-to-Start (FS)** | Mulai hari kerja berikutnya setelah predecessor **selesai** (`+ lag`). | *Analisa Survey* baru mulai setelah *Survey* selesai. |
| **Start-to-Start (SS)** | Mulai bersamaan dengan **mulainya** predecessor (`+ lag`). | *Desain Materi* mulai bersama *Riset Pasar* (mis. lag `+2` hari). |
| **Finish-to-Finish (FF)** | Selesai bersamaan dengan **selesainya** predecessor (`+ lag`). | *QA Akhir* selesai bersamaan dengan *Pengembangan Fitur*. |
| **Start-to-Finish (SF)** | Selesai saat predecessor **mulai berjalan** (`+ lag`). | *Sistem Lama* dimatikan tepat saat *Sistem Baru* mulai aktif. |

- **Lag / Lead (Hari Kerja):** Angka **positif** = jeda waktu (mis. `+2` hari kerja), angka **negatif** = overlap/percepatan (mis. `-1` hari kerja).
- **Pergeseran Berjenjang (*Cascade*):** Saat tanggal predecessor berubah, seluruh tugas turunan (`A → B → C`) otomatis dihitung ulang melewati akhir pekan & libur nasional.
- **Proteksi Siklus & Hapus:** Sistem mencegah *circular dependency* (mis. `A → B → A`). Jika predecessor dihapus, tugas turunan otomatis kembali ke mode **Manual**.

---

## 5. Kolaborasi Lintas Divisi & All Team

Mengikuti prinsip akuntabilitas **1 Lead jelas + Kolaborator fleksibel**:

- **Departemen Utama (Lead):** Pilih 1 divisi penanggung jawab utama — atau pilih **`All Team (Seluruh Divisi)`** untuk aktivitas bersama (mis. *Kick-off, Review Bersama, Go/No-Go Meeting*).
- **Divisi Terlibat / Kolaborator (Opsional):** Klik chip divisi lain yang ikut terlibat (atau tombol cepat **`Semua Divisi`**).
- **Visibilitas & Akurasi Grafik:**
  - Saat memfilter satu divisi, tugas kolaborasi & `All Team` tetap tampil agar divisi terkait ikut memantau.
  - Grafik **Capaian per Departemen** tetap menghitung berdasarkan **Lead saja** sehingga tidak terjadi *double-counting*.

---

## 6. Tujuan Bersama, KPI & Bobot Tugas

1. Di **Ringkasan Eksekutif**, gunakan panel **Tujuan Bersama & KPI Divisi**:
   - **Project Leader** menetapkan **Tujuan Bersama** (juga bisa diubah di **Konfigurasi Proyek**) dan menambah **KPI Bersama** maupun **KPI per Divisi**.
   - **Kepala Divisi** dapat menambah dan memperbarui capaian aktual KPI milik divisinya sendiri.
   - Setiap KPI menampilkan **progress bar**, **capaian / target + satuan**, dan **jumlah rencana kerja yang terhubung**.
2. Di modal **Tambah / Edit Rencana**, atur:
   - **Bobot Tugas (`1–10`):** Default `1`. Tugas strategis dengan bobot lebih besar memberikan kontribusi lebih tinggi pada persentase kesiapan proyek, fase, dan divisi.
   - **Terkait KPI Proyek (Opsional):** Mengaitkan tugas langsung ke KPI Bersama atau KPI Divisi.

---

## 7. Alur Review & Persetujuan Rencana

Digunakan saat tiap Kepala Divisi menyusun rencana masing-masing sebelum disahkan oleh Project Leader:

1. **`Draft` / `Menunggu Review`:** Setiap rencana baru atau revisi yang disimpan oleh **Kepala Divisi** otomatis berstatus **Menunggu Review**.
2. **Tinjauan Leader:** Di halaman **Rencana Kerja**, klik badge **Menunggu Review (N)** untuk memfilter usulan. Leader dapat klik:
   - **Setujui** → rencana resmi disahkan.
   - **Minta Revisi** → isi alasan/arahan revisi, otomatis mengirim notifikasi in-app ke PIC.
3. **Perbaikan Kepala Divisi:** Kepala Divisi melihat catatan revisi di baris tugas, mengedit rencana, lalu klik **Ajukan Review**.

---

## 8. Intervensi Terstruktur Leader, Recovery Plan & Jejak Audit

Klik ikon bendera (**Intervensi**) atau tab **Intervensi & Pemulihan** di modal **Perbarui**:

1. **Kirim Intervensi Leader** *(khusus Super Admin & Admin)*:
   - Pilih tingkat **Perhatian** (kuning) atau **Red Flag Kritis** (merah).
   - Tulis arahan konkret untuk PIC & Kepala Divisi.
   - Centang **Kirim peringatan otomatis** agar peringatan terkirim ke In-App, Browser Notification, serta **Email (Resend)** / **WhatsApp (Fonnte)** bila sudah dikonfigurasi dan kontak PIC terisi di **Member Proyek**.
2. **Rencana Pemulihan (*Recovery Plan*):**
   - PIC, Kepala Divisi, maupun Leader dapat mengisi langkah pemulihan konkret dan **Target Tanggal Pemulihan**.
   - Baris tugas di **Rencana Kerja** otomatis menampilkan badge `Recovery Plan Ada`.
3. **Tandai Selesai:** Setelah isu tertangani, Leader dapat klik **Tandai Intervensi Selesai**.
4. **Jejak Audit (`auditTrail`):** Buka tab **Riwayat** untuk melihat catatan kronologis perubahan jadwal, realokasi PIC, status persetujuan, intervensi, dan recovery plan.

---

## 9. Deteksi Hambatan Lintas Divisi (Bottleneck)

Sistem otomatis menelusuri rantai *Predecessor* untuk menemukan tugas **terlambat atau berisiko** yang sedang **menahan tugas di divisi lain** (baik langsung maupun berjenjang):

- Di **Ringkasan Eksekutif**, kartu merah **Hambatan Lintas Divisi** muncul otomatis lengkap dengan daftar divisi terdampak, jumlah rencana kerja yang tertahan, jumlah hari keterlambatan, tombol **Detail**, dan tombol **Intervensi** 1 klik.
- Di **Timeline Gantt**, tugas penghambat diberi badge **`Menahan N divisi`**.

---

## 10. Agen AI Manajer, Email (Resend), WhatsApp (Fonnte) & Autopilot

Seluruh kredensial sistem kini dipusatkan di menu **Pengaturan** *(khusus Super Admin)* dan disimpan terenkripsi **AES-256-GCM write-only** di **Neon DB** sehingga berlaku global di lokal maupun Vercel.

### A. Provider & API Key AI + Asisten AI "Jon"
1. Buka **Pengaturan → AI Provider & Model → Atur / Uji Koneksi Provider & API Key AI**.
2. Pilih provider (Google Gemini, OpenAI, OpenRouter, Anthropic Claude, DeepSeek, Groq, atau Custom/Ollama), masukkan API Key, pilih model via **Fetch Model**, klik **Uji Koneksi AI**, lalu **Simpan & Kunci**.
3. Setelah aktif, klik tombol floating **Tanya Jon** di pojok kanan bawah (tersedia di semua halaman). **Jon** adalah pakar manajemen proyek (10+ tahun pengalaman: PMBOK, Microsoft Project, Primavera, Jira, Asana) yang membaca LIVE seluruh data proyek, aktivitas, KPI, Predecessor, bottleneck lintas divisi, status review, intervensi, dan log notifikasi di Neon DB — dengan pilihan cakupan **Proyek Aktif** atau **Semua Proyek (DB)**.

### B. Email Otomatis (Resend)
1. Daftar di `resend.com` → **API Keys → Create API Key** (format `re_...`).
2. Buka **Pengaturan → Email & WhatsApp (Auto)**, tempel `RESEND_API_KEY`, atur nama & alamat pengirim (`onboarding@resend.dev` untuk mode uji coba ke email pemilik akun Resend, atau domain terverifikasi untuk kirim ke semua PIC).
3. Klik **Simpan Pengaturan Email**, lalu coba **Uji Kirim Email**.

### C. WhatsApp Otomatis & Grup (Fonnte)
1. Siapkan 1 nomor WhatsApp khusus bot, daftar di `fonnte.com`, masuk ke dashboard (`md.fonnte.com`).
2. **Device → Add Device → Connect → Scan QR Code** dari HP nomor bot (**Perangkat Tertaut**).
3. Salin **Token** perangkat yang berstatus *Connected*, tempel di **Pengaturan → Email & WhatsApp (Auto) → `FONNTE_TOKEN`**, lalu klik **Simpan Pengaturan WhatsApp**.
4. Untuk grup proyek: masukkan nomor bot ke grup WA, klik **Ambil Daftar Grup WA**, pilih ID grup (`...@g.us`), atau pasang per proyek di **Konfigurasi Proyek → ID Grup WhatsApp Proyek**.

### D. Autopilot & Riwayat Pengiriman
- Klik **Simulasi (Dry Run)** untuk melihat daftar pengingat tanpa mengirim pesan sungguhan.
- Klik **Jalankan Autopilot & Kirim** untuk pengiriman langsung dari server.
- Untuk jadwal otomatis 24/7 di Vercel, aktifkan Vercel Cron yang memanggil `GET /api/autopilot/cron` dengan header `Authorization: Bearer <CRON_SECRET>`.
- Proteksi **anti-spam 1x/hari** per isu/PIC dan riwayat pengiriman tercatat permanen di Neon DB.

---

## 11. Laporan PDF, Excel, Cadangan & Reset Data

- **Laporan PDF:** Klik **Laporan PDF** di bagian bawah sidebar untuk mengunduh laporan eksekutif lengkap berisi grafik, analisa, dan rekomendasi.
- **Ekspor / Impor Excel (`.xlsx`):** Gunakan **Ekspor Excel** di sidebar atau **Pengaturan → Cadangan & Reset Data**.
- **Undo Hapus Tugas:** Setelah menghapus tugas, klik tombol **Urungkan** pada toast notifikasi di pojok kanan bawah.
- **Reset Data:** Khusus **Super Admin** di **Pengaturan → Cadangan & Reset Data** untuk mengosongkan seluruh proyek secara permanen dari Neon DB.

---

## 12. Troubleshooting Umum

- **Tombol `+ Tambah Rencana` tidak bisa diklik:** Pastikan Anda sudah membuat minimal 1 proyek utama lewat **Mulai Project Baru**.
- **Tes Email Resend tidak masuk ke email PIC lain:** Jika masih memakai `onboarding@resend.dev`, Resend membatasi pengiriman hanya ke email pemilik akun Resend. Verifikasi domain sendiri di Resend untuk pengiriman produksi.
- **Peran `Kepala Divisi` gagal dibuat:** Pastikan field **Departemen / Divisi** sudah dipilih (tidak boleh kosong / *Lintas Divisi*).
- **Perubahan terbaru belum muncul di Vercel:** Tunggu 1–2 menit setelah deploy selesai, lalu lakukan hard refresh (`Ctrl+Shift+R`).
- **Koneksi AI / Vault tidak konsisten antar cold start di Vercel:** Pastikan `AI_VAULT_SECRET` dan `DATABASE_URL` sudah diisi di **Vercel Environment Variables**.
