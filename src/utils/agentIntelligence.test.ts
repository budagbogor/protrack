import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeWorkloadAndReallocation,
  computeEscalationLevel,
  computeGoLiveForecast,
  type IntelligenceTaskInput,
} from "../../server/agentIntelligence";

const makeTask = (overrides: Partial<IntelligenceTaskInput>): IntelligenceTaskInput => ({
  id: "TSK-01",
  title: "Tugas Contoh",
  department: "Operation",
  phase: "Eksekusi",
  pic: "Budi",
  startDate: "2027-01-01",
  deadline: "2027-01-20",
  progress: 50,
  status: "In Progress",
  priority: "Sedang",
  ...overrides,
});

describe("agentIntelligence", () => {
  it("computes on-track Go-Live forecast when tasks are progressing well", () => {
    const tasks = [
      makeTask({ id: "T1", startDate: "2027-01-01", deadline: "2027-01-10", progress: 100, status: "Completed" }),
      makeTask({ id: "T2", startDate: "2027-01-01", deadline: "2027-01-31", progress: 60, status: "In Progress" }),
    ];
    const forecast = computeGoLiveForecast(tasks, "2027-01-15", { goLiveDate: "2027-02-01" });
    assert.equal(forecast.riskLevel, "Tepat Waktu");
    assert.equal(forecast.estimatedDelayDays, 0);
    assert.equal(forecast.overdueCount, 0);
  });

  it("forecasts critical Go-Live slip when multiple tasks are overdue", () => {
    const tasks = [
      makeTask({ id: "T1", startDate: "2027-01-01", deadline: "2027-01-05", progress: 10, status: "Overdue" }),
      makeTask({ id: "T2", startDate: "2027-01-01", deadline: "2027-01-08", progress: 20, status: "Overdue" }),
    ];
    const forecast = computeGoLiveForecast(tasks, "2027-01-15", { goLiveDate: "2027-01-30" });
    assert.equal(forecast.riskLevel, "Kritis Mundur");
    assert.equal(forecast.overdueCount, 2);
    assert.ok(forecast.estimatedDelayDays >= 7);
    assert.ok(forecast.projectedGoLiveDate > "2027-01-30");
  });

  it("detects overloaded member and suggests reallocation to same-department peer", () => {
    const members = [
      { name: "Ani", department: "Operation", role: "Lead", capacityPct: 100 },
      { name: "Dimas", department: "Operation", role: "Staff", capacityPct: 100 },
      { name: "Rina", department: "Marketing", role: "Staff", capacityPct: 100 },
    ];
    const tasks = [
      makeTask({ id: "T1", pic: "Ani", department: "Operation", progress: 80, priority: "Kritis" }),
      makeTask({ id: "T2", pic: "Ani", department: "Operation", progress: 60, priority: "Tinggi" }),
      makeTask({ id: "T3", pic: "Ani", department: "Operation", progress: 10, priority: "Sedang" }),
      makeTask({ id: "T4", pic: "Ani", department: "Operation", progress: 0, status: "Not Started", priority: "Sedang" }),
      makeTask({ id: "T5", pic: "Dimas", department: "Operation", progress: 50, priority: "Rendah" }),
    ];
    const result = analyzeWorkloadAndReallocation(tasks, members);
    assert.equal(result.overloadedMembers.length, 1);
    assert.equal(result.overloadedMembers[0].name, "Ani");
    assert.ok(result.reallocationSuggestions.length >= 1);
    assert.equal(result.reallocationSuggestions[0].fromPic, "Ani");
    assert.equal(result.reallocationSuggestions[0].toPic, "Dimas");
    assert.equal(result.reallocationSuggestions[0].taskId, "T4");
  });

  it("classifies escalation levels L1, L2, and L3 accurately", () => {
    assert.equal(
      computeEscalationLevel({
        isOverdue: false,
        isDueSoon: true,
        stagnantDays: 1,
        reminderCount: 0,
        baselineSlipDays: 0,
        hasBlocker: false,
      }),
      1
    );
    assert.equal(
      computeEscalationLevel({
        isOverdue: false,
        isDueSoon: false,
        stagnantDays: 5,
        reminderCount: 0,
        baselineSlipDays: 0,
        hasBlocker: false,
      }),
      2
    );
    assert.equal(
      computeEscalationLevel({
        isOverdue: true,
        isDueSoon: false,
        stagnantDays: 6,
        reminderCount: 1,
        baselineSlipDays: 2,
        hasBlocker: true,
      }),
      3
    );
  });
});
