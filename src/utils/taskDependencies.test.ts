import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeDependentSchedule,
  detectCrossDepartmentBottlenecks,
  formatDependencyBadge,
  recalculateDependentTasks,
  wouldCreateDependencyCycle,
} from "./taskDependencies";

describe("taskDependencies (MS Project scheduling)", () => {
  it("computes Finish-to-Start (FS) skipping weekends and Indonesian holidays", () => {
    // 2027-01-01 = Fri (Tahun Baru Masehi), 2027-01-04 = Mon, 2027-01-05 = Tue (Isra Mikraj)
    // Predecessor ends Fri 2027-01-08 -> FS starts Mon 2027-01-11, 5 workdays ends Fri 2027-01-15
    const result = computeDependentSchedule(
      { startDate: "2027-01-04", deadline: "2027-01-08" },
      "FS",
      5,
      "mon-fri",
      0
    );
    assert.deepEqual(result, {
      startDate: "2027-01-11",
      deadline: "2027-01-15",
    });

    // FS crossing 2027-01-01 (holiday) + weekend + 2027-01-05 (Isra Mikraj)
    const afterHoliday = computeDependentSchedule(
      { startDate: "2026-12-30", deadline: "2026-12-31" },
      "FS",
      3,
      "mon-fri",
      0
    );
    assert.deepEqual(afterHoliday, {
      startDate: "2027-01-04", // Mon (skips Fri Jan 1 holiday & Sat/Sun)
      deadline: "2027-01-07", // Thu (skips Tue Jan 5 Isra Mikraj)
    });
  });

  it("supports Start-to-Start (SS), Finish-to-Finish (FF), and Start-to-Finish (SF)", () => {
    // SS with +2 workdays lag from Mon 2027-01-11 -> starts Wed 2027-01-13
    const ss = computeDependentSchedule(
      { startDate: "2027-01-11", deadline: "2027-01-15" },
      "SS",
      3,
      "mon-fri",
      2
    );
    assert.deepEqual(ss, {
      startDate: "2027-01-13",
      deadline: "2027-01-15",
    });

    // FF with 0 lag ending Fri 2027-01-15, duration 3 -> Wed 2027-01-13..Fri 2027-01-15
    const ff = computeDependentSchedule(
      { startDate: "2027-01-06", deadline: "2027-01-15" },
      "FF",
      3,
      "mon-fri",
      0
    );
    assert.deepEqual(ff, {
      startDate: "2027-01-13",
      deadline: "2027-01-15",
    });

    // SF with 0 lag: finishes when predecessor starts (Mon 2027-01-11), duration 3 (skips weekend)
    const sf = computeDependentSchedule(
      { startDate: "2027-01-11", deadline: "2027-01-15" },
      "SF",
      3,
      "mon-fri",
      0
    );
    assert.deepEqual(sf, {
      startDate: "2027-01-07", // Thu, Fri (Jan 8), Mon (Jan 11) = 3 workdays
      deadline: "2027-01-11",
    });
  });

  it("supports negative lead days and MANUAL fallback", () => {
    // FS with -1 workday lead from Fri 2027-01-15 -> shift 1 + (-1) = 0 -> Fri 2027-01-15
    const lead = computeDependentSchedule(
      { startDate: "2027-01-11", deadline: "2027-01-15" },
      "FS",
      2,
      "mon-fri",
      -1
    );
    assert.deepEqual(lead, {
      startDate: "2027-01-15",
      deadline: "2027-01-18",
    });

    const manual = computeDependentSchedule(
      { startDate: "2027-01-11", deadline: "2027-01-15" },
      "MANUAL",
      2,
      "mon-fri",
      0
    );
    assert.deepEqual(manual, {
      startDate: "2027-01-11",
      deadline: "2027-01-15",
    });
  });

  it("detects self-reference and multi-hop dependency cycles", () => {
    const items = [
      { id: "A", dependencyType: "MANUAL" as const },
      { id: "B", dependencyType: "FS" as const, predecessorId: "A" },
      { id: "C", dependencyType: "FS" as const, predecessorId: "B" },
    ];
    assert.equal(wouldCreateDependencyCycle(items, "A", "A"), true);
    assert.equal(wouldCreateDependencyCycle(items, "A", "C"), true);
    assert.equal(wouldCreateDependencyCycle(items, "B", "C"), true);
    assert.equal(wouldCreateDependencyCycle(items, "C", "A"), false);
  });

  it("cascades recalculation across A -> B -> C and reverts orphaned items to MANUAL", () => {
    const items = [
      {
        id: "A",
        startDate: "2027-01-11",
        deadline: "2027-01-13", // Mon-Wed
        dependencyType: "MANUAL" as const,
      },
      {
        id: "B",
        startDate: "2027-01-06",
        deadline: "2027-01-07", // 2 workdays
        dependencyType: "FS" as const,
        predecessorId: "A",
        dependencyLagDays: 0,
      },
      {
        id: "C",
        startDate: "2027-01-04",
        deadline: "2027-01-04", // 1 workday
        dependencyType: "FS" as const,
        predecessorId: "B",
        dependencyLagDays: 0,
      },
      {
        id: "D",
        startDate: "2027-01-11",
        deadline: "2027-01-12",
        dependencyType: "FS" as const,
        predecessorId: "DELETED",
        dependencyLagDays: 2,
      },
    ];

    const out = recalculateDependentTasks(items, "mon-fri");
    assert.deepEqual(
      { s: out[1].startDate, d: out[1].deadline },
      { s: "2027-01-14", d: "2027-01-15" }
    );
    assert.deepEqual(
      { s: out[2].startDate, d: out[2].deadline },
      { s: "2027-01-18", d: "2027-01-18" }
    );
    assert.equal(out[3].dependencyType, "MANUAL");
    assert.equal(out[3].predecessorId, undefined);
    assert.equal(out[3].dependencyLagDays, 0);
  });

  it("formats dependency badges cleanly", () => {
    assert.equal(formatDependencyBadge("MANUAL", "#1", 0), null);
    assert.equal(formatDependencyBadge("FS", "#1", 0), "FS ← #1");
    assert.equal(formatDependencyBadge("SS", "#1", 2), "SS ← #1 (+2h)");
    assert.equal(formatDependencyBadge("FF", "OPS-01", -1), "FF ← OPS-01 (-1h)");
  });

  it("detects cross-department bottlenecks transitively and ignores completed or same-dept tasks", () => {
    const tasks = [
      {
        id: "ENG-01",
        title: "API Ready",
        department: "Engineering",
        pic: "Adi",
        startDate: "2027-01-04",
        deadline: "2027-01-08",
        baselineDeadline: "2027-01-06",
        progress: 40,
        status: "Overdue",
        dependencyType: "MANUAL" as const,
      },
      {
        id: "ENG-02",
        title: "QA Internal",
        department: "Engineering",
        pic: "Bina",
        startDate: "2027-01-11",
        deadline: "2027-01-12",
        progress: 0,
        status: "Not Started",
        dependencyType: "FS" as const,
        predecessorId: "ENG-01",
      },
      {
        id: "MKT-01",
        title: "Launch Campaign",
        department: "Marketing",
        pic: "Citra",
        startDate: "2027-01-13",
        deadline: "2027-01-18",
        progress: 0,
        status: "Not Started",
        dependencyType: "FS" as const,
        predecessorId: "ENG-02",
      },
      {
        id: "OPS-01",
        title: "Training Staff",
        department: "Operation",
        pic: "Deni",
        startDate: "2027-01-11",
        deadline: "2027-01-14",
        progress: 0,
        status: "Not Started",
        dependencyType: "FS" as const,
        predecessorId: "ENG-01",
      },
      {
        id: "DONE-01",
        title: "Completed Blocker",
        department: "Engineering",
        pic: "Eko",
        startDate: "2027-01-01",
        deadline: "2027-01-02",
        progress: 100,
        status: "Completed",
        dependencyType: "MANUAL" as const,
      },
    ];

    const bottlenecks = detectCrossDepartmentBottlenecks(tasks, "2027-01-11");
    assert.equal(bottlenecks.length, 1);
    assert.equal(bottlenecks[0].blockerTask.id, "ENG-01");
    assert.equal(bottlenecks[0].severity, "critical");
    assert.deepEqual(
      bottlenecks[0].impactedDepartments.sort(),
      ["Marketing", "Operation"]
    );
    assert.equal(bottlenecks[0].impactedTasks.length, 2);
  });
});
