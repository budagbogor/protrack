import crypto from "crypto";
import express, { Request, Response, NextFunction } from "express";
import { createNeonRouter } from "./neonRoutes.js";
import {
  buildJonDatabaseContext,
  buildJonFallbackReply,
  buildJonSystemInstruction,
} from "./jonAssistant.js";
import {
  buildProjectIntelligence,
  recordAgentReminderSent,
} from "./agentIntelligence.js";
import {
  formatEnhancedTaskLine,
  runAutopilotCycle,
  type EnhancedCommentPayload,
} from "./autopilotAgent.js";
import {
  buildProfessionalEmailHtml,
  computeEmailFingerprint,
  getEmailConfigStatus,
  getRecentEmailLogs,
  hasSentFingerprint,
  isValidEmail,
  recordEmailDispatchLog,
  sendResendEmail,
} from "./emailService.js";
import {
  computeWhatsappFingerprint,
  fetchFonnteGroups,
  formatWhatsappReminderMessage,
  getRecentWhatsappLogs,
  getWhatsappConfigStatus,
  hasSentWhatsappFingerprint,
  normalizeWhatsappTarget,
  recordWhatsappDispatchLog,
  sendFonnteMessage,
} from "./whatsappService.js";
import {
  clearAiVaultAsync,
  fetchProviderModels,
  generateAiCompletion,
  getAiConfigStatus,
  hydrateAiVaultFromDb,
  PROVIDER_PRESETS,
  saveAiVaultConfigAsync,
  sendPushWebhook,
  testProviderConnection,
  VALID_PROVIDERS,
  type AiProviderId,
} from "./aiProvider.js";
import {
  clearEmailVaultConfigAsync,
  clearWhatsappVaultConfigAsync,
  getPublicMessagingConfigStatus,
  hydrateMessagingVaultFromDb,
  saveEmailVaultConfigAsync,
  saveWhatsappVaultConfigAsync,
} from "./messagingVault.js";
import {
  authenticateUser,
  bootstrapSuperAdmin,
  buildSessionCookieHeader,
  changeOwnPassword,
  countAppUsers,
  createAppUser,
  deleteAppUser,
  listAppUsers,
  resolveRequestUser,
  updateAppUser,
  VALID_ROLES,
  type AppUserRole,
  type PublicAppUser,
} from "./authService.js";

interface AuthedRequest extends Request {
  appUser?: PublicAppUser;
}

function getErrStatus(err: unknown, fallback = 400): number {
  const s = (err as { status?: number })?.status;
  return typeof s === "number" ? s : fallback;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const user = await resolveRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Sesi login tidak valid atau sudah berakhir. Silakan login kembali." });
    return;
  }
  req.appUser = user;
  next();
}

function requireRoles(allowed: AppUserRole[]) {
  return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = req.appUser || (await resolveRequestUser(req));
    if (!user) {
      res.status(401).json({ error: "Silakan login terlebih dahulu." });
      return;
    }
    req.appUser = user;
    if (!allowed.includes(user.role)) {
      res.status(403).json({
        error: "Akses ditolak. Peran akun Anda tidak memiliki izin untuk tindakan ini.",
      });
      return;
    }
    next();
  };
}

const MAX_TASKS_IN_PROMPT = 200;
const MAX_QUESTION_LENGTH = 2000;
const MAX_HISTORY_TURNS = 6;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_MODES = new Set(["audit", "reminders", "next_actions"]);

// Lightweight in-memory sliding-window rate limiter for AI endpoints
const aiRateLimitStore = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

function aiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (aiRateLimitStore.get(ip) || []).filter((ts) => ts > windowStart);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({
      error: "Terlalu banyak permintaan ke layanan AI. Silakan tunggu sebentar lalu coba lagi.",
    });
    return;
  }

  recent.push(now);
  aiRateLimitStore.set(ip, recent);

  // Periodically prune stale IP keys
  if (aiRateLimitStore.size > 500) {
    for (const [key, timestamps] of aiRateLimitStore.entries()) {
      const alive = timestamps.filter((ts) => ts > windowStart);
      if (alive.length === 0) {
        aiRateLimitStore.delete(key);
      } else {
        aiRateLimitStore.set(key, alive);
      }
    }
  }

  next();
}

interface ActionTaskPayload {
  id: string;
  title: string;
  department: string;
  phase?: string;
  pic: string;
  startDate: string;
  deadline: string;
  baselineStartDate?: string;
  baselineDeadline?: string;
  progress: number;
  status: string;
  priority: string;
  lastUpdateNote: string;
  lastUpdatedAt?: string;
  blockerNote?: string;
  comments?: EnhancedCommentPayload[];
}

interface DiagnosticBucketsPayload {
  missedStart?: ActionTaskPayload[];
  behindSchedule?: ActionTaskPayload[];
  dueSoonOrOverdue?: ActionTaskPayload[];
  shouldBeDone?: ActionTaskPayload[];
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

function sanitizeText(value: unknown, maxLen = 500): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, maxLen);
}

function sanitizeTaskList(raw: unknown): ActionTaskPayload[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_TASKS_IN_PROMPT).map((item) => {
    const t = (item && typeof item === "object" ? item : {}) as Partial<ActionTaskPayload>;
    return {
      id: sanitizeText(t.id || "TSK", 40),
      title: sanitizeText(t.title || "Rencana Kerja", 200),
      department: sanitizeText(t.department || "Umum", 80),
      phase: sanitizeText(t.phase || "Eksekusi", 60),
      pic: sanitizeText(t.pic || "-", 100),
      startDate: ISO_DATE_RE.test(String(t.startDate || "")) ? String(t.startDate) : "-",
      deadline: ISO_DATE_RE.test(String(t.deadline || "")) ? String(t.deadline) : "-",
      baselineStartDate: ISO_DATE_RE.test(String(t.baselineStartDate || ""))
        ? String(t.baselineStartDate)
        : undefined,
      baselineDeadline: ISO_DATE_RE.test(String(t.baselineDeadline || ""))
        ? String(t.baselineDeadline)
        : undefined,
      progress: Number.isFinite(Number(t.progress))
        ? Math.min(100, Math.max(0, Number(t.progress)))
        : 0,
      status: sanitizeText(t.status || "Not Started", 40),
      priority: sanitizeText(t.priority || "Sedang", 30),
      lastUpdateNote: sanitizeText(t.lastUpdateNote || "-", 400),
      lastUpdatedAt: t.lastUpdatedAt ? sanitizeText(t.lastUpdatedAt, 40) : undefined,
      blockerNote: t.blockerNote ? sanitizeText(t.blockerNote, 400) : undefined,
      comments: Array.isArray(t.comments)
        ? t.comments.slice(-3).map((c) => {
            const rawC = (c && typeof c === "object" ? c : {}) as Partial<EnhancedCommentPayload>;
            return {
              authorName: sanitizeText(rawC.authorName || "Tim", 80),
              kind: sanitizeText(rawC.kind || "response", 24),
              message: sanitizeText(rawC.message || "", 240),
              createdAt: rawC.createdAt ? sanitizeText(rawC.createdAt, 40) : undefined,
            };
          })
        : undefined,
    };
  });
}

function formatTasksForPrompt(tasks: ActionTaskPayload[]): string {
  return tasks.map(formatEnhancedTaskLine).join("\n");
}

function formatAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw === "MISSING_API_KEY" ||
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    raw.includes("401") ||
    raw.includes("403")
  ) {
    return {
      status: 400,
      message:
        "Kredensial AI belum diatur atau tidak valid. Buka pengaturan Provider & API Key AI untuk mengonfigurasi.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Kuota permintaan provider AI sedang penuh (429). Silakan tunggu sejenak lalu coba lagi.",
    };
  }
  if (raw.includes("JSON")) {
    return {
      status: 502,
      message:
        "Format respons terstruktur dari layanan AI tidak valid. Silakan coba kembali.",
    };
  }
  console.error("[AI Provider Error]", raw);
  return {
    status: 502,
    message: `Gagal berkomunikasi dengan layanan AI: ${raw.slice(0, 180)}`,
  };
}

function extractProjectContext(projectConfig?: ProjectConfigPayload) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    projTitle: sanitizeText(projectConfig?.projectTitle || "LaunchTrack", 120),
    projLead: sanitizeText(projectConfig?.projectLead || "-", 120),
    projStart: ISO_DATE_RE.test(String(projectConfig?.startDate || ""))
      ? String(projectConfig?.startDate)
      : today,
    projEnd: ISO_DATE_RE.test(String(projectConfig?.endDate || ""))
      ? String(projectConfig?.endDate)
      : today,
    projGoLive: ISO_DATE_RE.test(String(projectConfig?.goLiveDate || ""))
      ? String(projectConfig?.goLiveDate)
      : today,
    dueDays: Math.min(60, Math.max(1, Number(projectConfig?.dueSoonDays) || 3)),
  };
}

function getTodayIsoLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Pure Express API factory shared between local Node server (`server.ts`)
 * and Vercel Serverless Function (`api/index.ts`).
 * Contains NO Vite imports, NO app.listen(), and NO background timers.
 */
export function createApiApp(): express.Express {
  const app = express();
  app.disable("x-powered-by");

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  app.use(express.json({ limit: "2mb" }));

  // Ensure Neon-backed encrypted AI & Messaging vaults are hydrated on cold starts / TTL expiry
  app.use("/api", async (req, _res, next) => {
    const tasks: Array<Promise<void>> = [];
    if (req.path.startsWith("/ai") || req.path === "/health" || req.path === "/autopilot/cron") {
      tasks.push(hydrateAiVaultFromDb());
    }
    if (
      req.path.startsWith("/email") ||
      req.path.startsWith("/whatsapp") ||
      req.path.startsWith("/messaging-config") ||
      req.path === "/health" ||
      req.path === "/autopilot/cron"
    ) {
      tasks.push(hydrateMessagingVaultFromDb());
    }
    if (tasks.length > 0) await Promise.all(tasks);
    next();
  });

  app.get("/api/health", (_req, res) => {
    const status = getAiConfigStatus();
    res.json({
      ok: true,
      service: "LaunchTrack",
      aiConfigured: status.configured,
      provider: status.provider,
      model: status.model,
      timestamp: new Date().toISOString(),
    });
  });

  // --------------------------------------------------------------------------
  // Authentication & 3-Role RBAC routes (Super Admin, Admin, Member)
  // --------------------------------------------------------------------------
  app.get("/api/auth/session", async (req: AuthedRequest, res) => {
    try {
      const [totalUsers, user] = await Promise.all([
        countAppUsers().catch(() => -1),
        resolveRequestUser(req),
      ]);
      res.json({
        authenticated: Boolean(user),
        needsBootstrap: totalUsers === 0,
        user: user || null,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memeriksa sesi login.",
      });
    }
  });

  app.post("/api/auth/bootstrap", aiRateLimiter, async (req, res) => {
    try {
      const name = sanitizeText(req.body?.name || "", 120);
      const email = sanitizeText(req.body?.email || "", 254);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const { user, token } = await bootstrapSuperAdmin({ name, email, password });
      res.setHeader("Set-Cookie", buildSessionCookieHeader(token, req));
      res.status(201).json({ ok: true, user });
    } catch (err) {
      res.status(getErrStatus(err, 400)).json({
        error: err instanceof Error ? err.message : "Gagal membuat akun Super Admin.",
      });
    }
  });

  app.post("/api/auth/login", aiRateLimiter, async (req, res) => {
    try {
      const email = sanitizeText(req.body?.email || "", 254);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const result = await authenticateUser(email, password);
      if (!result) {
        res.status(401).json({ error: "Email atau password salah, atau akun tidak aktif." });
        return;
      }
      res.setHeader("Set-Cookie", buildSessionCookieHeader(result.token, req));
      res.json({ ok: true, user: result.user });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memproses login.",
      });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    res.setHeader("Set-Cookie", buildSessionCookieHeader(null, req));
    res.json({ ok: true });
  });

  app.post("/api/auth/change-password", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const currentPassword =
        typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
      const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
      const { user, token } = await changeOwnPassword(
        req.appUser!.id,
        currentPassword,
        newPassword
      );
      res.setHeader("Set-Cookie", buildSessionCookieHeader(token, req));
      res.json({ ok: true, user });
    } catch (err) {
      res.status(getErrStatus(err, 400)).json({
        error: err instanceof Error ? err.message : "Gagal mengganti password.",
      });
    }
  });

  app.get(
    "/api/auth/users",
    requireRoles(["super_admin", "admin"]),
    async (req: AuthedRequest, res) => {
      try {
        const users = await listAppUsers();
        const visibleUsers =
          req.appUser?.role === "super_admin"
            ? users
            : users.filter((u) => u.role !== "super_admin");
        res.json({ users: visibleUsers });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Gagal memuat daftar pengguna.",
        });
      }
    }
  );

  app.post(
    "/api/auth/users",
    requireRoles(["super_admin", "admin"]),
    async (req: AuthedRequest, res) => {
      try {
        const rawRole = String(req.body?.role || "member") as AppUserRole;
        const role: AppUserRole = VALID_ROLES.has(rawRole) ? rawRole : "member";
        const name = sanitizeText(req.body?.name || "", 120);
        const email = sanitizeText(req.body?.email || "", 254);
        const department = sanitizeText(req.body?.department || "", 80);
        const phone = sanitizeText(req.body?.phone || "", 40);
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        const sendEmailInvite = Boolean(req.body?.sendEmailInvite);

        const user = await createAppUser(req.appUser!, {
          name,
          email,
          role,
          department,
          phone,
          password,
        });

        let emailSent = false;
        let emailError: string | null = null;
        if (sendEmailInvite && getEmailConfigStatus().configured && isValidEmail(email)) {
          const appUrl = (process.env.APP_URL || "").trim();
          const roleText =
            role === "super_admin"
              ? "Super Admin"
              : role === "admin"
              ? "Admin"
              : role === "dept_lead"
              ? "Kepala Divisi"
              : "Member Proyek";
          const bodyText = [
            `Halo ${name},`,
            "",
            `Akun login LaunchTrack Anda telah dibuat oleh ${req.appUser!.name}.`,
            `Peran: ${roleText}`,
            `Email Login: ${email}`,
            `Password Sementara: ${password}`,
            appUrl && appUrl !== "MY_APP_URL" ? `Alamat Aplikasi: ${appUrl}` : "",
            "",
            "Mohon segera login dan ganti password Anda melalui menu Profil di kanan atas.",
          ]
            .filter(Boolean)
            .join("\n");
          const html = buildProfessionalEmailHtml({
            projectTitle: "Akses Login LaunchTrack",
            recipientName: name,
            department,
            urgency: "Info",
            title: `Akun ${roleText} LaunchTrack Anda Telah Aktif`,
            message: bodyText,
          });
          const sent = await sendResendEmail({
            to: email,
            subject: "[LaunchTrack] Informasi Akun Login Anda",
            text: bodyText,
            html,
          });
          emailSent = sent.ok;
          emailError = sent.ok ? null : sent.error || "Gagal mengirim email undangan.";
        }

        res.status(201).json({ ok: true, user, emailSent, emailError });
      } catch (err) {
        res.status(getErrStatus(err, 400)).json({
          error: err instanceof Error ? err.message : "Gagal membuat akun pengguna.",
        });
      }
    }
  );

  app.patch(
    "/api/auth/users/:id",
    requireRoles(["super_admin", "admin"]),
    async (req: AuthedRequest, res) => {
      try {
        const targetId = sanitizeText(req.params.id || "", 80);
        const user = await updateAppUser(req.appUser!, targetId, {
          name: typeof req.body?.name === "string" ? sanitizeText(req.body.name, 120) : undefined,
          role:
            typeof req.body?.role === "string" && VALID_ROLES.has(req.body.role as AppUserRole)
              ? (req.body.role as AppUserRole)
              : undefined,
          department:
            typeof req.body?.department === "string"
              ? sanitizeText(req.body.department, 80)
              : undefined,
          phone: typeof req.body?.phone === "string" ? sanitizeText(req.body.phone, 40) : undefined,
          isActive: typeof req.body?.isActive === "boolean" ? req.body.isActive : undefined,
          resetPassword:
            typeof req.body?.resetPassword === "string" ? req.body.resetPassword : undefined,
        });
        res.json({ ok: true, user });
      } catch (err) {
        res.status(getErrStatus(err, 400)).json({
          error: err instanceof Error ? err.message : "Gagal memperbarui akun pengguna.",
        });
      }
    }
  );

  app.delete(
    "/api/auth/users/:id",
    requireRoles(["super_admin", "admin"]),
    async (req: AuthedRequest, res) => {
      try {
        await deleteAppUser(req.appUser!, sanitizeText(req.params.id || "", 80));
        res.json({ ok: true });
      } catch (err) {
        res.status(getErrStatus(err, 400)).json({
          error: err instanceof Error ? err.message : "Gagal menghapus akun pengguna.",
        });
      }
    }
  );

  // RBAC route guards for existing API endpoints
  app.use("/api/ai-config/models", requireRoles(["super_admin", "admin"]));
  app.use("/api/ai-config/test", requireRoles(["super_admin", "admin"]));
  app.use("/api/ai-config/save", requireRoles(["super_admin", "admin"]));
  app.delete("/api/ai-config", requireRoles(["super_admin", "admin"]));
  app.use("/api/ai-config/status", requireAuth);
  app.use("/api/messaging-config", requireRoles(["super_admin", "admin"]));
  app.post("/api/email/test", requireRoles(["super_admin", "admin"]));
  app.post("/api/whatsapp/test", requireRoles(["super_admin", "admin"]));
  app.post("/api/whatsapp/groups", requireRoles(["super_admin", "admin"]));
  app.post("/api/email/send", requireRoles(["super_admin", "admin"]));
  app.post("/api/email/send-batch", requireRoles(["super_admin", "admin"]));
  app.post("/api/email/autopilot-run", requireRoles(["super_admin", "admin"]));
  app.post("/api/whatsapp/send", requireRoles(["super_admin", "admin"]));
  app.post("/api/whatsapp/send-batch", requireRoles(["super_admin", "admin"]));
  app.post("/api/ai/push-webhook", requireRoles(["super_admin", "admin"]));
  app.use("/api/ai", requireAuth);
  app.use("/api/email/status", requireAuth);
  app.use("/api/whatsapp/status", requireAuth);
  app.delete("/api/neon/projects", requireRoles(["super_admin", "admin"]));
  app.delete("/api/neon/projects/:id", requireRoles(["super_admin", "admin"]));
  app.use("/api/neon", requireAuth);

  // Zero-exposure AI Provider Vault configuration routes
  app.get("/api/ai-config/status", (_req, res) => {
    res.json({
      status: getAiConfigStatus(),
      presets: Object.values(PROVIDER_PRESETS),
    });
  });

  app.post("/api/ai-config/models", async (req, res) => {
    const provider = String(req.body?.provider || "gemini") as AiProviderId;
    if (!VALID_PROVIDERS.has(provider)) {
      res.status(400).json({ error: "Provider AI tidak dikenali." });
      return;
    }
    const result = await fetchProviderModels({
      provider,
      baseUrl: typeof req.body?.baseUrl === "string" ? req.body.baseUrl : undefined,
      apiKey: typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
    });
    res.json(result);
  });

  app.post("/api/ai-config/test", async (req, res) => {
    const provider = String(req.body?.provider || "gemini") as AiProviderId;
    if (!VALID_PROVIDERS.has(provider)) {
      res.status(400).json({ error: "Provider AI tidak dikenali." });
      return;
    }
    const model = sanitizeText(req.body?.model || PROVIDER_PRESETS[provider].defaultModel, 120);
    const result = await testProviderConnection({
      provider,
      baseUrl: typeof req.body?.baseUrl === "string" ? req.body.baseUrl : undefined,
      model,
      apiKey: typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post("/api/ai-config/save", async (req, res) => {
    try {
      const provider = String(req.body?.provider || "gemini") as AiProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        res.status(400).json({ error: "Provider AI tidak dikenali." });
        return;
      }
      const model = sanitizeText(req.body?.model || PROVIDER_PRESETS[provider].defaultModel, 120);
      const status = await saveAiVaultConfigAsync({
        provider,
        baseUrl: typeof req.body?.baseUrl === "string" ? req.body.baseUrl : undefined,
        model,
        apiKey: typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
        webhookUrl: typeof req.body?.webhookUrl === "string" ? req.body.webhookUrl : undefined,
        keepExistingKey: Boolean(req.body?.keepExistingKey),
        verified: Boolean(req.body?.verified),
      });
      res.json({ ok: true, status });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Gagal menyimpan konfigurasi AI.",
      });
    }
  });

  app.delete("/api/ai-config", async (_req, res) => {
    await clearAiVaultAsync();
    res.json({ ok: true, status: getAiConfigStatus() });
  });

  app.post("/api/ai/push-webhook", async (req, res) => {
    const title = sanitizeText(req.body?.title || "Pengingat LaunchTrack", 180);
    const message = sanitizeText(req.body?.message || "", 2000);
    const recipientName = sanitizeText(req.body?.recipientName || "Tim", 100);
    const department = sanitizeText(req.body?.department || "Semua", 80);
    const rawSeverity = String(req.body?.severity || "warning");
    const severity =
      rawSeverity === "critical" || rawSeverity === "info" ? rawSeverity : "warning";
    const taskIds = Array.isArray(req.body?.taskIds)
      ? req.body.taskIds.map((id: unknown) => sanitizeText(id, 40)).slice(0, 20)
      : [];
    if (!message) {
      res.status(400).json({ error: "Isi pesan webhook wajib diisi." });
      return;
    }
    const result = await sendPushWebhook({
      title,
      message,
      severity,
      recipientName,
      department,
      taskIds,
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Autonomous AI Project Manager Agent endpoint (AI-powered with rule-based fallback)
  app.post("/api/ai/agent-manage", aiRateLimiter, async (req, res) => {
    const {
      projectId,
      simulatedDate,
      activeDepartment,
      tasks: rawTasks,
      diagnostics,
      projectConfig,
      teamMembers: rawMembers,
    } = (req.body || {}) as {
      projectId?: string;
      simulatedDate?: string;
      activeDepartment?: string;
      tasks?: unknown;
      diagnostics?: DiagnosticBucketsPayload;
      projectConfig?: ProjectConfigPayload;
      teamMembers?: unknown;
    };

    const safeProjectId = sanitizeText(projectId || "active-project", 100);
    const safeSimDate = ISO_DATE_RE.test(String(simulatedDate || ""))
      ? String(simulatedDate)
      : new Date().toISOString().slice(0, 10);
    const tasks = sanitizeTaskList(rawTasks);
    const cleanMembers = Array.isArray(rawMembers)
      ? rawMembers.slice(0, 200).map((m) => {
          const item = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
          return {
            id: sanitizeText(item.id || "", 60),
            name: sanitizeText(item.name || "", 120),
            role: sanitizeText(item.role || "PIC Proyek", 80),
            department: sanitizeText(item.department || "Umum", 80),
            capacityPct: Number.isFinite(Number(item.capacityPct))
              ? Number(item.capacityPct)
              : 100,
          };
        })
      : [];
    const safeDiagnostics = {
      missedStart: sanitizeTaskList(diagnostics?.missedStart),
      behindSchedule: sanitizeTaskList(diagnostics?.behindSchedule),
      dueSoonOrOverdue: sanitizeTaskList(diagnostics?.dueSoonOrOverdue),
      shouldBeDone: sanitizeTaskList(diagnostics?.shouldBeDone),
    };
    const { projTitle, projLead, projStart, projEnd, projGoLive, dueDays } =
      extractProjectContext(projectConfig);

    const intelligence = await buildProjectIntelligence(
      safeProjectId,
      tasks,
      cleanMembers,
      safeSimDate,
      {
        goLiveDate: projGoLive,
        dueSoonDays: dueDays,
      }
    );
    const publicIntelligence = {
      goLiveForecast: intelligence.goLiveForecast,
      workloadSummary: intelligence.workloadSummary,
      overloadedMembers: intelligence.overloadedMembers,
      reallocationSuggestions: intelligence.reallocationSuggestions,
      staleTasks: intelligence.staleTasks,
      escalations: intelligence.escalations,
    };
    const escalationByTaskId = new Map<string, 1 | 2 | 3>();
    for (const e of intelligence.escalations) {
      escalationByTaskId.set(e.taskId, e.escalationLevel);
    }

    const buildRuleBasedResponse = () => {
      const warnings: Array<{
        severity: "critical" | "warning" | "info";
        title: string;
        detail: string;
        department: string;
        pic: string;
        taskIds: string[];
      }> = [];
      const byPic = new Map<string, ActionTaskPayload[]>();

      for (const t of safeDiagnostics.dueSoonOrOverdue) {
        warnings.push({
          severity: "critical",
          title: `Tenggat Kritis: ${t.title}`,
          detail: `PIC ${t.pic} (${t.department}) — progres ${t.progress}%, tenggat ${t.deadline}.${t.blockerNote ? ` Kendala: ${t.blockerNote}` : ""}`,
          department: t.department,
          pic: t.pic,
          taskIds: [t.id],
        });
        const key = `${t.pic}::${t.department}`;
        byPic.set(key, [...(byPic.get(key) || []), t]);
      }
      for (const t of safeDiagnostics.missedStart) {
        warnings.push({
          severity: "warning",
          title: `Belum Dimulai Lewat Jadwal: ${t.title}`,
          detail: `Dijadwalkan mulai ${t.startDate} namun progres masih 0% (${t.pic} - ${t.department}).`,
          department: t.department,
          pic: t.pic,
          taskIds: [t.id],
        });
        const key = `${t.pic}::${t.department}`;
        const list = byPic.get(key) || [];
        if (!list.some((x) => x.id === t.id)) byPic.set(key, [...list, t]);
      }
      for (const t of safeDiagnostics.behindSchedule) {
        if (warnings.some((w) => w.taskIds.includes(t.id))) continue;
        warnings.push({
          severity: "warning",
          title: `Progres Tertinggal: ${t.title}`,
          detail: `Saat ini ${t.progress}% (PIC: ${t.pic}, tenggat ${t.deadline}). Perlu percepatan.`,
          department: t.department,
          pic: t.pic,
          taskIds: [t.id],
        });
        const key = `${t.pic}::${t.department}`;
        const list = byPic.get(key) || [];
        if (!list.some((x) => x.id === t.id)) byPic.set(key, [...list, t]);
      }

      const pushMessages = Array.from(byPic.entries()).map(([key, items]) => {
        const [recipientName, department] = key.split("::");
        const hasCritical = items.some((it) =>
          safeDiagnostics.dueSoonOrOverdue.some((d) => d.id === it.id)
        );
        const maxEscalation = items.reduce<1 | 2 | 3>((acc, it) => {
          const lv = escalationByTaskId.get(it.id) || 1;
          return lv > acc ? lv : acc;
        }, 1);
        const prefix =
          maxEscalation === 3
            ? "[ESKALASI L3] "
            : maxEscalation === 2
            ? "[PERINGATAN L2] "
            : "";
        return {
          recipientName: recipientName || "Tim",
          department: department || "Umum",
          urgency: (hasCritical || maxEscalation === 3 ? "Tinggi" : "Sedang") as
            | "Tinggi"
            | "Sedang"
            | "Rendah",
          escalationLevel: maxEscalation,
          taskIds: items.map((it) => it.id),
          title: `${prefix}Reminder ${projTitle}: ${items.length} aktivitas perlu pembaruan`,
          message: `Halo ${recipientName}, ${
            maxEscalation === 3
              ? "mohon tindakan eskalasi segera hari ini"
              : maxEscalation === 2
              ? "mohon perhatian tegas (terdeteksi stagnan / sudah pernah diingatkan)"
              : `mohon pembaruan status segera di ${projTitle} per ${safeSimDate}`
          } untuk tugas berikut:\n${items
            .map((it) => `- [${it.id}] ${it.title} (${it.progress}%, tenggat ${it.deadline})`)
            .join("\n")}\nMohon sampaikan kendala apabila memerlukan bantuan lintas divisi.`,
        };
      });

      const criticalCount = warnings.filter((w) => w.severity === "critical").length;
      const healthStatus: "Sehat" | "Perlu Perhatian" | "Kritis" =
        criticalCount > 0 || intelligence.goLiveForecast.riskLevel === "Kritis Mundur"
          ? "Kritis"
          : warnings.length > 0 || intelligence.goLiveForecast.riskLevel === "Berisiko Mundur"
          ? "Perlu Perhatian"
          : "Sehat";

      return {
        mode: "rule-based" as const,
        healthStatus,
        executiveSummary:
          tasks.length === 0
            ? `Proyek ${projTitle} belum memiliki rencana kerja. Tambahkan rencana kerja agar agen dapat memantau jadwal dan mengirim pengingat.`
            : intelligence.goLiveForecast.summary,
        warnings: warnings.slice(0, 12),
        pushMessages,
        recommendations:
          warnings.length > 0 || intelligence.reallocationSuggestions.length > 0
            ? [
                ...intelligence.reallocationSuggestions
                  .slice(0, 2)
                  .map(
                    (r) =>
                      `Realokasi [${r.taskId}] ${r.taskTitle} dari ${r.fromPic} ke ${r.toPic} untuk menyeimbangkan beban kerja.`
                  ),
                "Kirim push notifikasi & reminder kepada PIC yang memiliki tugas kritis/eskalasi L2-L3 hari ini.",
                "Lakukan check-in singkat pada aktivitas yang stagnan >=5 hari tanpa pembaruan progres.",
              ]
            : [
                "Pertahankan ritme pembaruan mingguan setiap PIC di sistem.",
                "Kunci baseline jadwal bila semua rencana kerja sudah final.",
              ],
        intelligence: publicIntelligence,
      };
    };

    const aiStatus = getAiConfigStatus();
    if (!aiStatus.configured) {
      res.json(buildRuleBasedResponse());
      return;
    }

    try {
      const taskSummary = formatTasksForPrompt(tasks) || "- Belum ada rencana kerja.";
      const safeDept = sanitizeText(activeDepartment || "ALL", 80);
      const systemInstruction = `Anda adalah Agen Manajer Proyek AI senior untuk "${projTitle}" (PIC Utama: ${projLead}, periode ${projStart} s.d. ${projEnd}, Go-Live ${projGoLive}). Tugas Anda menganalisis detail proyek, prediksi dampak Go-Live, aktivitas stagnan/eskalasi bertingkat (L1/L2/L3), beban kerja/overload tim & realokasi, menyusun rekomendasi strategis, dan menyiapkan push message personal untuk setiap PIC sesuai tingkat eskalasinya. Gunakan Bahasa Indonesia korporat yang lugas tanpa emoji.`;
      const prompt = `Tanggal Acuan: ${safeSimDate}
Cakupan: ${safeDept === "ALL" ? "Semua Departemen" : safeDept}

${intelligence.promptContextBlock}

Data Tugas:
${taskSummary}

Diagnostik Sistem:
- Belum mulai lewat jadwal: ${safeDiagnostics.missedStart.length}
- Tertinggal progres: ${safeDiagnostics.behindSchedule.length}
- Mendekati/lewat tenggat: ${safeDiagnostics.dueSoonOrOverdue.length}
- Seharusnya selesai: ${safeDiagnostics.shouldBeDone.length}

Kembalikan JSON valid persis dengan struktur:
{
  "healthStatus": "Sehat" | "Perlu Perhatian" | "Kritis",
  "executiveSummary": "ringkasan 2-3 kalimat mencakup prediksi Go-Live & eskalasi",
  "warnings": [{ "severity": "critical" | "warning" | "info", "title": "...", "detail": "...", "department": "...", "pic": "...", "taskIds": ["..."] }],
  "pushMessages": [{ "recipientName": "...", "department": "...", "urgency": "Tinggi" | "Sedang" | "Rendah", "escalationLevel": 1 | 2 | 3, "taskIds": ["..."], "title": "...", "message": "pesan sopan & tegas siap kirim sesuai level eskalasi" }],
  "recommendations": ["rekomendasi 1", "rekomendasi 2", "rekomendasi 3"]
}`;

      const raw = await generateAiCompletion({
        systemInstruction,
        prompt,
        jsonMode: true,
      });
      const parsed = JSON.parse(raw || "{}");
      res.json({
        mode: "ai",
        provider: aiStatus.providerLabel,
        model: aiStatus.model,
        healthStatus:
          parsed.healthStatus === "Kritis" || parsed.healthStatus === "Perlu Perhatian"
            ? parsed.healthStatus
            : "Sehat",
        executiveSummary:
          typeof parsed.executiveSummary === "string"
            ? parsed.executiveSummary
            : buildRuleBasedResponse().executiveSummary,
        warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
        pushMessages: Array.isArray(parsed.pushMessages) ? parsed.pushMessages : [],
        recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
        intelligence: publicIntelligence,
      });
    } catch (err) {
      console.error("[AI Agent Manage Error]", err);
      const fallback = buildRuleBasedResponse();
      res.json({
        ...fallback,
        warningNote: `AI gagal merespons (${err instanceof Error ? err.message.slice(0, 120) : "error"}), menampilkan hasil analisis otomatis berbasis aturan.`,
      });
    }
  });

  // Quick Action 1, 2, 3: Audit, Reminder Drafts (JSON structured), Next Actions
  app.post("/api/ai/analyze", aiRateLimiter, async (req, res) => {
    try {
      const {
        mode,
        simulatedDate,
        activeDepartment,
        tasks: rawTasks,
        diagnostics,
        projectConfig,
      }: {
        mode: string;
        simulatedDate: string;
        activeDepartment?: string;
        tasks: unknown;
        diagnostics?: DiagnosticBucketsPayload;
        projectConfig?: ProjectConfigPayload;
      } = req.body || {};

      if (!ALLOWED_MODES.has(mode)) {
        res.status(400).json({ error: "Mode analisis tidak valid." });
        return;
      }

      if (!Array.isArray(rawTasks) || !simulatedDate || !ISO_DATE_RE.test(simulatedDate)) {
        res.status(400).json({
          error: "Data action plan dan tanggal acuan (YYYY-MM-DD) wajib dikirim.",
        });
        return;
      }

      const tasks = sanitizeTaskList(rawTasks);
      const taskSummary = formatTasksForPrompt(tasks) || "- Belum ada rencana kerja.";
      const safeDept = sanitizeText(activeDepartment || "ALL", 80);
      const scopeLabel =
        safeDept === "ALL"
          ? "Seluruh Departemen (Perspektif Management)"
          : `Fokus Departemen: ${safeDept}`;

      const { projTitle, projLead, projStart, projEnd, projGoLive, dueDays } =
        extractProjectContext(projectConfig);

      const systemInstruction = `Anda adalah analis kesiapan program eksekutif berbasis siklus proyek terstruktur (Inisiasi, Perencanaan, Eksekusi, Pemantauan & Pengendalian, Penutupan) untuk proyek "${projTitle}" (PIC Utama: ${projLead}, periode proyek ${projStart} s.d. ${projEnd}, target Go-Live ${projGoLive}).
Gunakan Bahasa Indonesia korporat yang formal, ringkas, objektif, dan berbasis data aktual yang diberikan. Hindari basa-basi, emoji, atau pernyataan di luar fakta data.`;

      if (mode === "reminders") {
        const safeDiagnostics = {
          missedStart: sanitizeTaskList(diagnostics?.missedStart),
          behindSchedule: sanitizeTaskList(diagnostics?.behindSchedule),
          dueSoonOrOverdue: sanitizeTaskList(diagnostics?.dueSoonOrOverdue),
          shouldBeDone: sanitizeTaskList(diagnostics?.shouldBeDone),
        };

        const prompt = `Tanggal Acuan: ${simulatedDate}
Cakupan: ${scopeLabel}

Hasil deteksi deviasi sistem per ${simulatedDate}:
1. Belum dimulai melewati tanggal mulai (0%):
${formatTasksForPrompt(safeDiagnostics.missedStart) || "- Tidak ada"}

2. Sedang berjalan namun realisasi tertinggal dari jadwal:
${formatTasksForPrompt(safeDiagnostics.behindSchedule) || "- Tidak ada"}

3. Mendekati tenggat (H-${dueDays}) atau melewati tenggat (Overdue):
${formatTasksForPrompt(safeDiagnostics.dueSoonOrOverdue) || "- Tidak ada"}

4. Belum selesai 100% melewati tanggal rencana selesai:
${formatTasksForPrompt(safeDiagnostics.shouldBeDone) || "- Tidak ada"}

Daftar Rencana Kerja:
${taskSummary}

Tugas:
Susun draf pesan pengingat resmi yang sopan, tegas, dan siap dikirim via WhatsApp/Email untuk setiap departemen/PIC yang memiliki deviasi atau mendekati tenggat pada tanggal ${simulatedDate}.
Jangan gunakan emoji. Sebutkan nama PIC, kode dan judul rencana kerja, fase terkait, persentase realisasi saat ini, tenggat, serta permintaan pembaruan status pada sistem ${projTitle} hari ini.
Apabila tidak terdapat deviasi, susun satu pesan ringkasan status terkendali untuk Manajemen.
Balas dalam JSON: { "summary": "...", "reminders": [{ "department": "...", "pic": "...", "urgency": "Kritis|Tinggi|Sedang", "taskTitles": ["..."], "whatsappMessage": "..." }] }`;

        const rawOutput = await generateAiCompletion({
          systemInstruction,
          prompt,
          jsonMode: true,
        });

        const parsed = JSON.parse(rawOutput || "{}");
        const normalizedData = {
          summary: typeof parsed.summary === "string" ? parsed.summary : "",
          reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
        };
        res.json({ mode, data: normalizedData });
        return;
      }

      if (mode === "audit") {
        const prompt = `Tanggal Acuan: ${simulatedDate} (Target Go-Live: ${projGoLive})
Cakupan: ${scopeLabel}

Data Rencana Kerja:
${taskSummary}

Susun "Audit Progres & Risiko" secara terstruktur dalam format Markdown:
1. **Status Kesiapan Menuju ${projGoLive}**: Evaluasi kesiapan keseluruhan saat ini dan nyatakan status proyek (**AMAN**, **PERLU PERHATIAN**, atau **BERISIKO TINGGI**).
2. **Evaluasi per Fase & Departemen Tertinggal**: Sebutkan fase dan departemen yang tertinggal beserta persentase progres dan penyebab utamanya.
3. **Analisis Bottleneck & Kendala**: Identifikasi ketergantungan lintas departemen dan kendala aktif.
4. **Proyeksi 14 Hari Ke Depan**: Konsekuensi realistis apabila tren saat ini berlanjut.`;

        const text = await generateAiCompletion({
          systemInstruction,
          prompt,
        });

        res.json({ mode, text });
        return;
      }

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

      const text = await generateAiCompletion({
        systemInstruction,
        prompt,
      });

      res.json({ mode, text });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Quick Action 4: Free-form Chat grounded in real-time tasks & simulatedDate
  app.post("/api/ai/chat", aiRateLimiter, async (req, res) => {
    try {
      const {
        question: rawQuestion,
        simulatedDate,
        activeDepartment,
        tasks: rawTasks,
        projectConfig,
        history,
      }: {
        question: string;
        simulatedDate: string;
        activeDepartment?: string;
        tasks: unknown;
        projectConfig?: ProjectConfigPayload;
        history?: ChatHistoryTurn[];
      } = req.body || {};

      const question = sanitizeText(rawQuestion, MAX_QUESTION_LENGTH);
      if (!question || !Array.isArray(rawTasks)) {
        res.status(400).json({ error: "Pertanyaan dan data tugas wajib tersedia." });
        return;
      }

      const safeSimDate = ISO_DATE_RE.test(String(simulatedDate || ""))
        ? simulatedDate
        : new Date().toISOString().slice(0, 10);

      const tasks = sanitizeTaskList(rawTasks);
      const taskSummary = formatTasksForPrompt(tasks) || "- Belum ada rencana kerja.";
      const cleanHistory = Array.isArray(history)
        ? history.slice(-MAX_HISTORY_TURNS).map((h) => ({
            role: h.role === "assistant" ? ("assistant" as const) : ("user" as const),
            content: sanitizeText(h.content, 1200),
          }))
        : [];

      const safeDept = sanitizeText(activeDepartment || "ALL", 80);
      const { projTitle, projLead, projStart, projEnd, projGoLive } =
        extractProjectContext(projectConfig);

      const systemInstruction = `Anda adalah analis kesiapan program eksekutif untuk proyek "${projTitle}" (PIC Utama: ${projLead}, periode proyek ${projStart} s.d. ${projEnd}, target Go-Live ${projGoLive}).
Tanggal Acuan: ${safeSimDate}.
Cakupan tampilan: ${safeDept === "ALL" ? "Semua Departemen" : safeDept}.
Jawab pertanyaan berdasarkan data rencana kerja di bawah ini dalam Bahasa Indonesia korporat yang formal, ringkas, dan objektif tanpa emoji.

DATA RENCANA KERJA:
${taskSummary}`;

      const reply = await generateAiCompletion({
        systemInstruction,
        prompt: question,
        history: cleanHistory,
      });

      res.json({ reply });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Jon — AI Project Management Expert grounded in live Neon DB + global AI key
  app.post("/api/ai/jon-chat", requireAuth, aiRateLimiter, async (req: AuthedRequest, res) => {
    try {
      const message = sanitizeText(req.body?.message || "", 2000);
      if (!message) {
        res.status(400).json({ error: "Pertanyaan untuk Jon wajib diisi." });
        return;
      }

      const scope: "active" | "all" = req.body?.scope === "all" ? "all" : "active";
      const language: "id" | "en" = req.body?.language === "en" ? "en" : "id";
      const activeProjectId =
        typeof req.body?.activeProjectId === "string"
          ? sanitizeText(req.body.activeProjectId, 120)
          : undefined;
      const clientProjects = Array.isArray(req.body?.clientProjects)
        ? req.body.clientProjects
        : undefined;
      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const history = rawHistory
        .slice(-12)
        .filter((h: unknown) => h && typeof h === "object")
        .map((h: { role?: unknown; content?: unknown }) => ({
          role: h.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: sanitizeText(h.content, 1600),
        }))
        .filter((h: { content: string }) => h.content.length > 0);

      const todayIso = getTodayIsoLocal();
      const { contextText, stats, quickSummary } = await buildJonDatabaseContext({
        ownerId: "workspace-default",
        activeProjectId,
        scope,
        clientProjects,
        todayIso,
        viewerRole: req.appUser?.role,
      });

      const aiStatus = getAiConfigStatus();
      if (!aiStatus.configured) {
        res.json({
          ok: true,
          reply: buildJonFallbackReply(
            message,
            stats,
            quickSummary,
            language === "en" ? "AI API Key is not configured yet" : "API Key AI belum diatur",
            language
          ),
          mode: "fallback",
          providerLabel: aiStatus.providerLabel,
          model: aiStatus.model,
          stats,
        });
        return;
      }

      const systemInstruction = buildJonSystemInstruction(
        {
          name: req.appUser!.name,
          role: req.appUser!.role,
          department: req.appUser!.department,
        },
        todayIso,
        language
      );

      const groundedPrompt = `LIVE DATABASE SNAPSHOT:\n${contextText}\n\nPERTANYAAN PENGGUNA:\n${message}`;

      try {
        const reply = await generateAiCompletion({
          systemInstruction,
          prompt: groundedPrompt,
          history,
        });
        res.json({
          ok: true,
          reply,
          mode: "ai",
          providerLabel: aiStatus.providerLabel,
          model: aiStatus.model,
          stats,
        });
      } catch (aiErr) {
        const formatted = formatAiError(aiErr);
        res.json({
          ok: true,
          reply: buildJonFallbackReply(
            message,
            stats,
            quickSummary,
            formatted.message,
            language
          ),
          mode: "fallback",
          providerLabel: aiStatus.providerLabel,
          model: aiStatus.model,
          stats,
        });
      }
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memproses pertanyaan Jon.",
      });
    }
  });

  // Neon Postgres, Auth & Realtime API routes
  app.use("/api/neon", createNeonRouter());

  // Zero-exposure Email (Resend) & WhatsApp (Fonnte) encrypted credential vault routes
  app.get("/api/messaging-config/status", (_req, res) => {
    res.json(getPublicMessagingConfigStatus());
  });

  app.post("/api/messaging-config/email/save", async (req, res) => {
    try {
      const status = await saveEmailVaultConfigAsync({
        apiKey: typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
        keepExistingKey: Boolean(req.body?.keepExistingKey),
        fromName: typeof req.body?.fromName === "string" ? sanitizeText(req.body.fromName, 80) : undefined,
        fromAddress: typeof req.body?.fromAddress === "string" ? sanitizeText(req.body.fromAddress, 254) : undefined,
        managerEmail: typeof req.body?.managerEmail === "string" ? sanitizeText(req.body.managerEmail, 254) : undefined,
        keepExistingManagerEmail: Boolean(req.body?.keepExistingManagerEmail),
        autopilotEnabled: typeof req.body?.autopilotEnabled === "boolean" ? req.body.autopilotEnabled : undefined,
        autopilotSendHour:
          req.body?.autopilotSendHour !== undefined ? Number(req.body.autopilotSendHour) : undefined,
        autopilotIntervalMinutes:
          req.body?.autopilotIntervalMinutes !== undefined
            ? Number(req.body.autopilotIntervalMinutes)
            : undefined,
      });
      res.json({ ok: true, ...status });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Gagal menyimpan kredensial Email.",
      });
    }
  });

  app.delete("/api/messaging-config/email", async (_req, res) => {
    const status = await clearEmailVaultConfigAsync();
    res.json({ ok: true, ...status });
  });

  app.post("/api/messaging-config/whatsapp/save", async (req, res) => {
    try {
      const status = await saveWhatsappVaultConfigAsync({
        token: typeof req.body?.token === "string" ? req.body.token : undefined,
        keepExistingToken: Boolean(req.body?.keepExistingToken),
        countryCode: typeof req.body?.countryCode === "string" ? sanitizeText(req.body.countryCode, 6) : undefined,
        defaultGroupId:
          typeof req.body?.defaultGroupId === "string" ? sanitizeText(req.body.defaultGroupId, 60) : undefined,
        keepExistingGroupId: Boolean(req.body?.keepExistingGroupId),
      });
      res.json({ ok: true, ...status });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Gagal menyimpan kredensial WhatsApp.",
      });
    }
  });

  app.delete("/api/messaging-config/whatsapp", async (_req, res) => {
    const status = await clearWhatsappVaultConfigAsync();
    res.json({ ok: true, ...status });
  });

  // Email Otomatis (Resend) & Autopilot Agent routes
  app.get("/api/email/status", async (_req, res) => {
    const recentLogs = await getRecentEmailLogs(15);
    res.json({
      config: getEmailConfigStatus(),
      recentLogs,
    });
  });

  app.post("/api/email/test", aiRateLimiter, async (req, res) => {
    const toEmail = sanitizeText(req.body?.toEmail || "", 254);
    if (!isValidEmail(toEmail)) {
      res.status(400).json({ error: "Alamat email tujuan uji coba tidak valid." });
      return;
    }

    const subject = "[LaunchTrack] Uji Koneksi Email Otomatis (Resend)";
    const text =
      "Halo,\n\nEmail ini adalah pengujian koneksi pengiriman email otomatis dari LaunchTrack AI Project Manager menggunakan Resend.\n\nJika Anda menerima pesan ini, konfigurasi Resend sudah berjalan dengan baik.";
    const html = buildProfessionalEmailHtml({
      projectTitle: "Uji Koneksi Sistem",
      recipientName: toEmail,
      urgency: "Info",
      title: "Koneksi Email Resend Berhasil",
      message:
        "Email ini dikirim secara otomatis dari server LaunchTrack untuk memverifikasi konfigurasi Resend API Key.\n\nSistem kini siap mengirimkan pengingat proyek dan ringkasan harian ke tim Anda.",
      isDigest: false,
    });

    const sendRes = await sendResendEmail({
      to: toEmail,
      subject,
      text,
      html,
      overrideApiKey: typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
      overrideFromName: typeof req.body?.fromName === "string" ? req.body.fromName : undefined,
      overrideFromAddress: typeof req.body?.fromAddress === "string" ? req.body.fromAddress : undefined,
    });

    const fp = computeEmailFingerprint({
      projectId: "system-test",
      recipientEmail: toEmail,
      urgency: "info",
      taskIds: [`test-${Date.now()}`],
      dateIso: getTodayIsoLocal(),
      scopeTag: "test",
    });

    await recordEmailDispatchLog({
      projectId: "system-test",
      projectTitle: "Uji Koneksi Sistem",
      recipientName: toEmail,
      recipientEmail: toEmail,
      department: "Sistem",
      subject,
      urgency: "Info",
      taskIds: [],
      fingerprint: fp,
      triggerMode: "test",
      status: sendRes.ok ? "sent" : "failed",
      providerMessageId: sendRes.messageId ?? null,
      errorMessage: sendRes.error ?? null,
    });

    if (!sendRes.ok) {
      res.status(sendRes.statusCode || 400).json({ error: sendRes.error || "Gagal mengirim email tes." });
      return;
    }
    res.json({ ok: true, messageId: sendRes.messageId || null, toEmail });
  });

  app.post("/api/email/send", aiRateLimiter, async (req, res) => {
    const projectId = sanitizeText(req.body?.projectId || "active-project", 100);
    const projectTitle = sanitizeText(req.body?.projectTitle || "LaunchTrack", 140);
    const recipientName = sanitizeText(req.body?.recipientName || "PIC", 120);
    const recipientEmail = sanitizeText(req.body?.recipientEmail || "", 254);
    const department = sanitizeText(req.body?.department || "", 80);
    const subjectTitle = sanitizeText(req.body?.subject || `Pengingat ${projectTitle}`, 180);
    const message = sanitizeText(req.body?.message || "", 4000);
    const rawUrgency = String(req.body?.urgency || "Sedang");
    const urgency: "Tinggi" | "Sedang" | "Rendah" =
      rawUrgency === "Tinggi" || rawUrgency === "Rendah" ? rawUrgency : "Sedang";
    const taskIds = Array.isArray(req.body?.taskIds)
      ? req.body.taskIds.map((id: unknown) => sanitizeText(id, 40)).filter(Boolean).slice(0, 30)
      : [];
    const force = req.body?.force !== false;

    if (!isValidEmail(recipientEmail)) {
      res.status(400).json({
        error: `Alamat email PIC "${recipientName}" belum valid. Perbarui email di menu Member Proyek.`,
      });
      return;
    }
    if (!message) {
      res.status(400).json({ error: "Isi pesan email wajib tersedia." });
      return;
    }

    const fullSubject = subjectTitle.startsWith("[LaunchTrack]")
      ? subjectTitle
      : `[LaunchTrack] ${subjectTitle}`;
    const fingerprint = computeEmailFingerprint({
      projectId,
      recipientEmail,
      urgency,
      taskIds,
      dateIso: getTodayIsoLocal(),
      scopeTag: "pic",
    });

    if (!force && (await hasSentFingerprint(fingerprint))) {
      res.json({ ok: true, skipped: true, reason: "Sudah terkirim hari ini (proteksi anti-spam)." });
      return;
    }

    const html = buildProfessionalEmailHtml({
      projectTitle,
      recipientName,
      department,
      urgency,
      title: subjectTitle,
      message,
      taskIds,
    });

    const sendRes = await sendResendEmail({
      to: recipientEmail,
      subject: fullSubject,
      text: message,
      html,
    });

    await recordEmailDispatchLog({
      projectId,
      projectTitle,
      recipientName,
      recipientEmail,
      department,
      subject: fullSubject,
      urgency,
      taskIds,
      fingerprint,
      triggerMode: "manual",
      status: sendRes.ok ? "sent" : "failed",
      providerMessageId: sendRes.messageId ?? null,
      errorMessage: sendRes.error ?? null,
    });

    if (!sendRes.ok) {
      res.status(sendRes.statusCode || 400).json({ error: sendRes.error || "Gagal mengirim email." });
      return;
    }
    await recordAgentReminderSent(projectId, taskIds);
    res.json({ ok: true, skipped: false, messageId: sendRes.messageId || null });
  });

  app.post("/api/email/send-batch", aiRateLimiter, async (req, res) => {
    const projectId = sanitizeText(req.body?.projectId || "active-project", 100);
    const projectTitle = sanitizeText(req.body?.projectTitle || "LaunchTrack", 140);
    const force = Boolean(req.body?.force);
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];

    if (rawItems.length === 0) {
      res.status(400).json({ error: "Daftar penerima email kosong." });
      return;
    }

    const dateIso = getTodayIsoLocal();
    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const missingEmail: string[] = [];
    const results: Array<{
      recipientName: string;
      email: string | null;
      status: "sent" | "skipped" | "failed" | "missing_email";
      error?: string;
    }> = [];

    for (const raw of rawItems) {
      const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const recipientName = sanitizeText(item.recipientName || "PIC", 120);
      const recipientEmail = sanitizeText(item.recipientEmail || "", 254);
      const department = sanitizeText(item.department || "", 80);
      const subjectTitle = sanitizeText(item.subject || `Pengingat ${projectTitle}`, 180);
      const message = sanitizeText(item.message || "", 4000);
      const rawUrgency = String(item.urgency || "Sedang");
      const urgency: "Tinggi" | "Sedang" | "Rendah" =
        rawUrgency === "Tinggi" || rawUrgency === "Rendah" ? rawUrgency : "Sedang";
      const taskIds = Array.isArray(item.taskIds)
        ? item.taskIds.map((id: unknown) => sanitizeText(id, 40)).filter(Boolean).slice(0, 30)
        : [];

      if (!recipientEmail || !isValidEmail(recipientEmail)) {
        missingEmail.push(recipientName);
        results.push({ recipientName, email: null, status: "missing_email" });
        continue;
      }

      const fullSubject = subjectTitle.startsWith("[LaunchTrack]")
        ? subjectTitle
        : `[LaunchTrack] ${subjectTitle}`;
      const fingerprint = computeEmailFingerprint({
        projectId,
        recipientEmail,
        urgency,
        taskIds,
        dateIso,
        scopeTag: "pic",
      });

      if (!force && (await hasSentFingerprint(fingerprint))) {
        skipped += 1;
        results.push({ recipientName, email: recipientEmail, status: "skipped" });
        continue;
      }

      const html = buildProfessionalEmailHtml({
        projectTitle,
        recipientName,
        department,
        urgency,
        title: subjectTitle,
        message,
        taskIds,
      });

      const sendRes = await sendResendEmail({
        to: recipientEmail,
        subject: fullSubject,
        text: message,
        html,
      });

      await recordEmailDispatchLog({
        projectId,
        projectTitle,
        recipientName,
        recipientEmail,
        department,
        subject: fullSubject,
        urgency,
        taskIds,
        fingerprint,
        triggerMode: "batch",
        status: sendRes.ok ? "sent" : "failed",
        providerMessageId: sendRes.messageId ?? null,
        errorMessage: sendRes.error ?? null,
      });

      if (sendRes.ok) {
        sent += 1;
        await recordAgentReminderSent(projectId, taskIds);
        results.push({ recipientName, email: recipientEmail, status: "sent" });
      } else {
        failed += 1;
        results.push({
          recipientName,
          email: recipientEmail,
          status: "failed",
          error: sendRes.error,
        });
      }
    }

    res.json({ ok: failed === 0, sent, skipped, failed, missingEmail, results });
  });

  app.post("/api/email/autopilot-run", aiRateLimiter, async (req, res) => {
    const dryRun = Boolean(req.body?.dryRun);
    const forceBypassAntiSpam = Boolean(req.body?.forceBypassAntiSpam);
    const projectIdFilter =
      typeof req.body?.projectId === "string" && req.body.projectId.trim()
        ? sanitizeText(req.body.projectId, 100)
        : undefined;
    const result = await runAutopilotCycle({
      triggerMode: "manual",
      projectIdFilter,
      dryRun,
      forceBypassAntiSpam,
    });
    res.status(result.ok ? 200 : 500).json(result);
  });

  // WhatsApp Otomatis (Fonnte) routes
  app.get("/api/whatsapp/status", async (_req, res) => {
    const recentLogs = await getRecentWhatsappLogs(15);
    res.json({
      config: getWhatsappConfigStatus(),
      recentLogs,
    });
  });

  app.post("/api/whatsapp/groups", aiRateLimiter, async (req, res) => {
    const overrideToken = typeof req.body?.token === "string" ? req.body.token : undefined;
    const result = await fetchFonnteGroups(overrideToken);
    res.status(result.ok ? 200 : result.statusCode || 400).json(result);
  });

  app.post("/api/whatsapp/test", aiRateLimiter, async (req, res) => {
    const rawTarget = sanitizeText(req.body?.target || "", 60);
    const normalized = normalizeWhatsappTarget(rawTarget);
    if (!normalized.ok) {
      res.status(400).json({
        error:
          "Nomor WhatsApp atau ID Grup tidak valid. Gunakan format 62812... / 0812... atau ID Grup ...@g.us.",
      });
      return;
    }

    const message = formatWhatsappReminderMessage({
      projectTitle: "Uji Koneksi Sistem",
      recipientName: normalized.targetType === "group" ? "Grup WhatsApp" : normalized.target,
      urgency: "Info",
      title: "Koneksi WhatsApp Fonnte Berhasil",
      message:
        "Pesan ini dikirim otomatis dari server LaunchTrack untuk memverifikasi koneksi Fonnte.\n\nSistem kini siap mengirimkan pengingat proyek ke PIC dan Grup WhatsApp Anda.",
      isGroupDigest: normalized.targetType === "group",
    });

    const sendRes = await sendFonnteMessage({
      target: normalized.target,
      message,
      overrideToken: typeof req.body?.token === "string" ? req.body.token : undefined,
      overrideCountryCode: typeof req.body?.countryCode === "string" ? req.body.countryCode : undefined,
    });

    const fp = computeWhatsappFingerprint({
      projectId: "system-test",
      recipientTarget: normalized.target,
      urgency: "info",
      taskIds: [`test-${Date.now()}`],
      dateIso: getTodayIsoLocal(),
      scopeTag: "test",
    });

    await recordWhatsappDispatchLog({
      projectId: "system-test",
      projectTitle: "Uji Koneksi Sistem",
      recipientName: normalized.target,
      recipientTarget: normalized.target,
      targetType: normalized.targetType,
      department: "Sistem",
      urgency: "Info",
      taskIds: [],
      fingerprint: fp,
      triggerMode: "test",
      status: sendRes.ok ? "sent" : "failed",
      providerMessageId: sendRes.messageId ?? null,
      errorMessage: sendRes.error ?? null,
    });

    if (!sendRes.ok) {
      res
        .status(sendRes.statusCode || 400)
        .json({ error: sendRes.error || "Gagal mengirim pesan WA tes." });
      return;
    }
    res.json({
      ok: true,
      messageId: sendRes.messageId || null,
      target: normalized.target,
      targetType: normalized.targetType,
    });
  });

  app.post("/api/whatsapp/send", aiRateLimiter, async (req, res) => {
    const projectId = sanitizeText(req.body?.projectId || "active-project", 100);
    const projectTitle = sanitizeText(req.body?.projectTitle || "LaunchTrack", 140);
    const recipientName = sanitizeText(req.body?.recipientName || "PIC", 120);
    const rawTarget = sanitizeText(req.body?.target || "", 60);
    const department = sanitizeText(req.body?.department || "", 80);
    const title = sanitizeText(req.body?.title || `Pengingat ${projectTitle}`, 180);
    const message = sanitizeText(req.body?.message || "", 3500);
    const rawUrgency = String(req.body?.urgency || "Sedang");
    const urgency: "Tinggi" | "Sedang" | "Rendah" =
      rawUrgency === "Tinggi" || rawUrgency === "Rendah" ? rawUrgency : "Sedang";
    const taskIds = Array.isArray(req.body?.taskIds)
      ? req.body.taskIds.map((id: unknown) => sanitizeText(id, 40)).filter(Boolean).slice(0, 30)
      : [];
    const force = req.body?.force !== false;

    const normalized = normalizeWhatsappTarget(rawTarget);
    if (!normalized.ok) {
      res.status(400).json({
        error: `Nomor WhatsApp "${recipientName}" belum valid. Perbarui di menu Member Proyek.`,
      });
      return;
    }
    if (!message) {
      res.status(400).json({ error: "Isi pesan WhatsApp wajib tersedia." });
      return;
    }

    const fp = computeWhatsappFingerprint({
      projectId,
      recipientTarget: normalized.target,
      urgency,
      taskIds,
      dateIso: getTodayIsoLocal(),
      scopeTag: normalized.targetType === "group" ? "wa-group" : "pic",
    });

    if (!force && (await hasSentWhatsappFingerprint(fp))) {
      res.json({ ok: true, skipped: true, reason: "Sudah terkirim hari ini (proteksi anti-spam)." });
      return;
    }

    const formatted = formatWhatsappReminderMessage({
      projectTitle,
      recipientName,
      department,
      urgency,
      title,
      message,
      taskIds,
      isGroupDigest: normalized.targetType === "group",
    });

    const sendRes = await sendFonnteMessage({
      target: normalized.target,
      message: formatted,
    });

    await recordWhatsappDispatchLog({
      projectId,
      projectTitle,
      recipientName,
      recipientTarget: normalized.target,
      targetType: normalized.targetType,
      department,
      urgency,
      taskIds,
      fingerprint: fp,
      triggerMode: "manual",
      status: sendRes.ok ? "sent" : "failed",
      providerMessageId: sendRes.messageId ?? null,
      errorMessage: sendRes.error ?? null,
    });

    if (!sendRes.ok) {
      res
        .status(sendRes.statusCode || 400)
        .json({ error: sendRes.error || "Gagal mengirim WhatsApp." });
      return;
    }
    await recordAgentReminderSent(projectId, taskIds);
    res.json({ ok: true, skipped: false, messageId: sendRes.messageId || null });
  });

  app.post("/api/whatsapp/send-batch", aiRateLimiter, async (req, res) => {
    const projectId = sanitizeText(req.body?.projectId || "active-project", 100);
    const projectTitle = sanitizeText(req.body?.projectTitle || "LaunchTrack", 140);
    const force = Boolean(req.body?.force);
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];

    if (rawItems.length === 0) {
      res.status(400).json({ error: "Daftar penerima WhatsApp kosong." });
      return;
    }

    const dateIso = getTodayIsoLocal();
    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const missingPhone: string[] = [];
    const results: Array<{
      recipientName: string;
      target: string | null;
      status: "sent" | "skipped" | "failed" | "missing_phone";
      error?: string;
    }> = [];

    for (const raw of rawItems) {
      const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const recipientName = sanitizeText(item.recipientName || "PIC", 120);
      const rawPhone = sanitizeText(item.target || "", 60);
      const department = sanitizeText(item.department || "", 80);
      const title = sanitizeText(item.title || `Pengingat ${projectTitle}`, 180);
      const message = sanitizeText(item.message || "", 3500);
      const rawUrgency = String(item.urgency || "Sedang");
      const urgency: "Tinggi" | "Sedang" | "Rendah" =
        rawUrgency === "Tinggi" || rawUrgency === "Rendah" ? rawUrgency : "Sedang";
      const taskIds = Array.isArray(item.taskIds)
        ? item.taskIds.map((id: unknown) => sanitizeText(id, 40)).filter(Boolean).slice(0, 30)
        : [];

      const normalized = normalizeWhatsappTarget(rawPhone);
      if (!normalized.ok) {
        missingPhone.push(recipientName);
        results.push({ recipientName, target: null, status: "missing_phone" });
        continue;
      }

      const fp = computeWhatsappFingerprint({
        projectId,
        recipientTarget: normalized.target,
        urgency,
        taskIds,
        dateIso,
        scopeTag: "pic",
      });

      if (!force && (await hasSentWhatsappFingerprint(fp))) {
        skipped += 1;
        results.push({ recipientName, target: normalized.target, status: "skipped" });
        continue;
      }

      const formatted = formatWhatsappReminderMessage({
        projectTitle,
        recipientName,
        department,
        urgency,
        title,
        message,
        taskIds,
      });

      const sendRes = await sendFonnteMessage({
        target: normalized.target,
        message: formatted,
        delay: "2-5",
      });

      await recordWhatsappDispatchLog({
        projectId,
        projectTitle,
        recipientName,
        recipientTarget: normalized.target,
        targetType: normalized.targetType,
        department,
        urgency,
        taskIds,
        fingerprint: fp,
        triggerMode: "batch",
        status: sendRes.ok ? "sent" : "failed",
        providerMessageId: sendRes.messageId ?? null,
        errorMessage: sendRes.error ?? null,
      });

      if (sendRes.ok) {
        sent += 1;
        await recordAgentReminderSent(projectId, taskIds);
        results.push({ recipientName, target: normalized.target, status: "sent" });
      } else {
        failed += 1;
        results.push({
          recipientName,
          target: normalized.target,
          status: "failed",
          error: sendRes.error,
        });
      }
    }

    res.json({ ok: failed === 0, sent, skipped, failed, missingPhone, results });
  });

  app.get("/api/autopilot/cron", async (req, res) => {
    const expectedSecret = (process.env.CRON_SECRET || "").trim();
    if (expectedSecret) {
      const authHeader = req.headers.authorization || "";
      const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const expectedBuf = Buffer.from(expectedSecret, "utf8");
      const providedBuf = Buffer.from(provided, "utf8");
      const matched =
        expectedBuf.length === providedBuf.length &&
        crypto.timingSafeEqual(expectedBuf, providedBuf);
      if (!matched) {
        res.status(401).json({ error: "Unauthorized cron trigger." });
        return;
      }
    }
    const result = await runAutopilotCycle({
      triggerMode: "autopilot",
      dryRun: false,
      forceBypassAntiSpam: false,
    });
    res.status(result.ok ? 200 : 500).json(result);
  });

  // Handle malformed JSON bodies cleanly
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && err.status === 400) {
      res.status(400).json({ error: "Format JSON permintaan tidak valid." });
      return;
    }
    next(err);
  });

  return app;
}
