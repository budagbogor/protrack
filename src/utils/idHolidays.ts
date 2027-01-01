import type { WorkdaysMode } from "../types/actionPlan";
import { addDaysToDate, isValidIsoDate, parseDateUTC } from "./trackerAnalytics";

export interface HolidayItem {
  date: string; // YYYY-MM-DD
  name: string;
}

/**
 * Daftar Hari Libur Nasional Indonesia (referensi 2026–2028).
 * Digunakan untuk menghitung otomatis target selesai berbasis hari kerja.
 */
export const INDONESIA_HOLIDAYS: Record<string, string> = {
  // 2026
  "2026-01-01": "Tahun Baru Masehi",
  "2026-01-16": "Isra Mikraj",
  "2026-02-17": "Tahun Baru Imlek",
  "2026-03-19": "Hari Suci Nyepi",
  "2026-03-21": "Idul Fitri 1447 H",
  "2026-03-22": "Idul Fitri 1447 H",
  "2026-04-03": "Wafat Yesus Kristus",
  "2026-04-05": "Kebangkitan Yesus Kristus",
  "2026-05-01": "Hari Buruh Internasional",
  "2026-05-14": "Kenaikan Yesus Kristus",
  "2026-05-27": "Idul Adha 1447 H",
  "2026-05-31": "Hari Raya Waisak",
  "2026-06-01": "Hari Lahir Pancasila",
  "2026-06-16": "Tahun Baru Islam 1448 H",
  "2026-08-17": "Hari Kemerdekaan RI",
  "2026-08-25": "Maulid Nabi Muhammad SAW",
  "2026-12-25": "Hari Raya Natal",

  // 2027
  "2027-01-01": "Tahun Baru Masehi",
  "2027-01-05": "Isra Mikraj",
  "2027-02-06": "Tahun Baru Imlek",
  "2027-03-08": "Hari Suci Nyepi",
  "2027-03-10": "Idul Fitri 1448 H",
  "2027-03-11": "Idul Fitri 1448 H",
  "2027-03-26": "Wafat Yesus Kristus",
  "2027-03-28": "Kebangkitan Yesus Kristus",
  "2027-05-01": "Hari Buruh Internasional",
  "2027-05-06": "Kenaikan Yesus Kristus",
  "2027-05-17": "Idul Adha 1448 H",
  "2027-05-20": "Hari Raya Waisak",
  "2027-06-01": "Hari Lahir Pancasila",
  "2027-06-06": "Tahun Baru Islam 1449 H",
  "2027-08-15": "Maulid Nabi Muhammad SAW",
  "2027-08-17": "Hari Kemerdekaan RI",
  "2027-12-25": "Hari Raya Natal",

  // 2028
  "2028-01-01": "Tahun Baru Masehi",
  "2028-01-26": "Tahun Baru Imlek",
  "2028-02-27": "Idul Fitri 1449 H",
  "2028-02-28": "Idul Fitri 1449 H",
  "2028-03-26": "Hari Suci Nyepi",
  "2028-04-14": "Wafat Yesus Kristus",
  "2028-05-01": "Hari Buruh Internasional",
  "2028-05-05": "Idul Adha 1450 H",
  "2028-05-09": "Hari Raya Waisak",
  "2028-05-25": "Kenaikan Yesus Kristus",
  "2028-06-01": "Hari Lahir Pancasila",
  "2028-08-17": "Hari Kemerdekaan RI",
  "2028-12-25": "Hari Raya Natal",
};

export function getHolidayName(dateStr: string): string | null {
  return INDONESIA_HOLIDAYS[dateStr] ?? null;
}

export function isNonWorkingDay(dateStr: string, mode: WorkdaysMode): boolean {
  if (!isValidIsoDate(dateStr)) return false;
  if (mode === "all-days") return false;
  const day = new Date(parseDateUTC(dateStr)).getUTCDay(); // 0=Sun, 6=Sat
  if (day === 0) return true;
  if (mode === "mon-fri" && day === 6) return true;
  if (INDONESIA_HOLIDAYS[dateStr]) return true;
  return false;
}

/**
 * Menghitung tanggal target selesai inklusif dari `startDate` selama `durationDays` hari kerja,
 * melewati akhir pekan (sesuai mode kerja proyek) dan hari libur nasional.
 */
export function addWorkdaysSkippingHolidays(
  startDate: string,
  durationDays: number,
  mode: WorkdaysMode
): string {
  if (!isValidIsoDate(startDate)) return startDate;
  const targetCount = Math.max(1, Math.min(3650, Math.round(durationDays)));
  if (mode === "all-days") {
    return addDaysToDate(startDate, targetCount - 1);
  }

  let cursor = startDate;
  let counted = 0;
  let safety = 0;
  while (counted < targetCount && safety < 5000) {
    if (!isNonWorkingDay(cursor, mode)) {
      counted++;
      if (counted === targetCount) {
        return cursor;
      }
    }
    cursor = addDaysToDate(cursor, 1);
    safety++;
  }
  return cursor;
}

/**
 * Menghitung jumlah hari kerja inklusif antara `startDate` dan `endDate`,
 * tidak termasuk akhir pekan dan hari libur nasional.
 */
export function countWorkdaysExcludingHolidays(
  startDate: string,
  endDate: string,
  mode: WorkdaysMode
): number {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || startDate > endDate) {
    return 0;
  }
  let cursor = startDate;
  let count = 0;
  let safety = 0;
  while (cursor <= endDate && safety < 5000) {
    if (!isNonWorkingDay(cursor, mode)) {
      count++;
    }
    cursor = addDaysToDate(cursor, 1);
    safety++;
  }
  return count;
}

export function nextWorkingDaySkippingHolidays(
  dateStr: string,
  mode: WorkdaysMode
): string {
  if (!isValidIsoDate(dateStr) || mode === "all-days") return dateStr;
  let cursor = dateStr;
  let safety = 0;
  while (isNonWorkingDay(cursor, mode) && safety < 5000) {
    cursor = addDaysToDate(cursor, 1);
    safety++;
  }
  return cursor;
}

export function prevWorkingDaySkippingHolidays(
  dateStr: string,
  mode: WorkdaysMode
): string {
  if (!isValidIsoDate(dateStr) || mode === "all-days") return dateStr;
  let cursor = dateStr;
  let safety = 0;
  while (isNonWorkingDay(cursor, mode) && safety < 5000) {
    cursor = addDaysToDate(cursor, -1);
    safety++;
  }
  return cursor;
}

/**
 * Menggeser tanggal maju (`deltaWorkdays > 0`) atau mundur (`deltaWorkdays < 0`)
 * sejumlah hari kerja melewati akhir pekan dan hari libur nasional.
 * Jika `deltaWorkdays === 0`, tanggal disesuaikan ke hari kerja terdekat (maju).
 */
export function shiftWorkdaysSkippingHolidays(
  dateStr: string,
  deltaWorkdays: number,
  mode: WorkdaysMode
): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  const delta = Math.round(deltaWorkdays);
  if (mode === "all-days") {
    return addDaysToDate(dateStr, delta);
  }
  if (delta === 0) {
    return nextWorkingDaySkippingHolidays(dateStr, mode);
  }
  const step = delta > 0 ? 1 : -1;
  const target = Math.min(3650, Math.abs(delta));
  let cursor = dateStr;
  let moved = 0;
  let safety = 0;
  while (moved < target && safety < 5000) {
    cursor = addDaysToDate(cursor, step);
    if (!isNonWorkingDay(cursor, mode)) {
      moved++;
    }
    safety++;
  }
  return cursor;
}

/**
 * Kebalikan inklusif dari `addWorkdaysSkippingHolidays`: menghitung tanggal mulai
 * agar rentang mencakup tepat `durationDays` hari kerja dan berakhir pada `endDate`.
 */
export function subtractWorkdaysSkippingHolidays(
  endDate: string,
  durationDays: number,
  mode: WorkdaysMode
): string {
  if (!isValidIsoDate(endDate)) return endDate;
  const targetCount = Math.max(1, Math.min(3650, Math.round(durationDays)));
  if (mode === "all-days") {
    return addDaysToDate(endDate, -(targetCount - 1));
  }

  let cursor = endDate;
  let counted = 0;
  let safety = 0;
  while (counted < targetCount && safety < 5000) {
    if (!isNonWorkingDay(cursor, mode)) {
      counted++;
      if (counted === targetCount) {
        return cursor;
      }
    }
    cursor = addDaysToDate(cursor, -1);
    safety++;
  }
  return cursor;
}

export function getHolidaysInRange(
  startDate: string,
  endDate: string,
  mode: WorkdaysMode
): HolidayItem[] {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || startDate > endDate) {
    return [];
  }
  if (mode === "all-days") return [];
  const items: HolidayItem[] = [];
  let cursor = startDate;
  let safety = 0;
  while (cursor <= endDate && safety < 5000) {
    const name = INDONESIA_HOLIDAYS[cursor];
    if (name) {
      const day = new Date(parseDateUTC(cursor)).getUTCDay();
      const isWeekend = day === 0 || (mode === "mon-fri" && day === 6);
      if (!isWeekend) {
        items.push({ date: cursor, name });
      }
    }
    cursor = addDaysToDate(cursor, 1);
    safety++;
  }
  return items;
}
