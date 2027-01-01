import type { TaskDependencyType, WorkdaysMode } from "../types/actionPlan";
import {
  addWorkdaysSkippingHolidays,
  countWorkdaysExcludingHolidays,
  prevWorkingDaySkippingHolidays,
  shiftWorkdaysSkippingHolidays,
  subtractWorkdaysSkippingHolidays,
} from "./idHolidays";

export interface ScheduleWindow {
  startDate: string;
  deadline: string;
}

export interface DependencyNode {
  id: string;
  startDate: string;
  deadline: string;
  dependencyType?: TaskDependencyType;
  predecessorId?: string;
  dependencyLagDays?: number;
}

export function normalizeDependencyType(value: unknown): TaskDependencyType {
  if (
    value === "FS" ||
    value === "SS" ||
    value === "FF" ||
    value === "SF" ||
    value === "MANUAL"
  ) {
    return value;
  }
  return "MANUAL";
}

export function normalizeLagDays(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-365, Math.min(365, Math.round(num)));
}

/**
 * Menghitung jadwal mulai & target selesai berdasarkan tipe ketergantungan Microsoft Project:
 * - FS (Finish-to-Start): mulai hari kerja berikutnya setelah pendahulu selesai (+ lag)
 * - SS (Start-to-Start): mulai bersamaan dengan mulainya pendahulu (+ lag)
 * - FF (Finish-to-Finish): selesai bersamaan dengan selesainya pendahulu (+ lag)
 * - SF (Start-to-Finish): selesai saat pendahulu mulai berjalan (+ lag)
 * - MANUAL: mengembalikan jadwal pendahulu sebagai fallback tanpa perubahan khusus
 */
export function computeDependentSchedule(
  predecessor: ScheduleWindow,
  type: TaskDependencyType,
  durationWorkdays: number,
  workdaysMode: WorkdaysMode,
  lagDays = 0
): ScheduleWindow {
  const safeDuration = Math.max(1, Math.min(3650, Math.round(durationWorkdays) || 1));
  const lag = normalizeLagDays(lagDays);

  if (type === "FS") {
    const startDate = shiftWorkdaysSkippingHolidays(
      predecessor.deadline,
      1 + lag,
      workdaysMode
    );
    const deadline = addWorkdaysSkippingHolidays(startDate, safeDuration, workdaysMode);
    return { startDate, deadline };
  }

  if (type === "SS") {
    const startDate = shiftWorkdaysSkippingHolidays(
      predecessor.startDate,
      lag,
      workdaysMode
    );
    const deadline = addWorkdaysSkippingHolidays(startDate, safeDuration, workdaysMode);
    return { startDate, deadline };
  }

  if (type === "FF") {
    const deadline =
      lag === 0
        ? prevWorkingDaySkippingHolidays(predecessor.deadline, workdaysMode)
        : shiftWorkdaysSkippingHolidays(predecessor.deadline, lag, workdaysMode);
    const startDate = subtractWorkdaysSkippingHolidays(
      deadline,
      safeDuration,
      workdaysMode
    );
    return { startDate, deadline };
  }

  if (type === "SF") {
    const deadline =
      lag === 0
        ? prevWorkingDaySkippingHolidays(predecessor.startDate, workdaysMode)
        : shiftWorkdaysSkippingHolidays(predecessor.startDate, lag, workdaysMode);
    const startDate = subtractWorkdaysSkippingHolidays(
      deadline,
      safeDuration,
      workdaysMode
    );
    return { startDate, deadline };
  }

  return { startDate: predecessor.startDate, deadline: predecessor.deadline };
}

/**
 * Memeriksa apakah menghubungkan `taskId` -> `candidatePredecessorId`
 * akan menciptakan ketergantungan melingkar (cycle) atau self-reference.
 */
export function wouldCreateDependencyCycle<
  T extends Pick<DependencyNode, "id" | "predecessorId" | "dependencyType">
>(items: T[], taskId: string, candidatePredecessorId: string): boolean {
  if (!taskId || !candidatePredecessorId) return false;
  if (taskId === candidatePredecessorId) return true;

  const byId = new Map<string, T>();
  for (const item of items) {
    byId.set(item.id, item);
  }

  const visited = new Set<string>();
  let cursorId: string | undefined = candidatePredecessorId;
  while (cursorId) {
    if (cursorId === taskId) return true;
    if (visited.has(cursorId)) return true;
    visited.add(cursorId);
    const node = byId.get(cursorId);
    if (!node || !node.dependencyType || node.dependencyType === "MANUAL") {
      break;
    }
    cursorId = node.predecessorId;
  }
  return false;
}

/**
 * Menghitung ulang seluruh tugas dependen secara berjenjang (cascade) hingga konvergen.
 * Jika pendahulu sudah dihapus atau terjadi siklus, tugas otomatis kembali ke MANUAL.
 */
export function recalculateDependentTasks<T extends DependencyNode>(
  items: T[],
  workdaysMode: WorkdaysMode
): T[] {
  if (items.length === 0) return items;

  const durations = new Map<string, number>();
  const working: T[] = items.map((item) => {
    const dur = Math.max(
      1,
      countWorkdaysExcludingHolidays(item.startDate, item.deadline, workdaysMode)
    );
    durations.set(item.id, dur);
    return { ...item };
  });

  const byId = new Map<string, T>();
  for (const item of working) {
    byId.set(item.id, item);
  }

  // Bersihkan referensi yang hilang atau membentuk siklus
  for (const item of working) {
    const type = normalizeDependencyType(item.dependencyType);
    if (type === "MANUAL" || !item.predecessorId) {
      if (type === "MANUAL" && (item.predecessorId || item.dependencyLagDays)) {
        item.dependencyType = "MANUAL";
        item.predecessorId = undefined;
        item.dependencyLagDays = 0;
      }
      continue;
    }
    if (!byId.has(item.predecessorId) || wouldCreateDependencyCycle(working, item.id, item.predecessorId)) {
      item.dependencyType = "MANUAL";
      item.predecessorId = undefined;
      item.dependencyLagDays = 0;
    }
  }

  // Relaksasi terbatas hingga konvergen untuk rantai A -> B -> C
  const maxPasses = Math.max(1, working.length);
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    for (const item of working) {
      const type = normalizeDependencyType(item.dependencyType);
      if (type === "MANUAL" || !item.predecessorId) continue;
      const pred = byId.get(item.predecessorId);
      if (!pred) continue;

      const dur = durations.get(item.id) ?? 1;
      const lag = normalizeLagDays(item.dependencyLagDays);
      const next = computeDependentSchedule(pred, type, dur, workdaysMode, lag);

      if (next.startDate !== item.startDate || next.deadline !== item.deadline) {
        item.startDate = next.startDate;
        item.deadline = next.deadline;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return working;
}

export function formatDependencyBadge(
  type?: TaskDependencyType,
  predecessorLabel?: string,
  lagDays = 0
): string | null {
  if (!type || type === "MANUAL" || !predecessorLabel) return null;
  const lag = normalizeLagDays(lagDays);
  const lagText = lag === 0 ? "" : lag > 0 ? ` (+${lag}h)` : ` (${lag}h)`;
  return `${type} ← ${predecessorLabel}${lagText}`;
}
