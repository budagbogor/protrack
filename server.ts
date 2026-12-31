import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

interface ActionTaskPayload {
  id: string;
  title: string;
  department: string;
  phase?: string;
  pic: string;
  startDate: string;
  deadline: string;
  progress: number;
  status: string;
  priority: string;
  lastUpdateNote: string;
  blockerNote?: string;
}

interface DiagnosticBucketsPayload {
  missedStart: ActionTaskPayload[];
  behindSchedule: ActionTaskPayload[];
  dueSoonOrOverdue: ActionTaskPayload[];
  shouldBeDone: ActionTaskPayload[];
}

interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

interface ProjectConfigPayload {
  projectTitle?: string;
  projectCode?: string;
  projectLead?: string;
  sponsorName?: string;
  startDate?: string;
  endDate?: string;
  goLiveDate?: string;
  dueSoonDays?: number;
}

function formatTasksForPrompt(tasks: ActionTaskPayload[]): string {
  return tasks
    .map(
      (t) =>
        `- [${t.id}] "${t.title}" | Dept: ${t.department} | Fase PMBOK: ${t.phase || "Eksekusi"} | PIC: ${t.pic} | Jadwal: ${t.startDate} s.d. ${t.deadline} | Progress: ${t.progress}% | Status: ${t.status} | Prioritas: ${t.priority} | Catatan: ${t.lastUpdateNote || "-"}${t.blockerNote ? ` | Kendala/Blocker: ${t.blockerNote}` : ""}`
    )
    .join("\n");
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === "MISSING_API_KEY" || raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 400,
      message:
        "Kunci API Gemini belum terkonfigurasi atau tidak valid. Silakan periksa GEMINI_API_KEY di panel Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Kuota permintaan Gemini API sedang penuh (429). Silakan tunggu sejenak lalu coba lagi.",
    };
  }
  return {
    status: 500,
    message: `Gagal berkomunikasi dengan layanan Gemini AI: ${raw}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "LaunchTrack PMBOK" });
  });

  // Quick Action 1, 2, 3: Audit, Reminder Drafts (JSON structured), Next Actions
  app.post("/api/ai/analyze", async (req, res) => {
    try {
      const {
        mode,
        simulatedDate,
        activeDepartment,
        tasks,
        diagnostics,
        projectConfig,
      }: {
        mode: "audit" | "reminders" | "next_actions";
        simulatedDate: string;
        activeDepartment: string;
        tasks: ActionTaskPayload[];
        diagnostics: DiagnosticBucketsPayload;
        projectConfig?: ProjectConfigPayload;
      } = req.body;

      if (!Array.isArray(tasks) || !simulatedDate) {
        res.status(400).json({ error: "Data action plan dan tanggal simulasi wajib dikirim." });
        return;
      }

      const ai = getGeminiClient();
      const taskSummary = formatTasksForPrompt(tasks);
      const scopeLabel =
        activeDepartment === "ALL"
          ? "Seluruh Departemen (Perspektif Management)"
          : `Fokus Departemen: ${activeDepartment}`;

      const projTitle = projectConfig?.projectTitle || "LaunchTrack PMBOK";
      const projLead = projectConfig?.projectLead || "Direktur Operasional & PMO";
      const projStart = projectConfig?.startDate || "2027-01-01";
      const projEnd = projectConfig?.endDate || "2027-03-31";
      const projGoLive = projectConfig?.goLiveDate || "2027-04-01";
      const dueDays = projectConfig?.dueSoonDays || 3;

      const systemInstruction = `Anda adalah analis kesiapan program eksekutif berbasis siklus PMBOK (Inisiasi, Perencanaan, Eksekusi, Pemantauan & Pengendalian, Penutupan) untuk proyek "${projTitle}" (PIC Utama: ${projLead}, periode proyek ${projStart} s.d. ${projEnd}, target Go-Live ${projGoLive}).
Gunakan Bahasa Indonesia korporat yang formal, ringkas, objektif, dan berbasis data aktual yang diberikan. Hindari basa-basi, emoji, atau pernyataan di luar fakta data.`;

      if (mode === "reminders") {
        const prompt = `Tanggal Acuan: ${simulatedDate}
Cakupan: ${scopeLabel}

Hasil deteksi deviasi sistem per ${simulatedDate}:
1. Belum dimulai melewati tanggal mulai (0%):
${formatTasksForPrompt(diagnostics?.missedStart || []) || "- Tidak ada"}

2. Sedang berjalan namun realisasi tertinggal dari jadwal:
${formatTasksForPrompt(diagnostics?.behindSchedule || []) || "- Tidak ada"}

3. Mendekati tenggat (H-${dueDays}) atau melewati tenggat (Overdue):
${formatTasksForPrompt(diagnostics?.dueSoonOrOverdue || []) || "- Tidak ada"}

4. Belum selesai 100% melewati tanggal rencana selesai:
${formatTasksForPrompt(diagnostics?.shouldBeDone || []) || "- Tidak ada"}

Daftar Rencana Kerja:
${taskSummary}

Tugas:
Susun draf pesan pengingat resmi yang sopan, tegas, dan siap dikirim via WhatsApp/Email untuk setiap departemen/PIC yang memiliki deviasi atau mendekati tenggat pada tanggal ${simulatedDate}.
Jangan gunakan emoji. Sebutkan nama PIC, kode dan judul rencana kerja, fase PMBOK terkait, persentase realisasi saat ini, tenggat, serta permintaan pembaruan status pada sistem ${projTitle} hari ini.
Apabila tidak terdapat deviasi, susun satu pesan ringkasan status terkendali untuk Manajemen.`;

        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: prompt,
          system_instruction: systemInstruction,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                summary: {
                  type: "string",
                  description: "Ringkasan situasi reminder hari ini dalam 1-2 kalimat.",
                },
                reminders: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      department: { type: "string" },
                      pic: { type: "string" },
                      urgency: {
                        type: "string",
                        description: "Kritis | Tinggi | Sedang",
                      },
                      taskTitles: {
                        type: "array",
                        items: { type: "string" },
                      },
                      whatsappMessage: {
                        type: "string",
                        description:
                          "Pesan pengingat siap salin untuk WhatsApp dengan salam, poin tugas spesifik, dan penutup sopan & tegas.",
                      },
                    },
                    required: [
                      "department",
                      "pic",
                      "urgency",
                      "taskTitles",
                      "whatsappMessage",
                    ],
                  },
                },
              },
              required: ["summary", "reminders"],
            },
          },
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
        res.json({ mode, data: parsed });
        return;
      }

      if (mode === "audit") {
        const prompt = `Tanggal Acuan: ${simulatedDate} (Target Go-Live: ${projGoLive})
Cakupan: ${scopeLabel}

Data Rencana Kerja:
${taskSummary}

Susun "Audit Progres & Risiko" secara terstruktur dalam format Markdown:
1. **Status Kesiapan Menuju ${projGoLive}**: Evaluasi kesiapan keseluruhan saat ini dan nyatakan status proyek (**AMAN**, **PERLU PERHATIAN**, atau **BERISIKO TINGGI**).
2. **Evaluasi per Fase PMBOK & Departemen Tertinggal**: Sebutkan fase PMBOK dan departemen yang tertinggal beserta persentase progres dan penyebab utamanya.
3. **Analisis Bottleneck & Kendala**: Identifikasi ketergantungan lintas departemen dan kendala aktif.
4. **Proyeksi 14 Hari Ke Depan**: Konsekuensi realistis apabila tren saat ini berlanjut.`;

        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: prompt,
          system_instruction: systemInstruction,
          store: false,
        });

        res.json({ mode, text: interaction.output_text || "" });
        return;
      }

      // mode === "next_actions"
      const prompt = `Tanggal Acuan: ${simulatedDate} (Target Go-Live: ${projGoLive})
Cakupan: ${scopeLabel}

Data Rencana Kerja:
${taskSummary}

Tugas:
Berikan **3–5 Rekomendasi Tindak Lanjut Prioritas** yang harus dieksekusi oleh ${projLead} dan masing-masing PIC minggu ini untuk mengamankan target ${projGoLive}.
Sertakan untuk setiap poin:
- **Judul Aksi Prioritas**
- **Departemen & PIC**
- **Tenggat Eksekusi**
- **Dampak terhadap Kesiapan**`;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction: systemInstruction,
        store: false,
      });

      res.json({ mode, text: interaction.output_text || "" });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Quick Action 4: Free-form Chat grounded in real-time tasks & simulatedDate
  app.post("/api/ai/chat", async (req, res) => {
    try {
      const {
        question,
        simulatedDate,
        activeDepartment,
        tasks,
        projectConfig,
        history,
      }: {
        question: string;
        simulatedDate: string;
        activeDepartment: string;
        tasks: ActionTaskPayload[];
        projectConfig?: ProjectConfigPayload;
        history?: ChatHistoryTurn[];
      } = req.body;

      if (!question || !Array.isArray(tasks)) {
        res.status(400).json({ error: "Pertanyaan dan data tugas wajib tersedia." });
        return;
      }

      const ai = getGeminiClient();
      const taskSummary = formatTasksForPrompt(tasks);
      const historyText =
        Array.isArray(history) && history.length > 0
          ? history
              .slice(-6)
              .map((h) => `${h.role === "user" ? "Pengguna" : "Sistem"}: ${h.content}`)
              .join("\n\n")
          : "";

      const projTitle = projectConfig?.projectTitle || "LaunchTrack PMBOK";
      const projLead = projectConfig?.projectLead || "Direktur Operasional & PMO";
      const projStart = projectConfig?.startDate || "2027-01-01";
      const projEnd = projectConfig?.endDate || "2027-03-31";
      const projGoLive = projectConfig?.goLiveDate || "2027-04-01";

      const systemInstruction = `Anda adalah analis kesiapan program eksekutif berbasis siklus PMBOK untuk proyek "${projTitle}" (PIC Utama: ${projLead}, periode proyek ${projStart} s.d. ${projEnd}, target Go-Live ${projGoLive}).
Tanggal Acuan: ${simulatedDate}.
Cakupan tampilan: ${activeDepartment === "ALL" ? "Semua Departemen" : activeDepartment}.
Jawab pertanyaan berdasarkan data rencana kerja di bawah ini dalam Bahasa Indonesia korporat yang formal, ringkas, dan objektif tanpa emoji.

DATA RENCANA KERJA:
${taskSummary}`;

      const inputPrompt = historyText
        ? `Riwayat percakapan sebelumnya:\n${historyText}\n\nPertanyaan terbaru pengguna:\n${question}`
        : question;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: inputPrompt,
        system_instruction: systemInstruction,
        store: false,
      });

      res.json({ reply: interaction.output_text || "" });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`LaunchTrack PMBOK server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
