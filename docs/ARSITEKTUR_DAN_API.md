# Arsitektur Teknis, Skema Database & Referensi API — LaunchTrack

Dokumen ini menjelaskan struktur kode, skema database **Neon Postgres**, mekanisme keamanan, katalog endpoint `/api/*`, serta konvensi penting deployment di **Vercel**.

---

## 1. Struktur Direktori Utama

```text
protrack/
├── api/
│   └── index.ts                  # Adapter Vercel Serverless Function
├── docs/
│   ├── PANDUAN_PENGGUNA.md       # Panduan pengguna end-to-end
│   └── ARSITEKTUR_DAN_API.md     # Dokumen ini
├── scripts/
│   └── migrate.ts                # Migrasi skema Neon Postgres
├── server/
│   ├── createApp.ts              # Factory Express 4 (shared lokal & Vercel)
│   ├── authService.ts            # 4-role RBAC, scrypt hash, HMAC cookie session
│   ├── neonRoutes.ts             # CRUD & Realtime query Neon Postgres
│   ├── aiProvider.ts             # 7-provider AI + AES-256-GCM Neon Vault
│   ├── jonAssistant.ts           # Engine grounding live Neon DB & persona Jon (10+ thn)
│   ├── messagingVault.ts         # Resend & Fonnte AES-256-GCM Neon Vault
│   ├── emailService.ts           # Resend Email sender & HTML templates
│   ├── whatsappService.ts        # Fonnte WhatsApp sender & group fetcher
│   └── autopilotScheduler.ts     # Penjadwal harian & anti-spam dispatch log
├── src/
│   ├── App.tsx                   # Shell utama, auth gate, state proyek & handler
│   ├── types/actionPlan.ts       # Tipe proyek, task, KPI, RBAC, predecessor
│   ├── utils/
│   │   ├── idHolidays.ts         # Libur nasional Indonesia 2026–2028 & hari kerja
│   │   ├── taskDependencies.ts   # Mesin FS/SS/FF/SF/Manual & bottleneck BFS
│   │   ├── trackerAnalytics.ts   # Normalisasi, metrik berbobot, KPI & CSV aman
│   │   ├── agentIntelligence.ts  # Prediksi Go-Live, eskalasi & realokasi AI
│   │   ├── excelTasks.ts         # Ekspor/Impor Excel (.xlsx)
│   │   ├── generateProjectPdf.ts # Generator laporan PDF eksekutif
│   │   └── *.test.ts             # Unit test Node test runner (27 test / 6 suite)
│   └── components/               # UI modular (lazy-loaded per view/modal)
├── server.ts                     # Entry server lokal (Vite middleware + Express)
├── neon.ts                       # Konfigurasi Neon services & Realtime origins
└── vercel.json                   # Routing SPA & Serverless API Vercel
```

---

## 2. Skema Database Neon Postgres (`neondb`)

Seluruh tabel dibuat oleh `scripts/migrate.ts` (serta `CREATE TABLE IF NOT EXISTS` pengaman di runtime):

| Tabel | Fungsi Utama |
| :--- | :--- |
| `projects` | Menyimpan metadata proyek per `user_id` (`config` JSONB termasuk `sharedGoal`, `kpis`, `whatsappGroupId`, `departments`, `team_members`, `notifications`, `simulated_date`). |
| `tasks` | Menyimpan item rencana kerja per proyek (`data` JSONB termasuk `dependencyType`, `predecessorId`, `dependencyLagDays`, `involvedDepartments`, `weight`, `kpiId`, `approvalStatus`, `intervention`, `auditTrail`, `comments`, `logs`). |
| `app_users` | Akun login 4 peran (`super_admin`, `admin`, `dept_lead`, `member`), `department`, `password_hash` (`scrypt`), `must_change_password`, `is_active`, `token_version`. |
| `app_vault_settings` | Payload terenkripsi AES-256-GCM *write-only* untuk `ai_provider_vault` dan `messaging_credentials_vault`. |
| `email_dispatch_logs` | Log pengiriman Resend & proteksi anti-spam 1x/hari. |
| `whatsapp_dispatch_logs` | Log pengiriman Fonnte & proteksi anti-spam 1x/hari. |
| `agent_task_snapshots` | Snapshot historis tugas untuk analisis perubahan/stagnasi Agen AI. |

---

## 3. Arsitektur Keamanan & Autentikasi

- **Password Hashing:** `crypto.scryptSync` dengan salt acak 16-byte per akun, diverifikasi dengan `crypto.timingSafeEqual`.
- **Sesi Login (`lt_session`):** Cookie `HttpOnly; SameSite=Lax` (+ `Secure` di produksi/HTTPS) ditandatangani HMAC-SHA256 menggunakan `AI_VAULT_SECRET` (fallback `NEON_REALTIME_SECRET`). Mendukung invalidasi paksa via `token_version` (saat ganti/reset password atau nonaktifkan akun).
- **Anti-Lockout Bootstrap:** Saat `app_users` berisi `0` baris, `POST /api/auth/bootstrap` membuat **Super Admin** pertama; setelah ada `>= 1` baris, endpoint terkunci (`403`).
- **Write-Only Encrypted Vault:** API key AI, `RESEND_API_KEY`, dan `FONNTE_TOKEN` dienkripsi AES-256-GCM sebelum disimpan ke `app_vault_settings` (cache in-memory 30 detik di server). Nilai plaintext **tidak pernah** dikirim kembali ke browser.
- **Guard RBAC Server:** `requireAuth` dan `requireRoles([...])` di `server/createApp.ts` memastikan pembatasan akses berlaku di level API (bukan hanya UI).

---

## 4. Referensi Endpoint API (`/api/*`)

### Publik & Cron
| Method & Path | Akses | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/health` | Publik | Status kesehatan server & AI configured flag. |
| `GET /api/auth/session` | Publik | Status sesi aktif & flag `needsBootstrap`. |
| `POST /api/auth/bootstrap` | Publik (hanya saat 0 akun) | Membuat akun Super Admin pertama. |
| `POST /api/auth/login` | Publik | Login email & password → set cookie `lt_session`. |
| `POST /api/auth/logout` | Publik | Menghapus cookie sesi. |
| `GET /api/autopilot/cron` | Bearer `CRON_SECRET` | Trigger eksekusi Autopilot terjadwal (Vercel Cron). |

### Autentikasi & Manajemen Pengguna
| Method & Path | Akses | Deskripsi |
| :--- | :--- | :--- |
| `POST /api/auth/change-password` | Semua Auth | Ganti password sendiri + rotasi `token_version`. |
| `GET /api/auth/users` | `super_admin`, `admin` | Daftar semua akun `app_users`. |
| `POST /api/auth/users` | `super_admin`, `admin` | Buat akun (`admin` hanya boleh `dept_lead` & `member`). Opsional kirim email undangan Resend. |
| `PATCH /api/auth/users/:id` | `super_admin`, `admin` | Ubah peran, departemen, status aktif, atau reset password. |
| `DELETE /api/auth/users/:id` | `super_admin` | Hapus akun permanen. |

### Data Proyek Neon & Realtime
| Method & Path | Akses | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/neon/health` | Semua Auth | Kesehatan Postgres, Auth, Realtime, Functions. |
| `GET /api/neon/projects` | Semua Auth | Ambil seluruh proyek & tugas milik workspace. |
| `POST /api/neon/projects/sync` | Semua Auth | Sinkronisasi batch proyek & tugas ke Neon Postgres (`prj-placeholder` diabaikan). |
| `DELETE /api/neon/projects/:id` | `super_admin`, `admin` | Hapus 1 proyek beserta tugasnya. |
| `DELETE /api/neon/projects` | `super_admin` | Hapus seluruh proyek (reset data). |
| `POST /api/neon/realtime/live` | Semua Auth | Query tersegel untuk Neon Realtime live updates. |

### Konfigurasi AI Vault & Fitur AI
| Method & Path | Akses | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/ai-config/status` | Semua Auth | Status metadata non-sensitif AI aktif. |
| `POST /api/ai-config/models` | `super_admin` | Ambil daftar model dari provider AI. |
| `POST /api/ai-config/test` | `super_admin` | Uji koneksi API key sebelum disimpan. |
| `POST /api/ai-config/save` | `super_admin` | Enkripsi & simpan kredensial AI ke Neon Vault. |
| `DELETE /api/ai-config` | `super_admin` | Hapus kredensial AI dari Neon Vault. |
| `POST /api/ai/agent-manage` | Semua Auth | Analisis komprehensif Agen AI Manajer Proyek. |
| `POST /api/ai/analyze` | Semua Auth | Audit risiko, draf pengingat, dan rekomendasi. |
| `POST /api/ai/chat` | Semua Auth | Konsultasi interaktif berbasis data proyek. |
| `POST /api/ai/jon-chat` | Semua Auth | Asisten AI pakar proyek **Jon** (PMBOK / MS Project) yang membaca LIVE Neon DB (`projects`, `tasks`, `app_users` tanpa password, dan log notifikasi). |
| `POST /api/ai/push-webhook` | `super_admin`, `admin` | Kirim peringatan ke Slack / Discord / Teams webhook. |

### Email (Resend), WhatsApp (Fonnte) & Autopilot
| Method & Path | Akses | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/messaging-config/status` | `super_admin` | Status kredensial terenkripsi Resend & Fonnte. |
| `POST /api/messaging-config/email/save` | `super_admin` | Simpan `RESEND_API_KEY` & pengaturan Autopilot ke Vault. |
| `DELETE /api/messaging-config/email` | `super_admin` | Hapus konfigurasi email dari Vault. |
| `POST /api/messaging-config/whatsapp/save` | `super_admin` | Simpan `FONNTE_TOKEN` & default grup WA ke Vault. |
| `DELETE /api/messaging-config/whatsapp` | `super_admin` | Hapus konfigurasi WhatsApp dari Vault. |
| `GET /api/email/status` | Semua Auth | Status konfigurasi email & log terbaru. |
| `POST /api/email/test` | `super_admin` | Uji kirim email Resend. |
| `POST /api/email/send` / `send-batch` | `super_admin`, `admin` | Kirim email satuan atau massal ke PIC. |
| `POST /api/email/autopilot-run` | `super_admin`, `admin` | Jalankan simulasi (`dryRun`) atau kirim Autopilot. |
| `GET /api/whatsapp/status` | Semua Auth | Status konfigurasi Fonnte & log terbaru. |
| `POST /api/whatsapp/groups` | `super_admin` | Ambil daftar ID Grup WA dari Fonnte. |
| `POST /api/whatsapp/test` | `super_admin` | Uji kirim WhatsApp via Fonnte. |
| `POST /api/whatsapp/send` / `send-batch` | `super_admin`, `admin` | Kirim pesan WhatsApp satuan atau massal. |

---

## 5. Konvensi Teknis Penting

1. **Ekstensi `.js` Wajib di Backend ESM:** Karena `package.json` memakai `"type": "module"`, seluruh relative import di dalam `api/*.ts` dan `server/*.ts` **wajib** memakai ekstensi `.js` (mis. `import { ... } from "./authService.js"`) agar berjalan mulus di runtime Native Node ESM Vercel Lambda.
2. **Neon Auth & Realtime CORS:** Setiap domain produksi (mis. `https://protrack-dusky.vercel.app`) harus terdaftar pada **Neon Auth Trusted Domains** dan `allowedOrigins` di `neon.ts`.
3. **Read-Only Filesystem di Vercel:** Jangan mengandalkan penyimpanan file lokal untuk state produksi — seluruh data proyek, log pengiriman, dan encrypted vault disimpan di Neon Postgres.
4. **Perintah Verifikasi Sebelum Push:**
   ```bash
   npx tsc --noEmit --noUnusedLocals --noUnusedParameters
   npm run build
   npm test
   ```
