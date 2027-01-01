import type { ActionTask } from "../types/actionPlan";
import { normalizeTask } from "./trackerAnalytics";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
}

export async function exportTasksToExcel(
  tasks: ActionTask[],
  projectTitle: string,
  projectCode: string
): Promise<string> {
  const writeXlsxFile = (await import("write-excel-file/browser")).default;

  const headerStyle = {
    fontWeight: "bold" as const,
    color: "#FFFFFF",
    backgroundColor: "#1E293B",
    alignVertical: "center" as const,
  };

  const columns = [
    { width: 12 }, // ID
    { width: 34 }, // Nama Rencana Kerja
    { width: 22 }, // Fase Proyek
    { width: 18 }, // Departemen
    { width: 18 }, // PIC
    { width: 14 }, // Mulai
    { width: 14 }, // Target Selesai
    { width: 14 }, // Realisasi (%)
    { width: 16 }, // Status
    { width: 12 }, // Prioritas
    { width: 32 }, // Catatan Terkini
    { width: 28 }, // Kendala / Blocker
  ];

  const headerRow = [
    { value: "ID", ...headerStyle },
    { value: "Nama Rencana Kerja", ...headerStyle },
    { value: "Fase Proyek", ...headerStyle },
    { value: "Departemen", ...headerStyle },
    { value: "PIC", ...headerStyle },
    { value: "Mulai", ...headerStyle },
    { value: "Target Selesai", ...headerStyle },
    { value: "Realisasi (%)", ...headerStyle, align: "right" as const },
    { value: "Status", ...headerStyle },
    { value: "Prioritas", ...headerStyle },
    { value: "Catatan Terkini", ...headerStyle },
    { value: "Kendala / Blocker", ...headerStyle },
  ];

  const dataRows = tasks.map((t, idx) => {
    const bg = idx % 2 === 1 ? "#F8FAFC" : undefined;
    const cell = (value: string | number, extra: Record<string, unknown> = {}) => ({
      value,
      backgroundColor: bg,
      wrap: true,
      alignVertical: "top" as const,
      ...extra,
    });
    return [
      cell(t.id),
      cell(t.title),
      cell(t.phase),
      cell(t.department),
      cell(t.pic),
      cell(t.startDate),
      cell(t.deadline),
      cell(t.progress, { align: "right" as const }),
      cell(t.status),
      cell(t.priority),
      cell(t.lastUpdateNote || ""),
      cell(t.blockerNote || ""),
    ];
  });

  const slug = slugify(projectTitle || projectCode || "proyek") || "proyek";
  const fileName = `launchtrack-${slug}.xlsx`;

  await writeXlsxFile([headerRow, ...dataRows] as any, {
    sheet: "Rencana Kerja",
    columns,
  }).toFile(fileName);

  return fileName;
}

export async function importTasksFromExcel(file: File): Promise<{
  tasks: ActionTask[];
  departments: string[];
}> {
  const readXlsxFile = (await import("read-excel-file/browser")).default;
  const result = await readXlsxFile(file);
  const rows: unknown[][] = Array.isArray(result) && result.length > 0 && "data" in (result[0] as object)
    ? ((result[0] as { data: unknown[][] }).data ?? [])
    : (result as unknown as unknown[][]);
  if (!Array.isArray(rows) || rows.length < 2) {
    throw new Error("File Excel kosong atau tidak memiliki baris data.");
  }

  const headerRow = rows[0].map((v) => String(v ?? "").trim().toLowerCase());
  const colIdx = (candidates: string[], fallback: number): number => {
    const found = headerRow.findIndex((h) => candidates.some((c) => h.includes(c)));
    return found >= 0 ? found : fallback;
  };

  const iId = colIdx(["id"], 0);
  const iTitle = colIdx(["nama rencana", "title", "judul", "aktivitas"], 1);
  const iPhase = colIdx(["fase", "phase"], 2);
  const iDept = colIdx(["departemen", "divisi", "department"], 3);
  const iPic = colIdx(["pic", "penanggung"], 4);
  const iStart = colIdx(["mulai", "start"], 5);
  const iEnd = colIdx(["selesai", "deadline", "target"], 6);
  const iProg = colIdx(["realisasi", "progres", "progress"], 7);
  const iStatus = colIdx(["status"], 8);
  const iPrio = colIdx(["prioritas", "priority"], 9);
  const iNote = colIdx(["catatan", "note"], 10);
  const iBlocker = colIdx(["kendala", "blocker"], 11);

  const toDateStr = (val: unknown): string | undefined => {
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      return val.toISOString().slice(0, 10);
    }
    const s = String(val ?? "").trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return undefined;
  };

  const tasks: ActionTask[] = [];
  const deptSet = new Set<string>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((c) => c === null || c === undefined || String(c).trim() === "")) {
      continue;
    }
    const title = String(row[iTitle] ?? "").trim();
    if (!title) continue;
    const dept = String(row[iDept] ?? "Operation").trim() || "Operation";
    deptSet.add(dept);

    const rawProg = Number(row[iProg]);
    tasks.push(
      normalizeTask({
        id: String(row[iId] ?? `TSK-${r}`).trim(),
        title,
        phase: String(row[iPhase] ?? "Eksekusi").trim() as ActionTask["phase"],
        department: dept,
        pic: String(row[iPic] ?? "-").trim(),
        startDate: toDateStr(row[iStart]),
        deadline: toDateStr(row[iEnd]),
        progress: Number.isFinite(rawProg) ? rawProg : 0,
        status: String(row[iStatus] ?? "Not Started").trim() as ActionTask["status"],
        priority: String(row[iPrio] ?? "Sedang").trim() as ActionTask["priority"],
        lastUpdateNote: String(row[iNote] ?? "").trim(),
        blockerNote: String(row[iBlocker] ?? "").trim() || undefined,
      })
    );
  }

  return {
    tasks,
    departments: Array.from(deptSet),
  };
}
