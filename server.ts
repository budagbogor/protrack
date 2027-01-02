import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { getAiConfigStatus, hydrateAiVaultFromDb } from "./server/aiProvider.js";
import { hydrateMessagingVaultFromDb } from "./server/messagingVault.js";
import { runAutopilotCycle } from "./server/autopilotAgent.js";
import { createApiApp } from "./server/createApp.js";
import { getEmailConfigStatus } from "./server/emailService.js";
import { getWhatsappConfigStatus } from "./server/whatsappService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

async function startServer() {
  const app = createApiApp();

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(
      express.static(distPath, {
        maxAge: "1y",
        immutable: true,
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-cache");
          } else if (filePath.endsWith("jon-avatar.png")) {
            res.setHeader("Cache-Control", "public, max-age=86400");
          }
        },
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  await Promise.all([hydrateAiVaultFromDb(true), hydrateMessagingVaultFromDb(true)]);

  const server = app.listen(PORT, "0.0.0.0", () => {
    const ai = getAiConfigStatus();
    const emailCfg = getEmailConfigStatus();
    const waCfg = getWhatsappConfigStatus();
    console.log(
      `LaunchTrack server running on http://localhost:${PORT} (AI: ${ai.configured ? `${ai.providerLabel} / ${ai.model}` : "belum dikonfigurasi"} | Resend: ${emailCfg.configured ? `siap (${emailCfg.fromAddress})` : "belum dikonfigurasi"} | Fonnte: ${waCfg.configured ? "siap" : "belum dikonfigurasi"} | Autopilot: ${emailCfg.autopilotEnabled ? `aktif @${emailCfg.autopilotSendHour}:00` : "nonaktif"})`
    );

    if (emailCfg.autopilotEnabled) {
      const intervalMs = emailCfg.autopilotIntervalMinutes * 60_000;
      let autopilotRunning = false;
      const timer = setInterval(async () => {
        if (autopilotRunning) return;
        const now = new Date();
        const day = now.getDay(); // 0=Sun, 6=Sat
        if (day === 0 || day === 6) return;
        if (now.getHours() < emailCfg.autopilotSendHour) return;
        autopilotRunning = true;
        try {
          const result = await runAutopilotCycle({
            triggerMode: "autopilot",
            dryRun: false,
            forceBypassAntiSpam: false,
          });
          console.log(
            `[Autopilot] Dipindai: ${result.projectsScanned} proyek | Email: ${result.emailsSent} terkirim, ${result.emailsSkipped} skip, ${result.emailsFailed} gagal | WA: ${result.waSent} terkirim, ${result.waSkipped} skip, ${result.waFailed} gagal`
          );
        } catch (err) {
          console.error("[Autopilot] Gagal:", err instanceof Error ? err.message : err);
        } finally {
          autopilotRunning = false;
        }
      }, intervalMs);
      timer.unref();
    }
  });

  const shutdown = (signal: string) => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
