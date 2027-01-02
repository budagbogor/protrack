import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addDaysToDate,
  addMonthsToDate,
  buildGanttHeaderSegments,
  buildProjectMonthSpans,
  clampDateToRange,
  computeDashboardMetrics,
  computeDiagnostics,
  computeKpiOverview,
  computeKpiProgressPct,
  countWorkdays,
  diffDays,
  exportTasksToCSV,
  formatDateIndo,
  generateDeptPrefix,
  generateProjectCode,
  generateUniqueTaskId,
  getEffectiveTaskFlag,
  getEffectiveTaskStatus,
  getExpectedProgress,
  isValidIsoDate,
  normalizeTask,
} from "./trackerAnalytics.ts";
import {
  ALL_TEAM_DEPARTMENT,
  ActionTask,
  DEFAULT_PROJECT_CONFIG,
  isTaskRelatedToDepartment,
} from "../types/actionPlan.ts";

function makeTask(overrides: Partial<ActionTask> = {}): ActionTask {
  return normalizeTask({
    id: "OPR-01",
    title: "Tes Rencana Kerja",
    department: "Operation",
    phase: "Eksekusi",
    pic: "Budi",
    startDate: "2027-01-01",
    deadline: "2027-01-31",
    progress: 50,
    status: "In Progress",
    priority: "Tinggi",
    lastUpdateNote: "Berjalan lancar",
    ...overrides,
  });
}

describe("trackerAnalytics date helpers", () => {
  it("validates ISO dates accurately", () => {
    assert.equal(isValidIsoDate("2027-02-28"), true);
    assert.equal(isValidIsoDate("2027-02-29"), false);
    assert.equal(isValidIsoDate("2028-02-29"), true);
    assert.equal(isValidIsoDate("invalid"), false);
    assert.equal(isValidIsoDate("2027-13-01"), false);
  });

  it("computes date differences and arithmetic accurately", () => {
    assert.equal(diffDays("2027-01-01", "2027-01-31"), 30);
    assert.equal(addDaysToDate("2027-01-31", 1), "2027-02-01");
    assert.equal(addMonthsToDate("2027-01-31", 1), "2027-02-28");
    assert.equal(addMonthsToDate("2027-01-01", 12), "2028-01-01");
    assert.equal(clampDateToRange("2026-12-01", "2027-01-01", "2027-03-31"), "2027-01-01");
    assert.equal(clampDateToRange("2027-05-01", "2027-01-01", "2027-03-31"), "2027-03-31");
  });

  it("counts workdays in O(1) across short and multi-year spans", () => {
    // 2027-01-04 (Mon) to 2027-01-10 (Sun) = 5 mon-fri, 6 mon-sat, 7 all-days
    assert.equal(countWorkdays("2027-01-04", "2027-01-10", "mon-fri"), 5);
    assert.equal(countWorkdays("2027-01-04", "2027-01-10", "mon-sat"), 6);
    assert.equal(countWorkdays("2027-01-04", "2027-01-10", "all-days"), 7);
    assert.equal(countWorkdays("2027-01-10", "2027-01-04", "mon-fri"), 0);
    // Multi-year span (2027-01-01 to 2029-12-31)
    assert.ok(countWorkdays("2027-01-01", "2029-12-31", "mon-fri") > 750);
  });

  it("formats Indonesian dates cleanly", () => {
    assert.equal(formatDateIndo("2027-02-15"), "15 Feb");
    assert.equal(formatDateIndo("2027-02-15", true), "15 Feb 2027");
  });
});

describe("trackerAnalytics timeline & normalization", () => {
  it("switches Gantt headers between monthly and quarterly automatically", () => {
    const shortSpans = buildProjectMonthSpans("2027-01-01", "2027-03-31");
    assert.equal(shortSpans.length, 3);

    const shortHeaders = buildGanttHeaderSegments("2027-01-01", "2027-03-31");
    assert.equal(shortHeaders.length, 3);
    assert.equal(shortHeaders[0].label, "Januari 2027");

    const multiYearHeaders = buildGanttHeaderSegments("2027-01-01", "2028-12-31");
    assert.equal(multiYearHeaders.length, 8);
    assert.equal(multiYearHeaders[0].label, "Q1 '27");
  });

  it("normalizes invalid task fields safely", () => {
    const task = normalizeTask({
      id: "  ABC-1  ",
      progress: 140,
      status: "Invalid" as ActionTask["status"],
      priority: "Super" as ActionTask["priority"],
      phase: "Unknown" as ActionTask["phase"],
      startDate: "2027-03-10",
      deadline: "2027-03-01",
    });
    assert.equal(task.id, "ABC-1");
    assert.equal(task.progress, 100);
    assert.equal(task.status, "Completed");
    assert.equal(task.priority, "Sedang");
    assert.equal(task.phase, "Eksekusi");
    assert.equal(task.startDate, "2027-03-01");
    assert.equal(task.deadline, "2027-03-10");
  });

  it("generates unique task IDs even after deletions", () => {
    assert.equal(generateDeptPrefix("Supply Chain"), "SC");
    assert.equal(generateDeptPrefix("Human Capital"), "HC");
    assert.equal(generateDeptPrefix("Operation"), "OPE");
    const existing = [makeTask({ id: "OPE-01" }), makeTask({ id: "OPE-03" })];
    // length is 2 -> candidate OPE-03 collides -> should skip to OPE-04
    assert.equal(generateUniqueTaskId("Operation", existing), "OPE-04");
  });

  it("generates unique project codes across workspaces", () => {
    const existing = [
      {
        id: "p1",
        createdAt: "",
        updatedAt: "",
        config: { ...DEFAULT_PROJECT_CONFIG, projectCode: "PRJ-2027-01" },
        departments: ["Operation"],
        tasks: [],
        simulatedDate: "2027-01-01",
      },
      {
        id: "p2",
        createdAt: "",
        updatedAt: "",
        config: { ...DEFAULT_PROJECT_CONFIG, projectCode: "PRJ-2027-03" },
        departments: ["Operation"],
        tasks: [],
        simulatedDate: "2027-01-01",
      },
    ];
    assert.equal(generateProjectCode(existing, 2027), "PRJ-2027-04");
  });
});

describe("trackerAnalytics diagnostics, metrics & CSV security", () => {
  it("computes expected progress and diagnostic buckets accurately", () => {
    const missed = makeTask({
      id: "T-1",
      startDate: "2027-01-10",
      deadline: "2027-02-20",
      progress: 0,
      status: "Not Started",
    });
    const overdue = makeTask({
      id: "T-2",
      startDate: "2027-01-01",
      deadline: "2027-02-10",
      progress: 40,
      status: "Overdue",
    });
    const behind = makeTask({
      id: "T-3",
      startDate: "2027-01-01",
      deadline: "2027-03-01",
      progress: 10,
      status: "In Progress",
    });
    const done = makeTask({
      id: "T-4",
      progress: 100,
      status: "Completed",
    });

    assert.equal(getExpectedProgress(overdue, "2027-02-15"), 100);
    assert.equal(getExpectedProgress(missed, "2027-01-05"), 0);

    const diag = computeDiagnostics(
      [missed, overdue, behind, done],
      "2027-02-15",
      DEFAULT_PROJECT_CONFIG
    );
    assert.deepEqual(diag.missedStart.map((t) => t.id), ["T-1"]);
    assert.deepEqual(diag.shouldBeDone.map((t) => t.id), ["T-2"]);
    assert.deepEqual(diag.dueSoonOrOverdue.map((t) => t.id), ["T-2"]);
    assert.ok(diag.behindSchedule.some((t) => t.id === "T-3"));
  });

  it("computes dashboard metrics for ALL scope", () => {
    const tasks = [
      makeTask({ id: "A", department: "Operation", phase: "Inisiasi", progress: 100, status: "Completed" }),
      makeTask({ id: "B", department: "Engineering", phase: "Eksekusi", progress: 50, status: "In Progress" }),
    ];
    const metrics = computeDashboardMetrics(
      tasks,
      ["Operation", "Engineering"],
      "ALL",
      "2027-01-15",
      DEFAULT_PROJECT_CONFIG
    );
    assert.equal(metrics.totalTasks, 2);
    assert.equal(metrics.completedCount, 1);
    assert.equal(metrics.readinessPct, 75);
    assert.equal(metrics.phaseStats.length, 5);
  });

  it("protects CSV export against formula injection", () => {
    const malicious = makeTask({
      title: "=HYPERLINK(\"http://evil.example\",\"click\")",
      lastUpdateNote: "+cmd|' /C calc'!A0",
    });
    const csv = exportTasksToCSV([malicious]);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("'=HYPERLINK"));
    assert.ok(csv.includes("'+cmd"));
  });

  it("handles All Team and involvedDepartments without double-counting departmentStats", () => {
    const collab = normalizeTask({
      id: "MKT-01",
      title: "Review Bersama",
      department: "Marketing",
      involvedDepartments: ["Marketing", "Engineering", "Engineering", "Operation", ALL_TEAM_DEPARTMENT],
      phase: "Eksekusi",
      pic: "Budi",
      startDate: "2027-01-04",
      deadline: "2027-01-08",
      progress: 50,
    });
    assert.deepEqual(collab.involvedDepartments, ["Engineering", "Operation"]);

    const allTeam = makeTask({
      id: "AT-01",
      title: "Kick-off Bersama",
      department: ALL_TEAM_DEPARTMENT,
      involvedDepartments: ["Marketing"],
      progress: 100,
      status: "Completed",
    });
    assert.equal(allTeam.involvedDepartments, undefined);

    assert.equal(isTaskRelatedToDepartment(collab, "Marketing"), true);
    assert.equal(isTaskRelatedToDepartment(collab, "Engineering"), true);
    assert.equal(isTaskRelatedToDepartment(collab, "Human Capital"), false);
    assert.equal(isTaskRelatedToDepartment(allTeam, "Human Capital"), true);

    const metrics = computeDashboardMetrics(
      [collab, allTeam],
      ["Marketing", "Engineering", "Operation"],
      "Engineering",
      "2027-01-06"
    );
    assert.equal(metrics.totalTasks, 2); // Both visible under Engineering scope

    const engStat = metrics.departmentStats.find((d) => d.department === "Engineering");
    const mktStat = metrics.departmentStats.find((d) => d.department === "Marketing");
    const atStat = metrics.departmentStats.find((d) => d.department === ALL_TEAM_DEPARTMENT);
    assert.equal(engStat?.total, 0); // Lead-only count prevents double-counting
    assert.equal(mktStat?.total, 1);
    assert.equal(atStat?.total, 1);
  });

  it("supports weighted progress, KPI overview, and governance metadata normalization", () => {
    const heavy = makeTask({
      id: "OPR-10",
      department: "Operation",
      progress: 100,
      weight: 3,
      kpiId: "kpi-shared-1",
      approvalStatus: "pending_approval",
      intervention: {
        active: true,
        level: "red_flag",
        directive: "Percepat minggu ini",
        requestedBy: "Leader",
        requestedAt: "2027-01-05 09:00",
      },
      auditTrail: [
        {
          id: "aud-1",
          timestamp: "2027-01-05 09:00",
          actorName: "Leader",
          action: "Intervensi",
          detail: "Red flag dikirim",
        },
      ],
    });
    const light = makeTask({
      id: "OPR-11",
      department: "Operation",
      progress: 0,
      weight: 1,
      kpiId: "kpi-shared-1",
      approvalStatus: "invalid" as ActionTask["approvalStatus"],
    });

    assert.equal(heavy.approvalStatus, "pending_approval");
    assert.equal(heavy.intervention?.level, "red_flag");
    assert.equal(heavy.auditTrail?.length, 1);
    assert.equal(light.approvalStatus, "approved");

    const metrics = computeDashboardMetrics([heavy, light], ["Operation"], "ALL", "2027-01-05");
    // (100*3 + 0*1) / 4 = 75%
    assert.equal(metrics.readinessPct, 75);

    const kpis = [
      { id: "kpi-shared-1", title: "Kesiapan Go-Live", scope: "SHARED", metricUnit: "%", targetValue: 100, currentValue: 80 },
      { id: "kpi-mkt-1", title: "Leads", scope: "Marketing", metricUnit: "leads", targetValue: 200, currentValue: 50 },
    ];
    assert.equal(computeKpiProgressPct(kpis[0]), 80);
    assert.equal(computeKpiProgressPct(kpis[1]), 25);

    const overview = computeKpiOverview(kpis, [heavy, light]);
    assert.equal(overview.sharedAvgPct, 80);
    assert.equal(overview.departmentAvgPct, 25);
    assert.equal(overview.linkedTaskCountByKpi["kpi-shared-1"], 2);
  });

  it("supports multiple KPI Bersama (3+) simultaneously with accurate average and task counts", () => {
    const taskA = normalizeTask({ id: "OPS-1", department: "Operation", kpiId: "shared-1" });
    const taskB = normalizeTask({ id: "MKT-1", department: "Marketing", kpiId: "shared-2" });
    const taskC = normalizeTask({ id: "ENG-1", department: "Engineering", kpiId: "shared-2" });
    const taskD = normalizeTask({ id: "HC-1", department: "Human Capital", kpiId: "shared-3" });

    const multiKpis = [
      { id: "shared-1", title: "Kesiapan Operasional", scope: "SHARED", metricUnit: "%", targetValue: 100, currentValue: 80 },
      { id: "shared-2", title: "Akuisisi Pelanggan Awal", scope: "SHARED", metricUnit: "user", targetValue: 200, currentValue: 100 },
      { id: "shared-3", title: "Kepatuhan SLA Go-Live", scope: "SHARED", metricUnit: "%", targetValue: 100, currentValue: 100 },
      { id: "dept-1", title: "Stok SKU Awal", scope: "Supply Chain", metricUnit: "SKU", targetValue: 50, currentValue: 25 },
    ];

    const overview = computeKpiOverview(multiKpis, [taskA, taskB, taskC, taskD]);
    assert.equal(overview.sharedKpis.length, 3);
    assert.equal(overview.departmentKpis.length, 1);
    // (80 + 50 + 100) / 3 = 76.67 -> 77
    assert.equal(overview.sharedAvgPct, 77);
    assert.equal(overview.departmentAvgPct, 50);
    assert.equal(overview.linkedTaskCountByKpi["shared-1"], 1);
    assert.equal(overview.linkedTaskCountByKpi["shared-2"], 2);
    assert.equal(overview.linkedTaskCountByKpi["shared-3"], 1);
  });

  it("computes weighted KPI average when KPI weights (%) are provided", () => {
    const weightedKpis = [
      { id: "w-1", title: "Peningkatan Unit Entry", scope: "SHARED" as const, metricUnit: "unit", targetValue: 2000000, currentValue: 1000000, weight: 60 },
      { id: "w-2", title: "Peningkatan Sales", scope: "SHARED" as const, metricUnit: "Rp", targetValue: 2000000000, currentValue: 2000000000, weight: 40 },
      { id: "wd-1", title: "KPI Divisi A", scope: "Operation", metricUnit: "%", targetValue: 100, currentValue: 50, weight: 30 },
      { id: "wd-2", title: "KPI Divisi B", scope: "Marketing", metricUnit: "%", targetValue: 100, currentValue: 100, weight: 70 },
    ];

    const overview = computeKpiOverview(weightedKpis, []);
    // Shared: (50 * 60 + 100 * 40) / 100 = 70 (unweighted would be 75)
    assert.equal(overview.sharedTotalWeight, 100);
    assert.equal(overview.sharedAvgPct, 70);
    // Department: (50 * 30 + 100 * 70) / 100 = 85
    assert.equal(overview.departmentTotalWeight, 100);
    assert.equal(overview.departmentAvgPct, 85);
  });

  it("keeps start-today tasks as Not Started and marks them At Risk only after start date passes", () => {
    const startTodayTask = makeTask({
      id: "MAR-01",
      department: "Marketing",
      startDate: "2027-01-02",
      deadline: "2027-01-16",
      progress: 0,
      status: "Not Started",
    });

    // On start date: NOT At Risk yet, informational blue flag
    assert.equal(getEffectiveTaskStatus(startTodayTask, "2027-01-02"), "Not Started");
    assert.deepEqual(getEffectiveTaskFlag(startTodayTask, "2027-01-02"), {
      label: "Mulai Hari Ini",
      tone: "blue",
    });
    const diagToday = computeDiagnostics([startTodayTask], "2027-01-02", DEFAULT_PROJECT_CONFIG);
    assert.equal(diagToday.missedStart.length, 0);
    const metricsToday = computeDashboardMetrics(
      [startTodayTask],
      ["Marketing"],
      "ALL",
      "2027-01-02",
      DEFAULT_PROJECT_CONFIG
    );
    assert.equal(metricsToday.atRiskCount, 0);
    assert.equal(metricsToday.notStartedCount, 1);

    // Next day with 0% progress: now missed start -> At Risk, red flag
    assert.equal(getEffectiveTaskStatus(startTodayTask, "2027-01-03"), "At Risk");
    assert.deepEqual(getEffectiveTaskFlag(startTodayTask, "2027-01-03"), {
      label: "Telat Mulai 1h",
      tone: "red",
    });
    const diagNextDay = computeDiagnostics([startTodayTask], "2027-01-03", DEFAULT_PROJECT_CONFIG);
    assert.equal(diagNextDay.missedStart.length, 1);
    const metricsNextDay = computeDashboardMetrics(
      [startTodayTask],
      ["Marketing"],
      "ALL",
      "2027-01-03",
      DEFAULT_PROJECT_CONFIG
    );
    assert.equal(metricsNextDay.atRiskCount, 1);
    assert.equal(metricsNextDay.notStartedCount, 0);
  });
});
