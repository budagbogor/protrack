import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildJonDatabaseContext,
  buildJonFallbackReply,
  buildJonSystemInstruction,
} from "../../server/jonAssistant";

describe("jonAssistant", () => {
  it("builds accurate grounded context with weighted readiness, KPIs, bottlenecks, and zero secrets", async () => {
    const clientProjects = [
      {
        id: "prj-test-1",
        config: {
          projectTitle: "Peluncuran Cabang Bandung",
          projectCode: "PRJ-BDG-01",
          projectLead: "Rina",
          sponsorName: "Direksi",
          sharedGoal: "Buka cabang tepat waktu dengan 300 member awal",
          startDate: "2027-01-01",
          endDate: "2027-03-31",
          goLiveDate: "2027-04-01",
          workdays: "mon-fri",
          kpis: [
            {
              id: "kpi-1",
              title: "Member Awal",
              scope: "SHARED",
              metricUnit: "member",
              targetValue: 300,
              currentValue: 150,
            },
          ],
        },
        departments: ["Engineering", "Marketing"],
        teamMembers: [
          {
            name: "Adi",
            role: "Lead Eng",
            department: "Engineering",
            email: "adi@example.com",
            phone: "62812345678",
          },
        ],
        simulatedDate: "2027-01-12",
        tasks: [
          {
            id: "ENG-01",
            title: "Setup Server Kasir",
            department: "Engineering",
            phase: "Eksekusi",
            pic: "Adi",
            startDate: "2027-01-04",
            deadline: "2027-01-08",
            baselineDeadline: "2027-01-06",
            progress: 50,
            status: "Overdue",
            priority: "Kritis",
            weight: 3,
            kpiId: "kpi-1",
            approvalStatus: "approved",
            intervention: {
              active: true,
              level: "red_flag",
              directive: "Prioritaskan selesai minggu ini",
            },
          },
          {
            id: "MKT-01",
            title: "Grand Opening Ads",
            department: "Marketing",
            involvedDepartments: ["Engineering"],
            phase: "Eksekusi",
            pic: "Budi",
            startDate: "2027-01-11",
            deadline: "2027-01-15",
            progress: 0,
            status: "Not Started",
            priority: "Tinggi",
            weight: 1,
            dependencyType: "FS",
            predecessorId: "ENG-01",
            approvalStatus: "pending_approval",
          },
        ],
      },
    ];

    const res = await buildJonDatabaseContext({
      activeProjectId: "prj-test-1",
      scope: "active",
      clientProjects,
      todayIso: "2027-01-12",
    });

    assert.equal(res.stats.totalProjects, 1);
    assert.equal(res.stats.totalTasks, 2);
    assert.equal(res.stats.overdueTasks, 1);
    assert.equal(res.stats.pendingApprovals, 1);
    assert.equal(res.stats.activeInterventions, 1);
    assert.equal(res.stats.bottleneckCount, 1);

    // Weighted avg: (50*3 + 0*1) / 4 = 38%
    assert.ok(res.contextText.includes("Kesiapan Berbobot 38%"));
    assert.ok(res.contextText.includes("Peluncuran Cabang Bandung"));
    assert.ok(res.contextText.includes("Member Awal: 150/300 member (50%)"));
    assert.ok(res.contextText.includes("menahan 1 tugas di divisi: Marketing"));
    assert.ok(res.contextText.includes("INTERVENSI[red_flag]"));
    assert.ok(!res.contextText.includes("password_hash"));
    assert.ok(!res.contextText.includes("RESEND_API_KEY"));
    assert.ok(!res.contextText.includes("GEMINI_API_KEY"));
  });

  it("includes Jon persona with 10+ years expertise, PMBOK, and MS Project", () => {
    const sys = buildJonSystemInstruction(
      { name: "Rina", role: "admin", department: "PMO" },
      "2027-01-12"
    );
    assert.ok(sys.includes("Jon"));
    assert.ok(sys.includes("10 tahun"));
    assert.ok(sys.includes("PMBOK"));
    assert.ok(sys.includes("Microsoft Project"));
    assert.ok(sys.includes("Rina"));
  });

  it("generates a deterministic fallback reply from live stats", () => {
    const reply = buildJonFallbackReply(
      "Status proyek?",
      {
        source: "neon_db",
        totalProjects: 2,
        totalTasks: 10,
        overdueTasks: 3,
        pendingApprovals: 1,
        activeInterventions: 2,
        bottleneckCount: 1,
        totalUsers: 4,
      },
      "- **Proyek A**: Kesiapan berbobot **60%**",
      "API Key AI belum diatur"
    );
    assert.ok(reply.includes("Jon"));
    assert.ok(reply.includes("2 proyek"));
    assert.ok(reply.includes("3 overdue"));
    assert.ok(reply.includes("1 bottleneck"));
  });

  it("supports English system instruction and fallback reply when language is 'en'", () => {
    const sysEn = buildJonSystemInstruction(
      { name: "Rina", role: "admin", department: "PMO" },
      "2027-01-12",
      "en"
    );
    assert.ok(sysEn.includes("10 years"));
    assert.ok(sysEn.includes("English"));

    const replyEn = buildJonFallbackReply(
      "Project status?",
      {
        source: "neon_db",
        totalProjects: 2,
        totalTasks: 10,
        overdueTasks: 3,
        pendingApprovals: 1,
        activeInterventions: 2,
        bottleneckCount: 1,
        totalUsers: 4,
      },
      "- **Project A**: Weighted readiness **60%**",
      "AI API key missing",
      "en"
    );
    assert.ok(replyEn.includes("Hello, I'm **Jon**"));
    assert.ok(replyEn.includes("2 project(s)"));
    assert.ok(replyEn.includes("1 cross-dept bottleneck(s)"));
  });
});
