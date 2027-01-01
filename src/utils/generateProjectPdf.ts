import type {
  ActionTask,
  ProjectConfig,
} from "../types/actionPlan";
import { STATUS_LABELS } from "../types/actionPlan";
import {
  computeDashboardMetrics,
  computeDiagnostics,
  computeProjectConclusion,
  countWorkdays,
  diffDays,
  formatDateIndo,
  getBaselineVarianceDays,
} from "./trackerAnalytics";

function safeText(input: unknown): string {
  return String(input ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u2248/g, "~")
    .replace(/\u2026/g, "...")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u00B7]/g, "|")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [37, 99, 235];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export interface ProjectPdfInput {
  config: ProjectConfig;
  departments: string[];
  tasks: ActionTask[];
  simulatedDate: string;
}

export async function generateProjectPdfReport({
  config,
  departments,
  tasks,
  simulatedDate,
}: ProjectPdfInput): Promise<string> {
  const { jsPDF } = await import("jspdf");
  const autoTableModule = await import("jspdf-autotable");
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 14;
  const contentW = pageW - margin * 2; // 182

  const metrics = computeDashboardMetrics(
    tasks,
    departments,
    "ALL",
    simulatedDate,
    config
  );
  const diagnostics = computeDiagnostics(tasks, simulatedDate, config);
  const conclusion = computeProjectConclusion(
    metrics,
    diagnostics,
    tasks,
    config,
    simulatedDate
  );

  const daysToGoLive = Math.max(0, diffDays(simulatedDate, config.goLiveDate));
  const remainingWorkdays = countWorkdays(
    simulatedDate,
    config.endDate,
    config.workdays
  );
  const variancePct = metrics.readinessPct - metrics.expectedPacePct;
  const generatedAt = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // =========================================================================
  // PAGE 1 — EXECUTIVE HEADER BANNER
  // =========================================================================
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageW, 38, "F");
  doc.setFillColor(37, 99, 235); // blue-600 accent strip
  doc.rect(0, 38, pageW, 2, "F");

  doc.setTextColor(148, 163, 184);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("LAUNCHTRACK  |  LAPORAN EKSEKUTIF PROYEK", margin, 11);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(safeText(config.projectTitle || "Proyek Aktif"), margin, 21, {
    maxWidth: contentW - 50,
  });

  doc.setTextColor(203, 213, 225);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    safeText(
      `Kode: ${config.projectCode}   |   Periode: ${formatDateIndo(config.startDate, true)} - ${formatDateIndo(config.endDate, true)}   |   Go-Live: ${formatDateIndo(config.goLiveDate, true)}`
    ),
    margin,
    29
  );
  doc.text(
    safeText(
      `PIC: ${config.projectLead || "-"}   |   Sponsor: ${config.sponsorName || "-"}   |   Tanggal Evaluasi: ${formatDateIndo(simulatedDate, true)}`
    ),
    margin,
    34.5
  );

  // Right status badge inside header
  const badgeLabel =
    variancePct >= 0
      ? "ON TRACK"
      : variancePct >= -15
      ? "PERLU PERHATIAN"
      : "RISIKO TINGGI";
  const badgeColor: [number, number, number] =
    variancePct >= 0
      ? [22, 163, 74]
      : variancePct >= -15
      ? [217, 119, 6]
      : [220, 38, 38];
  doc.setFillColor(...badgeColor);
  doc.roundedRect(pageW - margin - 40, 12, 40, 10, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text(badgeLabel, pageW - margin - 20, 18.2, { align: "center" });

  doc.setTextColor(148, 163, 184);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(safeText(`Dicetak: ${generatedAt}`), pageW - margin, 34.5, {
    align: "right",
  });

  y = 47;

  // =========================================================================
  // KPI SUMMARY CARDS (4 BOXES)
  // =========================================================================
  const cardGap = 4;
  const cardW = (contentW - cardGap * 3) / 4;
  const cardH = 22;

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    accent: [number, number, number];
  }> = [
    {
      label: "TINGKAT KESIAPAN",
      value: `${metrics.readinessPct}%`,
      sub: `Target: ${metrics.expectedPacePct}% (${variancePct >= 0 ? "+" : ""}${variancePct}%)`,
      accent: variancePct >= 0 ? [22, 163, 74] : variancePct >= -15 ? [217, 119, 6] : [220, 38, 38],
    },
    {
      label: "RENCANA SELESAI",
      value: `${metrics.completedCount} / ${metrics.totalTasks}`,
      sub: `${metrics.totalTasks > 0 ? Math.round((metrics.completedCount / metrics.totalTasks) * 100) : 0}% terealisasi`,
      accent: [22, 163, 74],
    },
    {
      label: "SISA WAKTU",
      value: `${daysToGoLive} Hari`,
      sub: `${remainingWorkdays} hari kerja tersisa`,
      accent: [37, 99, 235],
    },
    {
      label: "DEVIASI & RISIKO",
      value: `${metrics.atRiskCount + metrics.overdueCount}`,
      sub: `Berisiko: ${metrics.atRiskCount} | Terlambat: ${metrics.overdueCount}`,
      accent: metrics.atRiskCount + metrics.overdueCount > 0 ? [220, 38, 38] : [22, 163, 74],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, cardH, 2, 2, "FD");
    doc.setFillColor(...kpi.accent);
    doc.rect(x, y, cardW, 1.4, "F");

    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.text(kpi.label, x + 3, y + 5.5);

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(safeText(kpi.value), x + 3, y + 13);

    doc.setTextColor(...kpi.accent);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.text(safeText(kpi.sub), x + 3, y + 18.5);
  });

  y += cardH + 8;

  // =========================================================================
  // INFOGRAFIS 1 — DISTRIBUSI STATUS (100% STACKED BAR)
  // =========================================================================
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("1. Infografis Distribusi Status Rencana Kerja", margin, y);
  y += 4;

  const barH = 8;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentW, barH, 1.5, 1.5, "F");

  if (metrics.totalTasks > 0) {
    let curX = margin;
    metrics.statusDistribution.forEach((seg) => {
      if (seg.value <= 0) return;
      const segW = (seg.value / metrics.totalTasks) * contentW;
      const [r, g, b] = hexToRgb(seg.color);
      doc.setFillColor(r, g, b);
      doc.rect(curX, y, segW, barH, "F");
      if (segW >= 10) {
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text(
          `${Math.round((seg.value / metrics.totalTasks) * 100)}%`,
          curX + segW / 2,
          y + 5.2,
          { align: "center" }
        );
      }
      curX += segW;
    });
  } else {
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("Belum ada rencana kerja terdaftar.", margin + contentW / 2, y + 5.2, {
      align: "center",
    });
  }

  y += barH + 4;
  // Legend row
  let legX = margin;
  metrics.statusDistribution.forEach((seg) => {
    const [r, g, b] = hexToRgb(seg.color);
    doc.setFillColor(r, g, b);
    doc.rect(legX, y - 2.3, 2.5, 2.5, "F");
    doc.setTextColor(71, 85, 105);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    const label = safeText(`${STATUS_LABELS[seg.status]}: ${seg.value}`);
    doc.text(label, legX + 3.5, y);
    legX += doc.getTextWidth(label) + 9;
  });

  y += 9;

  // =========================================================================
  // INFOGRAFIS 2 — CAPAIAN PER DEPARTEMEN (HORIZONTAL BAR: AKTUAL VS TARGET)
  // =========================================================================
  ensureSpace(60);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("2. Infografis Capaian per Departemen (Aktual vs Target)", margin, y);
  y += 5;

  const deptRows = metrics.departmentStats.filter((d) => d.total > 0);
  if (deptRows.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.text("Belum ada data departemen dengan aktivitas.", margin, y + 4);
    y += 10;
  } else {
    const labelColW = 38;
    const valueColW = 28;
    const chartW = contentW - labelColW - valueColW;

    deptRows.forEach((d) => {
      ensureSpace(9);
      doc.setTextColor(30, 41, 59);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      doc.text(safeText(d.department), margin, y + 3.5, { maxWidth: labelColW - 2 });

      const barX = margin + labelColW;
      // Track
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(barX, y + 0.5, chartW, 4.2, 1, 1, "F");

      // Actual bar
      const fillColor: [number, number, number] =
        d.readinessPct >= d.expectedPct
          ? [22, 163, 74]
          : d.readinessPct >= d.expectedPct - 15
          ? [217, 119, 6]
          : [220, 38, 38];
      doc.setFillColor(...fillColor);
      const fillW = Math.max(0.8, (Math.min(100, d.readinessPct) / 100) * chartW);
      doc.roundedRect(barX, y + 0.5, fillW, 4.2, 1, 1, "F");

      // Target marker line
      const targetX = barX + (Math.min(100, d.expectedPct) / 100) * chartW;
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.line(targetX, y - 0.5, targetX, y + 5.7);
      doc.setLineWidth(0.2);

      // Value label
      doc.setTextColor(51, 65, 85);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.text(
        `${d.readinessPct}% / ${d.expectedPct}% (${d.completed}/${d.total})`,
        barX + chartW + 2,
        y + 3.5
      );

      y += 7.5;
    });

    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(6.8);
    doc.text(
      "Keterangan: Garis vertikal hitam menunjukkan target kesiapan pada tanggal evaluasi. Hijau = Sesuai/Melampaui target, Oranye = Sedikit tertinggal, Merah = Deviasi signifikan.",
      margin,
      y + 1.5
    );
    y += 8;
  }

  // =========================================================================
  // INFOGRAFIS 3 — PROGRES 5 FASE PROYEK
  // =========================================================================
  ensureSpace(46);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("3. Progres Siklus Proyek (5 Fase)", margin, y);
  y += 4.5;

  const phaseGap = 2.5;
  const phaseW = (contentW - phaseGap * 4) / 5;
  const phaseH = 21;

  metrics.phaseStats.forEach((ph, idx) => {
    const px = margin + idx * (phaseW + phaseGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(px, y, phaseW, phaseH, 1.5, 1.5, "FD");

    doc.setTextColor(148, 163, 184);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.text(`0${idx + 1}`, px + 2.5, y + 4.5);
    doc.text(`${ph.completed}/${ph.total}`, px + phaseW - 2.5, y + 4.5, {
      align: "right",
    });

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.text(safeText(ph.phase), px + 2.5, y + 9.2, { maxWidth: phaseW - 5 });

    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(`${ph.readinessPct}%`, px + 2.5, y + 15.2);

    // Mini bar
    doc.setFillColor(226, 232, 240);
    doc.rect(px + 2.5, y + 17.5, phaseW - 5, 1.8, "F");
    const pColor: [number, number, number] =
      ph.atRiskOrOverdue > 0
        ? [220, 38, 38]
        : ph.readinessPct === 100
        ? [22, 163, 74]
        : [37, 99, 235];
    doc.setFillColor(...pColor);
    doc.rect(px + 2.5, y + 17.5, ((phaseW - 5) * ph.readinessPct) / 100, 1.8, "F");
  });

  y += phaseH + 9;

  // =========================================================================
  // ANALISA EKSEKUTIF LENGKAP
  // =========================================================================
  ensureSpace(45);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("4. Analisa Lengkap & Temuan Kritis", margin, y);
  y += 5;

  const laggingDepts = [...metrics.departmentStats]
    .filter((d) => d.total > 0 && d.readinessPct < d.expectedPct)
    .sort((a, b) => a.readinessPct - b.readinessPct);
  const leadingDept = [...metrics.departmentStats]
    .filter((d) => d.total > 0)
    .sort((a, b) => b.readinessPct - a.readinessPct)[0];
  const bottleneckPhase = [...metrics.phaseStats]
    .filter((p) => p.total > 0 && p.atRiskOrOverdue > 0)
    .sort((a, b) => b.atRiskOrOverdue - a.atRiskOrOverdue)[0];

  const analysisBullets: string[] = [];
  if (metrics.totalTasks === 0) {
    analysisBullets.push(
      "Proyek belum memiliki rencana kerja terdaftar. Tambahkan rencana kerja atau impor file Excel (.xlsx) untuk mulai memantau kesiapan."
    );
  } else {
    analysisBullets.push(
      `Kesiapan keseluruhan berada di ${metrics.readinessPct}% dibandingkan target jadwal ${metrics.expectedPacePct}% (selisih ${variancePct >= 0 ? "+" : ""}${variancePct}%). Sisa waktu menuju Go-Live adalah ${daysToGoLive} hari kalender (${remainingWorkdays} hari kerja).`
    );
    if (leadingDept) {
      analysisBullets.push(
        `Departemen dengan capaian tertinggi: ${leadingDept.department} (${leadingDept.readinessPct}%, ${leadingDept.completed}/${leadingDept.total} rencana selesai).`
      );
    }
    if (laggingDepts.length > 0) {
      analysisBullets.push(
        `Departemen yang memerlukan percepatan: ${laggingDepts
          .slice(0, 3)
          .map((d) => `${d.department} (${d.readinessPct}% vs target ${d.expectedPct}%)`)
          .join(", ")}.`
      );
    }
    if (bottleneckPhase) {
      analysisBullets.push(
        `Titik hambatan (bottleneck) utama berada pada fase ${bottleneckPhase.phase} dengan ${bottleneckPhase.atRiskOrOverdue} rencana kerja berisiko/terlambat.`
      );
    }
    analysisBullets.push(
      `Ringkasan diagnostik jadwal: ${diagnostics.missedStart.length} tugas terlambat mulai, ${diagnostics.behindSchedule.length} tertinggal progres, ${diagnostics.dueSoonOrOverdue.length} mendekati/melewati tenggat, dan ${diagnostics.shouldBeDone.length} seharusnya sudah selesai.`
    );
  }

  if (conclusion.baselineSlipCount > 0) {
    analysisBullets.push(
      `Pergeseran baseline: ${conclusion.baselineSlipCount} aktivitas melewati baseline awal (pergeseran terbesar +${conclusion.maxSlipDays} hari).`
    );
  }
  if (conclusion.overloadedPics.length > 0) {
    analysisBullets.push(
      `Beban kerja PIC tinggi: ${conclusion.overloadedPics
        .slice(0, 3)
        .map((p) => `${p.pic} (${p.activeCount} tugas aktif)`)
        .join(", ")}.`
    );
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  const analysisLines = analysisBullets.flatMap((b) =>
    doc.splitTextToSize(safeText(`- ${b}`), contentW - 8)
  );
  const analysisBoxH = analysisLines.length * 4.4 + 6;
  ensureSpace(analysisBoxH + 4);
  doc.roundedRect(margin, y, contentW, analysisBoxH, 2, 2, "FD");
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  let ay = y + 5;
  analysisLines.forEach((line: string) => {
    doc.text(line, margin + 4, ay);
    ay += 4.4;
  });
  y += analysisBoxH + 7;

  // =========================================================================
  // REKOMENDASI TINDAK LANJUT
  // =========================================================================
  const recommendations: Array<{ priority: string; action: string }> = [];
  if (diagnostics.dueSoonOrOverdue.length > 0) {
    recommendations.push({
      priority: "SEGERA (24-48 JAM)",
      action: `Eskalasi dan selesaikan kendala pada ${diagnostics.dueSoonOrOverdue.length} rencana kerja yang mendekati atau melewati tenggat (${diagnostics.dueSoonOrOverdue
        .slice(0, 3)
        .map((t) => `${t.id} ${t.title}`)
        .join("; ")}).`,
    });
  }
  if (diagnostics.missedStart.length > 0) {
    recommendations.push({
      priority: "SEGERA (24-48 JAM)",
      action: `Lakukan kick-off ulang untuk ${diagnostics.missedStart.length} rencana kerja yang sudah melewati tanggal mulai namun belum memiliki progres.`,
    });
  }
  if (laggingDepts.length > 0) {
    recommendations.push({
      priority: "MINGGU INI",
      action: `Jadwalkan rapat penyelarasan lintas divisi bersama ${laggingDepts
        .slice(0, 2)
        .map((d) => d.department)
        .join(" & ")} untuk mengejar ketertinggalan progres dan realokasi sumber daya.`,
    });
  }
  if (bottleneckPhase) {
    recommendations.push({
      priority: "MINGGU INI",
      action: `Fokuskan tinjauan mingguan (weekly review) pada fase ${bottleneckPhase.phase} agar tidak menghambat transisi ke fase berikutnya menuju Go-Live.`,
    });
  }
  recommendations.push({
    priority: "BERKELANJUTAN",
    action:
      "Perbarui persentase realisasi, catatan kendala (blocker), dan ekspor laporan PDF/Excel secara berkala setiap akhir minggu sebagai arsip rapat pimpinan.",
  });

  ensureSpace(45);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("5. Rekomendasi Tindak Lanjut Prioritas", margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Prioritas", "Rekomendasi Aksi"]],
    body: recommendations.map((r) => [safeText(r.priority), safeText(r.action)]),
    styles: {
      fontSize: 8,
      cellPadding: 3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: "bold", textColor: [37, 99, 235] },
      1: { cellWidth: contentW - 38 },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 0) {
        const val = String(data.cell.raw || "");
        if (val.startsWith("SEGERA")) data.cell.styles.textColor = [220, 38, 38];
        else if (val.startsWith("MINGGU")) data.cell.styles.textColor = [217, 119, 6];
        else data.cell.styles.textColor = [22, 163, 74];
      }
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
  y += 9;

  // =========================================================================
  // LAMPIRAN: TABEL RENCANA KERJA LENGKAP
  // =========================================================================
  ensureSpace(35);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`6. Lampiran Daftar Rencana Kerja (${tasks.length} Item)`, margin, y);
  y += 4;

  if (tasks.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.text("Tidak ada rencana kerja yang tercatat pada proyek ini.", margin, y + 4);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["ID", "Rencana Kerja", "Fase", "Departemen", "PIC", "Jadwal", "Progres", "Status"]],
      body: tasks.map((t) => {
        const slip = getBaselineVarianceDays(t);
        const slipLabel = slip > 0 ? ` (+${slip}h)` : slip < 0 ? ` (${slip}h)` : "";
        return [
          safeText(t.id),
          safeText(t.title),
          safeText(t.phase),
          safeText(t.department),
          safeText(t.pic),
          safeText(`${formatDateIndo(t.startDate)} - ${formatDateIndo(t.deadline)}${slipLabel}`),
          `${t.progress}%`,
          safeText(STATUS_LABELS[t.status] || t.status),
        ];
      }),
      styles: {
        fontSize: 6.8,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 16, fontStyle: "bold" },
        1: { cellWidth: 46 },
        2: { cellWidth: 22 },
        3: { cellWidth: 22 },
        4: { cellWidth: 20 },
        5: { cellWidth: 26 },
        6: { cellWidth: 12, halign: "right" },
        7: { cellWidth: 18 },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 7) {
          const v = String(data.cell.raw || "");
          if (v.includes("Selesai")) data.cell.styles.textColor = [22, 163, 74];
          else if (v.includes("Terlambat")) data.cell.styles.textColor = [220, 38, 38];
          else if (v.includes("Berisiko")) data.cell.styles.textColor = [217, 119, 6];
        }
      },
    });
  }

  // Add page numbers & footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 11, pageW - margin, pageH - 11);
    doc.setTextColor(148, 163, 184);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(
      safeText(`LaunchTrack | ${config.projectTitle} (${config.projectCode})`),
      margin,
      pageH - 7
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, pageW - margin, pageH - 7, {
      align: "right",
    });
  }

  const slug = slugify(config.projectTitle || config.projectCode || "proyek") || "proyek";
  const fileName = `launchtrack-laporan-${slug}.pdf`;
  doc.save(fileName);
  return fileName;
}
