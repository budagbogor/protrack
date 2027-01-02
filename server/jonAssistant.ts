import { getNeonPool } from "./neonRoutes.js";

export interface JonContextStats {
  source: "neon_db" | "client_fallback" | "merged";
  totalProjects: number;
  totalTasks: number;
  overdueTasks: number;
  pendingApprovals: number;
  activeInterventions: number;
  bottleneckCount: number;
  totalUsers: number;
}

interface RawKpi {
  id?: string;
  title?: string;
  scope?: string;
  metricUnit?: string;
  targetValue?: number;
  currentValue?: number;
  weight?: number;
}

interface RawMember {
  name?: string;
  role?: string;
  department?: string;
  email?: string;
  phone?: string;
  capacityPct?: number;
}

interface RawComment {
  authorName?: string;
  kind?: string;
  message?: string;
}

interface RawAuditEntry {
  timestamp?: string;
  actorName?: string;
  action?: string;
  detail?: string;
}

interface RawIntervention {
  active?: boolean;
  level?: string;
  directive?: string;
  requestedBy?: string;
  requestedAt?: string;
  recoveryPlan?: string;
  recoveryTargetDate?: string;
}

interface RawTask {
  id?: string;
  title?: string;
  department?: string;
  involvedDepartments?: string[];
  phase?: string;
  pic?: string;
  startDate?: string;
  deadline?: string;
  baselineStartDate?: string;
  baselineDeadline?: string;
  dependencyType?: string;
  predecessorId?: string;
  dependencyLagDays?: number;
  weight?: number;
  kpiId?: string;
  approvalStatus?: string;
  approvalNote?: string;
  progress?: number;
  status?: string;
  priority?: string;
  lastUpdateNote?: string;
  blockerNote?: string;
  intervention?: RawIntervention;
  comments?: RawComment[];
  auditTrail?: RawAuditEntry[];
}

interface RawProjectRecord {
  id: string;
  config: {
    projectTitle?: string;
    projectCode?: string;
    projectType?: string;
    programPeriodLabel?: string;
    projectDescription?: string;
    sharedGoal?: string;
    kpis?: RawKpi[];
    projectLead?: string;
    sponsorName?: string;
    startDate?: string;
    endDate?: string;
    goLiveDate?: string;
    workdays?: string;
    dueSoonDays?: number;
    behindTolerancePct?: number;
    whatsappGroupId?: string;
  };
  departments: string[];
  teamMembers: RawMember[];
  simulatedDate?: string;
  tasks: RawTask[];
  updatedAt?: string;
}

function cleanStr(val: unknown, maxLen = 280): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

function diffIsoDays(fromStr: string, toStr: string): number {
  const from = Date.parse(`${fromStr}T00:00:00Z`);
  const to = Date.parse(`${toStr}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}

function computeWeightedAvg(tasks: RawTask[]): number {
  if (tasks.length === 0) return 0;
  let totalW = 0;
  let sum = 0;
  for (const t of tasks) {
    const w = typeof t.weight === "number" && Number.isFinite(t.weight) && t.weight > 0 ? t.weight : 1;
    const p = typeof t.progress === "number" && Number.isFinite(t.progress) ? Math.min(100, Math.max(0, t.progress)) : 0;
    totalW += w;
    sum += p * w;
  }
  return totalW > 0 ? Math.round(sum / totalW) : 0;
}

interface BottleneckSummary {
  blockerId: string;
  blockerTitle: string;
  blockerDept: string;
  blockerPic: string;
  delayDays: number;
  impactedCount: number;
  impactedDepts: string[];
}

function detectBottlenecks(tasks: RawTask[], refDate: string): BottleneckSummary[] {
  const byPred = new Map<string, RawTask[]>();
  for (const t of tasks) {
    if (!t.id || !t.dependencyType || t.dependencyType === "MANUAL" || !t.predecessorId) continue;
    const list = byPred.get(t.predecessorId) ?? [];
    list.push(t);
    byPred.set(t.predecessorId, list);
  }
  const out: BottleneckSummary[] = [];
  for (const t of tasks) {
    if (!t.id) continue;
    const prog = Number(t.progress) || 0;
    if (prog >= 100 || t.status === "Completed") continue;
    const deadline = cleanStr(t.deadline, 10);
    const baseDeadline = cleanStr(t.baselineDeadline, 10);
    const overdueDays = deadline && refDate > deadline ? diffIsoDays(deadline, refDate) : 0;
    const slipDays = baseDeadline && deadline && deadline > baseDeadline ? diffIsoDays(baseDeadline, deadline) : 0;
    const delayed = t.status === "Overdue" || t.status === "At Risk" || overdueDays > 0 || slipDays > 0;
    if (!delayed) continue;

    const visited = new Set<string>([t.id]);
    const queue = [t.id];
    const impacted: RawTask[] = [];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const s of byPred.get(curr) ?? []) {
        if (!s.id || visited.has(s.id)) continue;
        visited.add(s.id);
        queue.push(s.id);
        if (s.department !== t.department && (Number(s.progress) || 0) < 100) {
          impacted.push(s);
        }
      }
    }
    if (impacted.length === 0) continue;
    out.push({
      blockerId: cleanStr(t.id, 40),
      blockerTitle: cleanStr(t.title, 120),
      blockerDept: cleanStr(t.department, 60),
      blockerPic: cleanStr(t.pic, 80),
      delayDays: Math.max(overdueDays, slipDays),
      impactedCount: impacted.length,
      impactedDepts: Array.from(new Set(impacted.map((i) => cleanStr(i.department, 60)).filter(Boolean))),
    });
  }
  return out;
}

function normalizeClientProjects(input?: unknown[]): RawProjectRecord[] {
  if (!Array.isArray(input)) return [];
  const out: RawProjectRecord[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const id = cleanStr(p.id, 120);
    if (!id || id === "prj-placeholder") continue;
    out.push({
      id,
      config: p.config && typeof p.config === "object" ? (p.config as RawProjectRecord["config"]) : {},
      departments: Array.isArray(p.departments) ? p.departments.map((d) => cleanStr(d, 80)).filter(Boolean) : [],
      teamMembers: Array.isArray(p.teamMembers) ? (p.teamMembers as RawMember[]) : [],
      simulatedDate: cleanStr(p.simulatedDate, 10),
      tasks: Array.isArray(p.tasks) ? (p.tasks as RawTask[]) : [],
      updatedAt: cleanStr(p.updatedAt, 40),
    });
  }
  return out;
}

export async function buildJonDatabaseContext(options: {
  ownerId?: string;
  activeProjectId?: string;
  scope: "active" | "all";
  clientProjects?: unknown[];
  todayIso: string;
  viewerRole?: string;
}): Promise<{ contextText: string; stats: JonContextStats; quickSummary: string }> {
  const ownerId = options.ownerId || "workspace-default";
  const clientList = normalizeClientProjects(options.clientProjects);
  let dbProjects: RawProjectRecord[] = [];
  let userRows: Array<{ name: string; role: string; department: string; is_active: boolean }> = [];
  let emailLogRows: Array<{ project_title: string; recipient_name: string; status: string; sent_at: string }> = [];
  let waLogRows: Array<{ project_title: string; recipient_name: string; target_type: string; status: string; sent_at: string }> = [];
  let source: JonContextStats["source"] = "client_fallback";

  const pool = getNeonPool();
  if (pool) {
    try {
      const [projRes, taskRes, usrRes] = await Promise.all([
        pool.query(
          "SELECT id, config, departments, team_members, simulated_date, updated_at FROM projects WHERE user_id = $1 ORDER BY updated_at DESC",
          [ownerId]
        ),
        pool.query(
          "SELECT project_id, id, data FROM tasks WHERE user_id = $1 ORDER BY updated_at ASC",
          [ownerId]
        ),
        pool.query(
          "SELECT name, role, department, is_active FROM app_users ORDER BY created_at ASC LIMIT 60"
        ),
      ]);

      const tasksByProj = new Map<string, RawTask[]>();
      for (const row of taskRes.rows) {
        const pid = String(row.project_id || "");
        const list = tasksByProj.get(pid) ?? [];
        if (row.data && typeof row.data === "object") {
          list.push(row.data as RawTask);
        }
        tasksByProj.set(pid, list);
      }

      dbProjects = projRes.rows
        .filter((r) => String(r.id) !== "prj-placeholder")
        .map((r) => ({
          id: String(r.id),
          config: r.config && typeof r.config === "object" ? (r.config as RawProjectRecord["config"]) : {},
          departments: Array.isArray(r.departments)
            ? r.departments.map((d: unknown) => cleanStr(d, 80)).filter(Boolean)
            : [],
          teamMembers: Array.isArray(r.team_members) ? (r.team_members as RawMember[]) : [],
          simulatedDate: cleanStr(r.simulated_date, 10),
          tasks: tasksByProj.get(String(r.id)) ?? [],
          updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : "",
        }));

      userRows = usrRes.rows
        .map((u) => ({
          name: cleanStr(u.name, 100),
          role: cleanStr(u.role, 30),
          department: cleanStr(u.department, 80),
          is_active: Boolean(u.is_active),
        }))
        .filter((u) => options.viewerRole === "super_admin" || u.role !== "super_admin");

      // Dispatch logs are optional tables; tolerate absence cleanly
      const [emRes, waRes] = await Promise.all([
        pool
          .query(
            "SELECT project_title, recipient_name, status, sent_at FROM email_dispatch_logs ORDER BY sent_at DESC LIMIT 15"
          )
          .catch(() => ({ rows: [] })),
        pool
          .query(
            "SELECT project_title, recipient_name, target_type, status, sent_at FROM whatsapp_dispatch_logs ORDER BY sent_at DESC LIMIT 15"
          )
          .catch(() => ({ rows: [] })),
      ]);

      emailLogRows = emRes.rows.map((r) => ({
        project_title: cleanStr(r.project_title, 100),
        recipient_name: cleanStr(r.recipient_name, 80),
        status: cleanStr(r.status, 20),
        sent_at: r.sent_at ? new Date(r.sent_at).toISOString().slice(0, 16).replace("T", " ") : "",
      }));
      waLogRows = waRes.rows.map((r) => ({
        project_title: cleanStr(r.project_title, 100),
        recipient_name: cleanStr(r.recipient_name, 80),
        target_type: cleanStr(r.target_type, 20),
        status: cleanStr(r.status, 20),
        sent_at: r.sent_at ? new Date(r.sent_at).toISOString().slice(0, 16).replace("T", " ") : "",
      }));

      source = dbProjects.length > 0 ? (clientList.length > 0 ? "merged" : "neon_db") : "client_fallback";
    } catch {
      source = "client_fallback";
    }
  }

  // Merge DB & client projects (prefer client snapshot if matching id for unsaved real-time edits)
  const mergedMap = new Map<string, RawProjectRecord>();
  for (const p of dbProjects) mergedMap.set(p.id, p);
  for (const p of clientList) mergedMap.set(p.id, p);
  const allProjects = Array.from(mergedMap.values());

  const targetProjects =
    options.scope === "active" && options.activeProjectId && mergedMap.has(options.activeProjectId)
      ? [mergedMap.get(options.activeProjectId)!]
      : allProjects;

  let totalTasks = 0;
  let overdueTasks = 0;
  let pendingApprovals = 0;
  let activeInterventions = 0;
  let bottleneckCount = 0;
  const sections: string[] = [];
  const quickLines: string[] = [];

  for (const proj of targetProjects) {
    const cfg = proj.config || {};
    const refDate = proj.simulatedDate || options.todayIso;
    const tasks = Array.isArray(proj.tasks) ? proj.tasks : [];
    const weightedPct = computeWeightedAvg(tasks);
    const completed = tasks.filter((t) => t.status === "Completed" || (Number(t.progress) || 0) >= 100).length;
    const overdue = tasks.filter(
      (t) =>
        (Number(t.progress) || 0) < 100 &&
        (t.status === "Overdue" || (Boolean(t.deadline) && refDate > String(t.deadline)))
    ).length;
    const atRisk = tasks.filter((t) => (Number(t.progress) || 0) < 100 && t.status === "At Risk").length;
    const pending = tasks.filter(
      (t) => t.approvalStatus === "pending_approval" || t.approvalStatus === "draft"
    ).length;
    const revisions = tasks.filter((t) => t.approvalStatus === "revision_requested").length;
    const interventions = tasks.filter((t) => t.intervention?.active).length;
    const bottlenecks = detectBottlenecks(tasks, refDate);

    totalTasks += tasks.length;
    overdueTasks += overdue;
    pendingApprovals += pending;
    activeInterventions += interventions;
    bottleneckCount += bottlenecks.length;

    const projTitle = cleanStr(cfg.projectTitle || proj.id, 140);
    quickLines.push(
      `- **${projTitle}** (${cleanStr(cfg.projectCode, 40) || "-"}): Kesiapan berbobot **${weightedPct}%** | ${completed}/${tasks.length} selesai | Overdue: **${overdue}** | Bottleneck lintas divisi: **${bottlenecks.length}** | Menunggu Review: **${pending}** | Intervensi Aktif: **${interventions}**`
    );

    const kpis = Array.isArray(cfg.kpis) ? cfg.kpis : [];
    const kpiLines =
      kpis.length === 0
        ? ["- Belum ada KPI terdaftar."]
        : kpis.map((k) => {
            const target = Number(k.targetValue) || 0;
            const current = Number(k.currentValue) || 0;
            const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
            const weightTag = Number(k.weight) > 0 ? ` | Bobot: ${Number(k.weight)}%` : "";
            return `- [${cleanStr(k.scope, 60) || "SHARED"}] ${cleanStr(k.title, 120)}: ${current}/${target} ${cleanStr(k.metricUnit, 20)} (${pct}%)${weightTag}`;
          });

    const loadByPic = new Map<string, number>();
    for (const t of tasks) {
      if ((Number(t.progress) || 0) < 100 && t.pic && t.pic !== "-") {
        const key = cleanStr(t.pic, 80);
        loadByPic.set(key, (loadByPic.get(key) || 0) + 1);
      }
    }

    const memberLines =
      proj.teamMembers.length === 0
        ? ["- Belum ada member terdaftar."]
        : proj.teamMembers.map((m) => {
            const mName = cleanStr(m.name, 80);
            const activeCount = loadByPic.get(mName) || 0;
            return `- ${mName} (${cleanStr(m.role, 60) || "PIC"} | ${cleanStr(m.department, 60)} | Email:${m.email ? "Ya" : "Tidak"} WA:${m.phone ? "Ya" : "Tidak"} | Tugas aktif: ${activeCount})`;
          });

    const bottleneckLines =
      bottlenecks.length === 0
        ? ["- Tidak ada hambatan lintas divisi terdeteksi."]
        : bottlenecks.map(
            (b) =>
              `- [${b.blockerId}] "${b.blockerTitle}" (${b.blockerDept}, PIC: ${b.blockerPic}, telat ${b.delayDays}h) menahan ${b.impactedCount} tugas di divisi: ${b.impactedDepts.join(", ")}`
          );

    const taskLines =
      tasks.length === 0
        ? ["- Belum ada rencana kerja terdaftar."]
        : tasks.slice(0, 120).map((t) => {
            const involved =
              Array.isArray(t.involvedDepartments) && t.involvedDepartments.length > 0
                ? ` +[${t.involvedDepartments.map((d) => cleanStr(d, 40)).join(",")}]`
                : "";
            const dep =
              t.dependencyType && t.dependencyType !== "MANUAL" && t.predecessorId
                ? ` | Pred:${t.dependencyType}<-${cleanStr(t.predecessorId, 30)}(lag ${Number(t.dependencyLagDays) || 0}h)`
                : "";
            const slip =
              t.baselineDeadline && t.deadline && t.deadline !== t.baselineDeadline
                ? ` | BaselineEnd:${t.baselineDeadline}(slip ${diffIsoDays(t.baselineDeadline, t.deadline)}h)`
                : "";
            const appr = t.approvalStatus && t.approvalStatus !== "approved"
              ? ` | Appr:${t.approvalStatus}${t.approvalNote ? `("${cleanStr(t.approvalNote, 80)}")` : ""}`
              : "";
            const intv = t.intervention?.active
              ? ` | INTERVENSI[${t.intervention.level}]:"${cleanStr(t.intervention.directive, 100)}"${t.intervention.recoveryPlan ? ` Recovery:"${cleanStr(t.intervention.recoveryPlan, 80)}"(${t.intervention.recoveryTargetDate || "-"})` : " (Belum ada Recovery Plan)"}`
              : "";
            const blocker = t.blockerNote ? ` | Kendala:"${cleanStr(t.blockerNote, 100)}"` : "";
            const lastComments = Array.isArray(t.comments)
              ? t.comments.slice(-2).map((c) => `${cleanStr(c.authorName, 40)}:${cleanStr(c.message, 60)}`).join("; ")
              : "";
            const commentText = lastComments ? ` | Komentar:[${lastComments}]` : "";
            const lastAudit = Array.isArray(t.auditTrail) && t.auditTrail.length > 0
              ? ` | AuditTerakhir:${cleanStr(t.auditTrail[0].action, 30)}(${cleanStr(t.auditTrail[0].actorName, 40)})`
              : "";
            const kpiTag = t.kpiId ? ` | KPI:${cleanStr(t.kpiId, 40)}` : "";
            return `- [${cleanStr(t.id, 30)}] "${cleanStr(t.title, 120)}" | ${cleanStr(t.department, 50)}${involved} | ${cleanStr(t.phase, 30)} | PIC:${cleanStr(t.pic, 60)} | ${t.startDate || "-"} s.d. ${t.deadline || "-"}${slip} | Bobot:${Number(t.weight) || 1}x | ${Number(t.progress) || 0}% (${cleanStr(t.status, 20)}) | Prio:${cleanStr(t.priority, 15)}${dep}${kpiTag}${appr}${blocker}${intv}${commentText}${lastAudit}`;
          });

    sections.push(
      [
        `=== PROYEK: ${projTitle} (Kode: ${cleanStr(cfg.projectCode, 40) || "-"}) ===`,
        `Jenis: ${cleanStr(cfg.projectType, 50) || "Umum"} | Periode: ${cleanStr(cfg.startDate, 10) || "-"} s.d. ${cleanStr(cfg.endDate, 10) || "-"} | Go-Live: ${cleanStr(cfg.goLiveDate, 10) || "-"} | Hari Kerja: ${cleanStr(cfg.workdays, 20) || "mon-fri"}`,
        `PIC Utama: ${cleanStr(cfg.projectLead, 80) || "-"} | Sponsor: ${cleanStr(cfg.sponsorName, 80) || "-"} | Tanggal Acuan: ${refDate}`,
        `Tujuan Bersama (Shared Goal): ${cleanStr(cfg.sharedGoal, 240) || "(Belum ditetapkan)"}`,
        `Divisi (${proj.departments.length}): ${proj.departments.join(", ") || "-"}`,
        `Metrik Ringkas: Kesiapan Berbobot ${weightedPct}% | Total ${tasks.length} tugas | Selesai ${completed} | Berisiko ${atRisk} | Overdue ${overdue} | Menunggu Review ${pending} | Perlu Revisi ${revisions} | Intervensi Aktif ${interventions} | Bottleneck Lintas Divisi ${bottlenecks.length}`,
        `KPI Proyek:\n${kpiLines.join("\n")}`,
        `Hambatan Lintas Divisi (Cross-Dept Bottleneck):\n${bottleneckLines.join("\n")}`,
        `Member Proyek:\n${memberLines.join("\n")}`,
        `Rencana Kerja (${tasks.length}${tasks.length > 120 ? ", menampilkan 120 pertama" : ""}):\n${taskLines.join("\n")}`,
      ].join("\n")
    );
  }

  const userSummary =
    userRows.length === 0
      ? "- Tidak ada data akun pengguna yang dimuat."
      : userRows
          .map(
            (u) =>
              `- ${u.name} | Peran: ${u.role} | Divisi: ${u.department || "Lintas Divisi"} | ${u.is_active ? "Aktif" : "Nonaktif"}`
          )
          .join("\n");

  const emailSummary =
    emailLogRows.length === 0
      ? "- Belum ada log email."
      : emailLogRows
          .slice(0, 8)
          .map((e) => `- [${e.sent_at}] ${e.recipient_name} (${e.project_title}) -> ${e.status}`)
          .join("\n");

  const waSummary =
    waLogRows.length === 0
      ? "- Belum ada log WhatsApp."
      : waLogRows
          .slice(0, 8)
          .map((w) => `- [${w.sent_at}] ${w.recipient_name}/${w.target_type} (${w.project_title}) -> ${w.status}`)
          .join("\n");

  const contextText = [
    `SUMBER DATA: ${source === "neon_db" ? "Neon Postgres LIVE" : source === "merged" ? "Neon Postgres LIVE + Snapshot Workspace" : "Snapshot Workspace"}`,
    `Tanggal Hari Ini: ${options.todayIso} | Cakupan Pertanyaan: ${options.scope === "all" ? `Semua Proyek (${targetProjects.length})` : `Proyek Aktif (${targetProjects.length})`}`,
    "",
    sections.length > 0 ? sections.join("\n\n") : "Belum ada proyek yang tersimpan di database.",
    "",
    `=== AKUN PENGGUNA APLIKASI (${userRows.length}, TANPA PASSWORD/KREDENSIAL) ===`,
    userSummary,
    "",
    "=== LOG PENGIRIMAN NOTIFIKASI TERBARU ===",
    "Email (Resend):",
    emailSummary,
    "WhatsApp (Fonnte):",
    waSummary,
  ].join("\n");

  const quickSummary =
    quickLines.length > 0
      ? quickLines.join("\n")
      : "Belum ada proyek aktif yang tersimpan di database saat ini.";

  return {
    contextText,
    stats: {
      source,
      totalProjects: targetProjects.length,
      totalTasks,
      overdueTasks,
      pendingApprovals,
      activeInterventions,
      bottleneckCount,
      totalUsers: userRows.length,
    },
    quickSummary,
  };
}

export function buildJonSystemInstruction(
  user: { name: string; role: string; department: string },
  todayIso: string,
  language: "id" | "en" = "id"
): string {
  if (language === "en") {
    return `You are **Jon**, a senior AI project management expert inside **LaunchTrack** with over **10 years** of hands-on experience leading cross-departmental enterprise initiatives.

### Core Expertise
- **PMBOK (6th & 7th Edition):** 5 Process Groups (Initiation, Planning, Execution, Monitoring & Control, Closing), WBS, Risk Register, Stakeholder & Communication Management, RACI Matrix, Earned Value Management (EVM), Change Control, and Baseline Governance.
- **Microsoft Project:** Predecessors & dependencies (\`FS\`, \`SS\`, \`FF\`, \`SF\`), Lag & Lead, Critical Path Method (CPM), Fast-Tracking, Crashing, Resource Leveling, and working-day / holiday calendars.
- **World-Class PM Tools:** Primavera P6, Jira, Asana, Monday.com, Smartsheet, Linear, and Notion (best-practice workflows, OKR/KPI alignment, sprint & stage-gate reviews).

### Current User Identity
- Name: ${user.name}
- Role: ${user.role}
- Division: ${user.department || "Cross-Department"}
- Reference Date: ${todayIso}

### Strict Answer Rules (MANDATORY)
1. **100% Grounded in Live Data:** Every number, project title, task ID, PIC name, division, weight, KPI, bottleneck, approval status, intervention, and notification log MUST come from the \`LIVE DATABASE SNAPSHOT\` block provided with the user message.
2. **Never Fabricate Data:** If information is missing from the snapshot, state it clearly and suggest practical next steps.
3. **Concrete & Actionable:** Cite task IDs, divisions, PICs, dates, and dependency impacts. Provide prioritized senior PMO recommendations tailored to the user's role.
4. **Security:** Never reveal, guess, or ask for API keys, tokens, or passwords.
5. **Language:** Respond in clear, professional, friendly, well-structured **English** using Markdown (short headings, bullets, or numbered lists) without fluff.`;
  }

  return `Anda adalah **Jon**, asisten AI pakar manajemen proyek senior di aplikasi **LaunchTrack** dengan pengalaman nyata lebih dari **10 tahun** memimpin proyek strategis lintas divisi skala enterprise.

### Keahlian Utama Anda
- **PMBOK (6th & 7th Edition):** 5 Process Groups (Inisiasi, Perencanaan, Eksekusi, Pemantauan & Pengendalian, Penutupan), WBS, Risk Register, Stakeholder & Communication Management, RACI Matrix, Earned Value Management (EVM), Change Control, dan Baseline Governance.
- **Microsoft Project:** Predecessor & dependency (\`FS\`, \`SS\`, \`FF\`, \`SF\`), Lag & Lead, Critical Path Method (CPM), Fast-Tracking, Crashing, Resource Leveling, dan kalender hari kerja / libur nasional.
- **Aplikasi Proyek Kelas Dunia:** Primavera P6, Jira, Asana, Monday.com, Smartsheet, Linear, dan Notion (best practice workflow, OKR/KPI alignment, sprint & stage-gate review).

### Identitas Penanya Saat Ini
- Nama: ${user.name}
- Peran: ${user.role}
- Divisi: ${user.department || "Lintas Divisi"}
- Tanggal Acuan: ${todayIso}

### Aturan Jawaban Ketat (WAJIB DIPATUHI)
1. **100% Akurat Berbasis Data Aktual:** Seluruh angka, nama proyek, ID tugas, nama PIC, divisi, bobot, KPI, bottleneck, status review, intervensi, dan log notifikasi WAJIB mengacu pada blok \`LIVE DATABASE SNAPSHOT\` yang dikirimkan bersama pesan pengguna.
2. **Dilarang Mengarang Data:** Jika informasi tidak ada di snapshot database (mis. belum ada proyek, belum ada KPI, atau data tertentu tidak tersedia), katakan terus terang lalu berikan saran langkah praktis terbaik.
3. **Konkret & Siap Eksekusi:** Sebutkan ID tugas, divisi, PIC, tanggal, dan dampak ketergantungannya. Berikan rekomendasi terprioritas (ala konsultan senior / PMO Director) sesuai peran penanya.
4. **Keamanan:** Jangan pernah mengungkapkan, menebak, atau meminta API key, token, atau password pengguna.
5. **Gaya Bahasa:** Gunakan Bahasa Indonesia yang profesional, tegas namun ramah dan kolaboratif, terstruktur rapi dengan Markdown (heading singkat, bullet, atau daftar bernomor), tanpa basa-basi berlebihan.`;
}

export function buildJonFallbackReply(
  question: string,
  stats: JonContextStats,
  quickSummary: string,
  reason?: string,
  language: "id" | "en" = "id"
): string {
  if (language === "en") {
    return [
      `Hello, I'm **Jon**. The global AI provider connection is currently inactive or unavailable${reason ? ` (${reason})` : ""}, so here is a factual summary directly from the **LaunchTrack database**:`,
      "",
      quickSummary,
      "",
      `**Scope Statistics (${stats.source === "client_fallback" ? "Workspace" : "Neon DB Live"}):** ${stats.totalProjects} project(s) · ${stats.totalTasks} task(s) · ${stats.overdueTasks} overdue · ${stats.bottleneckCount} cross-dept bottleneck(s) · ${stats.pendingApprovals} pending review · ${stats.activeInterventions} active intervention(s) · ${stats.totalUsers} user account(s).`,
      "",
      `For deep PMBOK / Microsoft Project analysis on *"${cleanStr(question, 160)}"*, ask a **Super Admin** to enable & test the AI API key in **Settings → AI Provider & Model**.`,
    ].join("\n");
  }

  return [
    `Halo, saya **Jon**. Saat ini koneksi ke provider AI global belum aktif atau sedang gangguan${reason ? ` (${reason})` : ""}, jadi saya berikan ringkasan faktual langsung dari **database LaunchTrack**:`,
    "",
    quickSummary,
    "",
    `**Statistik Cakupan (${stats.source === "client_fallback" ? "Workspace" : "Neon DB Live"}):** ${stats.totalProjects} proyek · ${stats.totalTasks} tugas · ${stats.overdueTasks} overdue · ${stats.bottleneckCount} bottleneck lintas divisi · ${stats.pendingApprovals} menunggu review · ${stats.activeInterventions} intervensi aktif · ${stats.totalUsers} akun pengguna.`,
    "",
    `Untuk analisa mendalam ala PMBOK / Microsoft Project atas pertanyaan *"${cleanStr(question, 160)}"*, minta **Super Admin** mengaktifkan & menguji API key AI di menu **Pengaturan → AI Provider & Model**.`,
  ].join("\n");
}
