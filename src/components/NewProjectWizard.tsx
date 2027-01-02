import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  FolderPlus,
  Layers,
  Link2,
  ListTodo,
  Pencil,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  ALL_TEAM_DEPARTMENT,
  ActionTask,
  DEFAULT_DEPARTMENTS,
  DEFAULT_PROJECT_CONFIG,
  DEPENDENCY_TYPE_DESCRIPTIONS,
  DEPENDENCY_TYPE_LABELS,
  DEPENDENCY_TYPE_OPTIONS,
  PMBOK_PHASES,
  PRIORITY_OPTIONS,
  PmbokPhase,
  ProjectConfig,
  ProjectKpi,
  ProjectWorkspace,
  TaskDependencyType,
  TaskPriority,
  WORKDAYS_LABELS,
  WorkdaysMode,
  getTodayIsoDate,
} from "../types/actionPlan";
import {
  addDaysToDate,
  addMonthsToDate,
  computeKpiProgressPct,
  countWorkdays,
  diffDays,
  formatDateIndo,
  generateProjectCode,
  generateUniqueTaskId,
} from "../utils/trackerAnalytics";
import { useLanguage } from "../i18n/LanguageContext";
import { sanitizeNumericTyping } from "../utils/numericInput";
import { NumericInput } from "./NumericInput";
import {
  addWorkdaysSkippingHolidays,
  countWorkdaysExcludingHolidays,
  getHolidaysInRange,
} from "../utils/idHolidays";
import {
  computeDependentSchedule,
  formatDependencyBadge,
  recalculateDependentTasks,
  wouldCreateDependencyCycle,
} from "../utils/taskDependencies";

import {
  type WizardDraftActivity,
  type WizardTemplateChoice,
  clearWizardDraft,
  hasMeaningfulWizardDraft,
  loadWizardDraft,
  saveWizardDraft,
} from "../utils/wizardDraft";

interface NewProjectWizardProps {
  isOpen: boolean;
  existingProjects: ProjectWorkspace[];
  onClose: () => void;
  onCreateProject: (
    workspace: ProjectWorkspace,
    targetView: "dashboard" | "tracker"
  ) => void;
}

const DURATION_PRESETS = [
  { label: "3 Bulan", months: 3 },
  { label: "6 Bulan", months: 6 },
  { label: "1 Tahun", months: 12 },
  { label: "2 Tahun", months: 24 },
  { label: "3 Tahun", months: 36 },
];

function buildTemplateActivities(
  template: WizardTemplateChoice,
  startDate: string,
  endDate: string,
  departments: string[],
  defaultPic: string
): WizardDraftActivity[] {
  if (template === "blank") return [];

  const totalDays = Math.max(5, diffDays(startDate, endDate));
  const atPct = (pct: number) =>
    addDaysToDate(startDate, Math.min(totalDays, Math.max(0, Math.round(totalDays * pct))));
  const pickDept = (idx: number) =>
    departments[idx % Math.max(1, departments.length)] || "Operation";
  const pic = defaultPic.trim() || "PIC Departemen";

  if (template === "pmbok-basic") {
    return [
      {
        tempId: "tpl-1",
        title: "Penyusunan Project Charter & Penetapan Tim",
        description: "Mandat awal proyek, ruang lingkup, sasaran utama, dan struktur organisasi tim.",
        department: pickDept(0),
        phase: "Inisiasi",
        pic,
        startDate: atPct(0),
        deadline: atPct(0.15),
        priority: "Kritis",
        dependencyType: "MANUAL",
      },
      {
        tempId: "tpl-2",
        title: "Penyusunan Jadwal, Anggaran & Rencana Kerja",
        description: "Timeline detail, alokasi sumber daya, serta identifikasi risiko awal.",
        department: pickDept(0),
        phase: "Perencanaan",
        pic,
        startDate: atPct(0.12),
        deadline: atPct(0.3),
        priority: "Kritis",
        dependencyType: "MANUAL",
      },
      {
        tempId: "tpl-3",
        title: "Pelaksanaan Aktivitas Inti Lintas Departemen",
        description: "Eksekusi deliverables utama sesuai target kerja yang disetujui.",
        department: pickDept(1),
        phase: "Eksekusi",
        pic,
        startDate: atPct(0.28),
        deadline: atPct(0.75),
        priority: "Tinggi",
        dependencyType: "MANUAL",
      },
      {
        tempId: "tpl-4",
        title: "Evaluasi Kualitas, Uji Coba & Audit Progres",
        description: "Pengujian hasil kerja, kontrol deviasi jadwal, dan perbaikan kendala.",
        department: pickDept(2),
        phase: "Pemantauan & Pengendalian",
        pic,
        startDate: atPct(0.65),
        deadline: atPct(0.9),
        priority: "Tinggi",
        dependencyType: "MANUAL",
      },
      {
        tempId: "tpl-5",
        title: "Serah Terima Hasil & Penutupan Proyek",
        description: "Persetujuan akhir sponsor, dokumentasi lessons learned, dan kesiapan Go-Live.",
        department: pickDept(0),
        phase: "Penutupan",
        pic,
        startDate: atPct(0.88),
        deadline: endDate,
        priority: "Kritis",
        dependencyType: "MANUAL",
      },
    ];
  }

  // product-launch template
  return [
    {
      tempId: "pl-1",
      title: "Kick-off Proyek & Penetapan KPI Peluncuran",
      description: "Penyelarasan tujuan bisnis, target Go-Live, dan peran tiap departemen.",
      department: pickDept(0),
      phase: "Inisiasi",
      pic,
      startDate: atPct(0),
      deadline: atPct(0.12),
      priority: "Kritis",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-2",
      title: "Finalisasi SOP, Alur Layanan & Standar Kualitas",
      description: "Penyusunan dokumen prosedur operasional dan SLA antar unit.",
      department: pickDept(0),
      phase: "Perencanaan",
      pic,
      startDate: atPct(0.1),
      deadline: atPct(0.28),
      priority: "Tinggi",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-3",
      title: "Pengadaan Vendor, Perangkat & Stok Awal",
      description: "Negosiasi mitra, pemesanan perangkat, serta penerimaan inventaris awal.",
      department: pickDept(1),
      phase: "Eksekusi",
      pic,
      startDate: atPct(0.2),
      deadline: atPct(0.6),
      priority: "Kritis",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-4",
      title: "Kesiapan Sistem, Integrasi & Infrastruktur",
      description: "Pengembangan teknis, integrasi data, dan konfigurasi keamanan sistem.",
      department: pickDept(4),
      phase: "Eksekusi",
      pic,
      startDate: atPct(0.22),
      deadline: atPct(0.65),
      priority: "Kritis",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-5",
      title: "Rekrutmen & Pelatihan Tim Operasional",
      description: "Pemenuhan personel serta pembekalan keterampilan menjelang peluncuran.",
      department: pickDept(3),
      phase: "Eksekusi",
      pic,
      startDate: atPct(0.25),
      deadline: atPct(0.7),
      priority: "Tinggi",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-6",
      title: "Uji Coba End-to-End (UAT & Dry Run)",
      description: "Simulasi penuh proses bisnis bersama seluruh departemen terkait.",
      department: pickDept(4),
      phase: "Pemantauan & Pengendalian",
      pic,
      startDate: atPct(0.65),
      deadline: atPct(0.85),
      priority: "Kritis",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-7",
      title: "Kampanye Teaser & Kesiapan Pemasaran",
      description: "Aktivasi materi promosi, komunikasi pelanggan, dan halaman pendaftaran.",
      department: pickDept(5),
      phase: "Eksekusi",
      pic,
      startDate: atPct(0.55),
      deadline: atPct(0.88),
      priority: "Tinggi",
      dependencyType: "MANUAL",
    },
    {
      tempId: "pl-8",
      title: "Checklist Kesiapan Akhir & Serah Terima Go-Live",
      description: "Tinjauan akhir Go/No-Go bersama sponsor dan aktivasi operasional.",
      department: pickDept(0),
      phase: "Penutupan",
      pic,
      startDate: atPct(0.85),
      deadline: endDate,
      priority: "Kritis",
      dependencyType: "MANUAL",
    },
  ];
}

export function NewProjectWizard({
  isOpen,
  existingProjects,
  onClose,
  onCreateProject,
}: NewProjectWizardProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [errorMsg, setErrorMsg] = useState("");

  // Step 1: Project Config & Departments
  const [config, setConfig] = useState<ProjectConfig>(() => ({
    ...DEFAULT_PROJECT_CONFIG,
    projectTitle: "",
    projectCode: generateProjectCode(existingProjects),
    programPeriodLabel: "Tahun 2027",
    projectDescription: "",
    projectLead: "",
    projectLeadContact: "",
    sponsorName: "Komite Eksekutif",
  }));
  const [departments, setDepartments] = useState<string[]>([...DEFAULT_DEPARTMENTS]);
  const [newDeptName, setNewDeptName] = useState("");
  const [templateChoice, setTemplateChoice] = useState<WizardTemplateChoice>("pmbok-basic");

  // Step 2: Optional Goals & KPI drafts (stored directly in config.sharedGoal & config.kpis)
  const [kpiTitle, setKpiTitle] = useState("");
  const [kpiScope, setKpiScope] = useState<string>("SHARED");
  const [kpiWeight, setKpiWeight] = useState<string>("");
  const [kpiTarget, setKpiTarget] = useState<number>(100);
  const [kpiCurrent, setKpiCurrent] = useState<number>(0);
  const [kpiUnit, setKpiUnit] = useState("%");

  // Step 3: Activity Plan Drafts
  const [draftActivities, setDraftActivities] = useState<WizardDraftActivity[]>([]);
  const [actTitle, setActTitle] = useState("");
  const [actDesc, setActDesc] = useState("");
  const [actDept, setActDept] = useState(DEFAULT_DEPARTMENTS[0]);
  const [actInvolvedDepts, setActInvolvedDepts] = useState<string[]>([]);
  const [actPhase, setActPhase] = useState<PmbokPhase>("Inisiasi");
  const [actPic, setActPic] = useState("");
  const [actStart, setActStart] = useState(DEFAULT_PROJECT_CONFIG.startDate);
  const [actDurationDays, setActDurationDays] = useState<number>(10);
  const [actDeadline, setActDeadline] = useState(
    addWorkdaysSkippingHolidays(
      DEFAULT_PROJECT_CONFIG.startDate,
      10,
      DEFAULT_PROJECT_CONFIG.workdays
    )
  );
  const [actPriority, setActPriority] = useState<TaskPriority>("Tinggi");
  const [actDependencyType, setActDependencyType] = useState<TaskDependencyType>("MANUAL");
  const [actPredecessorTempId, setActPredecessorTempId] = useState("");
  const [actLagDays, setActLagDays] = useState<number>(0);
  const [actKpiId, setActKpiId] = useState("");
  const [editingTempId, setEditingTempId] = useState<string | null>(null);

  // Draft auto-save & close-confirmation state
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [confirmResetDraftOpen, setConfirmResetDraftOpen] = useState(false);
  const hydratedRef = useRef(false);
  const wasOpenRef = useRef(false);
  const existingProjectsRef = useRef(existingProjects);
  existingProjectsRef.current = existingProjects;

  const initFreshWizardState = () => {
    const today = getTodayIsoDate();
    const defaultEnd = addDaysToDate(addMonthsToDate(today, 3), -1);
    const defaultGoLive = addDaysToDate(defaultEnd, 1);
    const year = today.slice(0, 4);
    setStep(1);
    setErrorMsg("");
    setConfig({
      ...DEFAULT_PROJECT_CONFIG,
      projectTitle: "",
      projectCode: generateProjectCode(existingProjectsRef.current, Number(year)),
      programPeriodLabel: `Kuartal ${year}`,
      projectDescription: "",
      projectLead: "",
      projectLeadContact: "",
      sponsorName: "",
      startDate: today,
      endDate: defaultEnd,
      goLiveDate: defaultGoLive,
    });
    setDepartments([...DEFAULT_DEPARTMENTS]);
    setNewDeptName("");
    setTemplateChoice("pmbok-basic");
    setKpiTitle("");
    setKpiScope("SHARED");
    setKpiWeight("");
    setKpiTarget(100);
    setKpiCurrent(0);
    setKpiUnit("%");
    setDraftActivities([]);
    setActTitle("");
    setActDesc("");
    setActDept(DEFAULT_DEPARTMENTS[0]);
    setActInvolvedDepts([]);
    setActPhase("Inisiasi");
    setActPic("");
    setActStart(today);
    setActDurationDays(10);
    setActDeadline(
      addWorkdaysSkippingHolidays(today, 10, DEFAULT_PROJECT_CONFIG.workdays)
    );
    setActPriority("Tinggi");
    setActDependencyType("MANUAL");
    setActPredecessorTempId("");
    setActLagDays(0);
    setActKpiId("");
    setEditingTempId(null);
    setRestoredFromDraft(false);
    setLastDraftSavedAt(null);
    setConfirmCloseOpen(false);
    setConfirmResetDraftOpen(false);
  };

  useEffect(() => {
    if (!isOpen) {
      hydratedRef.current = false;
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const saved = loadWizardDraft();
    if (saved) {
      const today = getTodayIsoDate();
      const year = today.slice(0, 4);
      const mergedConfig: ProjectConfig = {
        ...DEFAULT_PROJECT_CONFIG,
        ...saved.config,
        projectCode:
          saved.config.projectCode?.trim() ||
          generateProjectCode(existingProjectsRef.current, Number(year)),
      };
      const restoredStart = mergedConfig.startDate || today;
      setStep(saved.step);
      setErrorMsg("");
      setConfig(mergedConfig);
      setDepartments(saved.departments);
      setNewDeptName("");
      setTemplateChoice(saved.templateChoice);
      setDraftActivities(saved.draftActivities);
      setActTitle("");
      setActDesc("");
      setActDept(saved.departments[0] || DEFAULT_DEPARTMENTS[0]);
      setActInvolvedDepts([]);
      setActPhase("Inisiasi");
      setActPic(mergedConfig.projectLead?.trim() || "");
      setActStart(restoredStart);
      setActDurationDays(10);
      setActDeadline(
        addWorkdaysSkippingHolidays(restoredStart, 10, mergedConfig.workdays)
      );
      setActPriority("Tinggi");
      setActDependencyType("MANUAL");
      setActPredecessorTempId("");
      setActLagDays(0);
      setEditingTempId(null);
      setRestoredFromDraft(true);
      setLastDraftSavedAt(saved.savedAt);
      setConfirmCloseOpen(false);
      setConfirmResetDraftOpen(false);
    } else {
      initFreshWizardState();
    }
    hydratedRef.current = true;
  }, [isOpen]);

  // Auto-save wizard draft to browser storage on every meaningful change
  useEffect(() => {
    if (!isOpen || !hydratedRef.current) return;
    const savedAt = saveWizardDraft({
      step,
      config,
      departments,
      templateChoice,
      draftActivities,
    });
    setLastDraftSavedAt(savedAt);
  }, [isOpen, step, config, departments, templateChoice, draftActivities]);

  const hasUnsavedDraft = useMemo(
    () => hasMeaningfulWizardDraft({ config, draftActivities }),
    [config, draftActivities]
  );

  // Warn before closing tab / refreshing browser when an unsaved draft is open
  useEffect(() => {
    if (!isOpen || !hasUnsavedDraft) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isOpen, hasUnsavedDraft]);

  // Handle Escape key cleanly inside the wizard so unsaved draft guard isn't bypassed
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (confirmCloseOpen) {
        setConfirmCloseOpen(false);
      } else if (hasUnsavedDraft) {
        setConfirmCloseOpen(true);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, confirmCloseOpen, hasUnsavedDraft, onClose]);

  const totalCalendarDays = useMemo(() => {
    if (!config.startDate || !config.endDate || config.startDate > config.endDate) {
      return 0;
    }
    return diffDays(config.startDate, config.endDate) + 1;
  }, [config.startDate, config.endDate]);

  const totalWorkdays = useMemo(() => {
    if (!config.startDate || !config.endDate || config.startDate > config.endDate) {
      return 0;
    }
    return countWorkdays(config.startDate, config.endDate, config.workdays);
  }, [config.startDate, config.endDate, config.workdays]);

  const phaseBreakdown = useMemo(
    () =>
      PMBOK_PHASES.map((phase) => ({
        phase,
        count: draftActivities.filter((a) => a.phase === phase).length,
      })),
    [draftActivities]
  );

  const skippedHolidays = useMemo(
    () => getHolidaysInRange(actStart, actDeadline, config.workdays),
    [actStart, actDeadline, config.workdays]
  );

  const availablePredecessors = useMemo(() => {
    const nodes = draftActivities.map((d) => ({
      id: d.tempId,
      predecessorId: d.predecessorTempId,
      dependencyType: d.dependencyType,
    }));
    return draftActivities
      .map((d, index) => ({ ...d, orderNumber: index + 1 }))
      .filter((d) => {
        if (editingTempId && d.tempId === editingTempId) return false;
        if (
          editingTempId &&
          wouldCreateDependencyCycle(nodes, editingTempId, d.tempId)
        ) {
          return false;
        }
        return true;
      });
  }, [draftActivities, editingTempId]);

  const selectedPredecessor = useMemo(
    () => availablePredecessors.find((p) => p.tempId === actPredecessorTempId) ?? null,
    [availablePredecessors, actPredecessorTempId]
  );

  useEffect(() => {
    if (!isOpen || actDependencyType === "MANUAL" || !actPredecessorTempId) return;
    const pred = draftActivities.find((d) => d.tempId === actPredecessorTempId);
    if (!pred) return;
    const computed = computeDependentSchedule(
      pred,
      actDependencyType,
      actDurationDays || 1,
      config.workdays,
      actLagDays
    );
    setActStart(computed.startDate);
    setActDeadline(computed.deadline);
  }, [
    isOpen,
    actDependencyType,
    actPredecessorTempId,
    actLagDays,
    actDurationDays,
    config.workdays,
    draftActivities,
  ]);

  if (!isOpen) return null;

  const applyDurationPreset = (months: number) => {
    const start = config.startDate || new Date().toISOString().slice(0, 10);
    const end = addDaysToDate(addMonthsToDate(start, months), -1);
    const goLive = addDaysToDate(end, 1);
    const startYear = start.slice(0, 4);
    const endYear = end.slice(0, 4);
    const label =
      months === 3
        ? `Kuartal ${startYear}`
        : months === 6
        ? `Semester ${startYear}`
        : months === 12
        ? `Tahun ${startYear}`
        : `Periode ${startYear}–${endYear}`;
    setConfig((prev) => ({
      ...prev,
      endDate: end,
      goLiveDate: goLive,
      programPeriodLabel: label,
    }));
    setErrorMsg("");
  };

  const handleAddDepartment = () => {
    const clean = newDeptName.trim();
    if (!clean) return;
    if (departments.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      setErrorMsg(`Divisi "${clean}" sudah ada.`);
      return;
    }
    setDepartments((prev) => [...prev, clean]);
    setNewDeptName("");
    setErrorMsg("");
  };

  const handleRemoveDepartment = (dept: string) => {
    if (departments.length <= 1) return;
    setDepartments((prev) => prev.filter((d) => d !== dept));
    setActInvolvedDepts((prev) => prev.filter((d) => d !== dept));
    setDraftActivities((prev) =>
      prev.map((a) => ({
        ...a,
        involvedDepartments: a.involvedDepartments?.filter((d) => d !== dept),
      }))
    );
    if (actDept === dept) {
      const next = departments.find((d) => d !== dept) || "Operation";
      setActDept(next);
    }
  };

  const validateStep1AndContinue = () => {
    if (!config.projectTitle.trim()) {
      setErrorMsg("Judul proyek baru wajib diisi.");
      return;
    }
    if (!config.projectLead.trim()) {
      setErrorMsg("Project Manager / PIC Utama wajib diisi.");
      return;
    }
    if (!config.startDate || !config.endDate || !config.goLiveDate) {
      setErrorMsg("Seluruh tanggal kalender proyek wajib diisi.");
      return;
    }
    if (config.startDate > config.endDate) {
      setErrorMsg("Tanggal mulai tidak boleh melebihi batas akhir pelaksanaan.");
      return;
    }
    if (config.endDate > config.goLiveDate) {
      setErrorMsg("Batas akhir pelaksanaan tidak boleh melebihi target Go-Live.");
      return;
    }

    setErrorMsg("");
    setKpiScope("SHARED");
    setStep(2);
  };

  const handleGoToStep3 = () => {
    setErrorMsg("");
    if (draftActivities.length === 0 && templateChoice !== "blank") {
      setDraftActivities(
        buildTemplateActivities(
          templateChoice,
          config.startDate,
          config.endDate,
          departments,
          config.projectLead
        )
      );
    }
    setActDept(departments[0] || "Operation");
    setActPic(config.projectLead.trim());
    setActStart(config.startDate);
    setActDeadline(
      addDaysToDate(config.startDate, Math.min(14, Math.max(1, diffDays(config.startDate, config.endDate))))
    );
    setStep(3);
  };

  const handleAddDraftKpi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kpiTitle.trim()) {
      setErrorMsg(t("Nama KPI wajib diisi.", "KPI name is required."));
      return;
    }
    const parsedW = kpiWeight.trim() ? Number(kpiWeight) : undefined;
    const safeWeight =
      parsedW && Number.isFinite(parsedW) && parsedW > 0
        ? Math.round(Math.min(100, parsedW) * 100) / 100
        : undefined;
    const entry: ProjectKpi = {
      id: `kpi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: kpiTitle.trim(),
      scope: kpiScope === "SHARED" ? "SHARED" : kpiScope,
      metricUnit: kpiUnit.trim() || "%",
      targetValue: Math.max(1, Number(kpiTarget) || 100),
      currentValue: Math.max(0, Number(kpiCurrent) || 0),
      ...(safeWeight ? { weight: safeWeight } : {}),
    };
    setConfig((prev) => ({ ...prev, kpis: [...(prev.kpis || []), entry] }));
    setKpiTitle("");
    setKpiWeight("");
    setKpiTarget(100);
    setKpiCurrent(0);
    setKpiUnit("%");
    setErrorMsg("");
  };

  const handleRemoveDraftKpi = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      kpis: (prev.kpis || []).filter((k) => k.id !== id),
    }));
    if (actKpiId === id) setActKpiId("");
    setDraftActivities((prev) =>
      prev.map((a) => (a.kpiId === id ? { ...a, kpiId: undefined } : a))
    );
  };

  const handleApplyTemplateNow = (tpl: WizardTemplateChoice) => {
    setEditingTempId(null);
    setActInvolvedDepts([]);
    setActDependencyType("MANUAL");
    setActPredecessorTempId("");
    setActLagDays(0);
    setTemplateChoice(tpl);
    setDraftActivities(
      buildTemplateActivities(
        tpl,
        config.startDate,
        config.endDate,
        departments,
        config.projectLead
      )
    );
  };

  const handleStartEditDraftActivity = (item: WizardDraftActivity) => {
    setEditingTempId(item.tempId);
    setActTitle(item.title);
    setActDesc(item.description);
    setActDept(
      item.department === ALL_TEAM_DEPARTMENT || departments.includes(item.department)
        ? item.department
        : departments[0] || "Operation"
    );
    setActInvolvedDepts(
      item.department === ALL_TEAM_DEPARTMENT
        ? []
        : (item.involvedDepartments || []).filter(
            (d) => d !== item.department && departments.includes(d)
          )
    );
    setActPhase(item.phase);
    setActPic(item.pic === "-" ? "" : item.pic);
    setActStart(item.startDate);
    setActDeadline(item.deadline);
    setActPriority(item.priority);
    setActDependencyType(item.dependencyType || "MANUAL");
    setActPredecessorTempId(item.predecessorTempId || "");
    setActLagDays(item.dependencyLagDays || 0);
    setActKpiId(item.kpiId || "");
    setActDurationDays(
      Math.max(
        1,
        countWorkdaysExcludingHolidays(
          item.startDate,
          item.deadline,
          config.workdays
        )
      )
    );
    setErrorMsg("");
    requestAnimationFrame(() => {
      document.getElementById("wizard-act-title")?.focus();
    });
  };

  const handleCancelEditDraftActivity = () => {
    setEditingTempId(null);
    setActTitle("");
    setActDesc("");
    setActInvolvedDepts([]);
    setActDependencyType("MANUAL");
    setActPredecessorTempId("");
    setActLagDays(0);
    setActKpiId("");
    setErrorMsg("");
  };

  const recalculateDrafts = (list: WizardDraftActivity[]): WizardDraftActivity[] => {
    const mapped = list.map((item) => ({
      ...item,
      id: item.tempId,
      predecessorId: item.predecessorTempId,
    }));
    const recalculated = recalculateDependentTasks(mapped, config.workdays);
    return recalculated.map(({ id: _id, predecessorId, ...rest }) => ({
      ...rest,
      dependencyType: rest.dependencyType || "MANUAL",
      predecessorTempId: predecessorId,
      dependencyLagDays: rest.dependencyType === "MANUAL" ? 0 : rest.dependencyLagDays || 0,
    }));
  };

  const handleAddDraftActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actTitle.trim()) {
      setErrorMsg("Nama aktivitas rencana kerja wajib diisi.");
      return;
    }
    if (actDependencyType !== "MANUAL" && !actPredecessorTempId) {
      setErrorMsg("Pilih predecessor terlebih dahulu.");
      return;
    }
    if (actStart > actDeadline) {
      setErrorMsg("Tanggal mulai aktivitas tidak boleh melebihi target selesai.");
      return;
    }
    const cleanTitle = actTitle.trim();
    const cleanDesc =
      actDesc.trim() ||
      `Aktivitas pada fase ${actPhase} untuk proyek ${config.projectTitle.trim()}.`;
    const cleanPic = actPic.trim() || config.projectLead.trim() || "-";
    const nextDepType = actDependencyType;
    const nextPred = nextDepType === "MANUAL" ? undefined : actPredecessorTempId;
    const nextLag = nextDepType === "MANUAL" ? 0 : actLagDays;
    const nextInvolved =
      actDept === ALL_TEAM_DEPARTMENT
        ? undefined
        : (() => {
            const clean = Array.from(
              new Set(actInvolvedDepts.filter((d) => d && d !== actDept))
            );
            return clean.length > 0 ? clean : undefined;
          })();

    if (editingTempId) {
      const updated = draftActivities.map((a) =>
        a.tempId === editingTempId
          ? {
              ...a,
              title: cleanTitle,
              description: cleanDesc,
              department: actDept,
              involvedDepartments: nextInvolved,
              phase: actPhase,
              pic: cleanPic,
              startDate: actStart,
              deadline: actDeadline,
              priority: actPriority,
              dependencyType: nextDepType,
              predecessorTempId: nextPred,
              dependencyLagDays: nextLag,
              kpiId: actKpiId || undefined,
            }
          : a
      );
      setDraftActivities(recalculateDrafts(updated));
      setEditingTempId(null);
      setActTitle("");
      setActDesc("");
      setActInvolvedDepts([]);
      setActDependencyType("MANUAL");
      setActPredecessorTempId("");
      setActLagDays(0);
      setActKpiId("");
      setErrorMsg("");
      return;
    }

    const next: WizardDraftActivity = {
      tempId: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      description: cleanDesc,
      department: actDept,
      involvedDepartments: nextInvolved,
      phase: actPhase,
      pic: cleanPic,
      startDate: actStart,
      deadline: actDeadline,
      priority: actPriority,
      dependencyType: nextDepType,
      predecessorTempId: nextPred,
      dependencyLagDays: nextLag,
      kpiId: actKpiId || undefined,
    };
    setDraftActivities((prev) => recalculateDrafts([...prev, next]));
    setActTitle("");
    setActDesc("");
    setActInvolvedDepts([]);
    setActDependencyType("MANUAL");
    setActPredecessorTempId("");
    setActLagDays(0);
    setActKpiId("");
    setErrorMsg("");
  };

  const handleRemoveDraftActivity = (tempId: string) => {
    if (editingTempId === tempId) {
      handleCancelEditDraftActivity();
    }
    setDraftActivities((prev) => recalculateDrafts(prev.filter((a) => a.tempId !== tempId)));
  };

  const handleRequestClose = () => {
    if (!hasUnsavedDraft) {
      onClose();
      return;
    }
    setConfirmCloseOpen(true);
  };

  const handleCloseKeepDraft = () => {
    saveWizardDraft({
      step,
      config,
      departments,
      templateChoice,
      draftActivities,
    });
    setConfirmCloseOpen(false);
    onClose();
  };

  const handleDiscardDraftAndClose = () => {
    clearWizardDraft();
    setConfirmCloseOpen(false);
    setRestoredFromDraft(false);
    setLastDraftSavedAt(null);
    onClose();
  };

  const handleResetDraftToBlank = () => {
    clearWizardDraft();
    initFreshWizardState();
  };

  const formatDraftSavedTime = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleFinalize = (targetView: "dashboard" | "tracker") => {
    const nowIso = new Date().toISOString();
    const nowStamp = `${config.startDate} ${new Date().toTimeString().slice(0, 5)}`;

    const syncedDrafts = recalculateDrafts(draftActivities);
    const idMap = new Map<string, string>();
    const createdTasks: ActionTask[] = [];
    for (const draft of syncedDrafts) {
      const id = generateUniqueTaskId(draft.department, createdTasks);
      idMap.set(draft.tempId, id);
      createdTasks.push({
        id,
        title: draft.title,
        description: draft.description,
        department: draft.department,
        involvedDepartments:
          draft.department === ALL_TEAM_DEPARTMENT
            ? undefined
            : draft.involvedDepartments,
        phase: draft.phase,
        pic: draft.pic,
        startDate: draft.startDate,
        deadline: draft.deadline,
        dependencyType: draft.dependencyType || "MANUAL",
        predecessorId: undefined,
        dependencyLagDays: draft.dependencyType === "MANUAL" ? 0 : draft.dependencyLagDays || 0,
        kpiId: draft.kpiId || undefined,
        progress: 0,
        status: "Not Started",
        priority: draft.priority,
        lastUpdateNote: "Rencana kerja terdaftar saat inisiasi proyek baru.",
        lastUpdatedBy: config.projectLead.trim(),
        lastUpdatedAt: nowStamp,
        logs: [],
      });
    }
    for (let i = 0; i < syncedDrafts.length; i++) {
      const draft = syncedDrafts[i];
      if (draft.dependencyType && draft.dependencyType !== "MANUAL" && draft.predecessorTempId) {
        const mappedPredId = idMap.get(draft.predecessorTempId);
        if (mappedPredId) {
          createdTasks[i].predecessorId = mappedPredId;
        } else {
          createdTasks[i].dependencyType = "MANUAL";
          createdTasks[i].dependencyLagDays = 0;
        }
      }
    }

    const finalConfig: ProjectConfig = {
      ...config,
      projectTitle: config.projectTitle.trim(),
      projectCode:
        config.projectCode.trim() || generateProjectCode(existingProjects),
      programPeriodLabel:
        config.programPeriodLabel.trim() || DEFAULT_PROJECT_CONFIG.programPeriodLabel,
      projectDescription: config.projectDescription.trim(),
      projectLead: config.projectLead.trim(),
      projectLeadContact: config.projectLeadContact.trim(),
      sponsorName: config.sponsorName.trim() || DEFAULT_PROJECT_CONFIG.sponsorName,
    };

    const workspace: ProjectWorkspace = {
      id: `prj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      config: finalConfig,
      departments,
      tasks: createdTasks,
      simulatedDate: finalConfig.startDate,
    };

    clearWizardDraft();
    setRestoredFromDraft(false);
    setLastDraftSavedAt(null);
    setConfirmCloseOpen(false);
    onCreateProject(workspace, targetView);
  };

  const stepsMeta = [
    { num: 1 as const, label: t("Pengaturan Project", "Project Setup"), icon: FolderPlus },
    { num: 2 as const, label: t("Tujuan & KPI", "Goals & KPIs"), icon: Target },
    { num: 3 as const, label: t("Activity Plan & Target", "Action Plan & Targets"), icon: ListTodo },
    { num: 4 as const, label: t("Tinjau & Simpan", "Review & Save"), icon: Rocket },
  ];

  const wizardSharedWeightTotal = Math.round(
    (config.kpis || [])
      .filter((k) => k.scope === "SHARED")
      .reduce((sum, k) => sum + (Number(k.weight) > 0 ? Number(k.weight) : 0), 0) * 100
  ) / 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-new-project-title"
    >
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <FolderPlus className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="wizard-new-project-title"
                  className="text-base font-bold text-slate-900 truncate"
                >
                  Mulai Project Baru
                </h2>
                {lastDraftSavedAt && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full whitespace-nowrap">
                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>
                      Draft tersimpan otomatis
                      {formatDraftSavedTime(lastDraftSavedAt)
                        ? ` · ${formatDraftSavedTime(lastDraftSavedAt)}`
                        : ""}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                Panduan setup proyek dari konfigurasi awal, activity plan, hingga siap dipantau.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
            aria-label="Tutup panduan proyek baru"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 border-b border-slate-200 bg-white">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {stepsMeta.map((s) => {
              const Icon = s.icon;
              const isCurrent = step === s.num;
              const isDone = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => {
                    if (s.num < step) {
                      setErrorMsg("");
                      setStep(s.num);
                    }
                  }}
                  disabled={s.num > step}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors ${
                    isCurrent
                      ? "bg-blue-50 border-blue-300 text-blue-800"
                      : isDone
                      ? "bg-emerald-50/60 border-emerald-200 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                      : "bg-slate-50 border-slate-200 text-slate-400 cursor-default"
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                      isCurrent
                        ? "bg-blue-600 text-white"
                        : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                  </span>
                  <div className="min-w-0 hidden sm:block">
                    <div className="text-[11px] font-mono opacity-75">
                      Langkah 0{s.num}
                    </div>
                    <div className="text-xs font-semibold truncate flex items-center gap-1">
                      <Icon className="w-3 h-3 shrink-0" />
                      <span className="truncate">{s.label}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Inline Close Confirmation Banner */}
        {confirmCloseOpen && (
          <div className="px-6 py-3 border-b border-amber-200 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">
                  {t("Proyek belum disimpan ke database", "Project is not yet saved to the database")}
                </div>
                <p className="text-[11px] text-amber-900/80 mt-0.5">
                  {t(
                    `Draf sementara tersimpan otomatis (${draftActivities.length} Activity Plan). Pilih simpan draf untuk melanjutkan nanti, atau selesaikan di Langkah 4 untuk menyimpan permanen.`,
                    `A temporary draft is auto-saved (${draftActivities.length} Action Plans). Save the draft to resume later, or complete Step 4 to save permanently.`
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCloseKeepDraft}
                className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                Tutup &amp; Simpan Draft
              </button>
              <button
                type="button"
                onClick={handleDiscardDraftAndClose}
                className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
              >
                Buang Draft &amp; Tutup
              </button>
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                Lanjut Mengisi
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {restoredFromDraft && !confirmCloseOpen && (
            <div className="px-4 py-2.5 text-xs bg-blue-50 border border-blue-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-blue-900">
              <div className="flex items-center gap-2 min-w-0">
                <RotateCcw className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                <span>
                  Draft sebelumnya dipulihkan otomatis
                  {draftActivities.length > 0
                    ? ` (${draftActivities.length} Activity Plan)`
                    : ""}
                  . {t("Klik", "Click")} <strong>{t("Simpan", "Save")}</strong>{" "}
                  {t(
                    "di Langkah 4 agar tersimpan secara permanen.",
                    "at Step 4 to save permanently."
                  )}
                </span>
              </div>
              {confirmResetDraftOpen ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-medium text-red-800">
                    Hapus draft?
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDraftToBlank}
                    className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                  >
                    Ya, Mulai Kosong
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetDraftOpen(false)}
                    className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetDraftOpen(true)}
                  className="text-[11px] font-semibold text-blue-700 hover:text-red-700 hover:underline shrink-0 cursor-pointer"
                >
                  Mulai Kosong
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="px-4 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              {/* Identitas & Charter */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  1. Identitas & Tata Kelola Proyek
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Judul Proyek Baru *
                    </label>
                    <input
                      type="text"
                      value={config.projectTitle}
                      onChange={(e) => {
                        setConfig((p) => ({ ...p, projectTitle: e.target.value }));
                        setErrorMsg("");
                      }}
                      placeholder="Contoh: Pembukaan Cabang Surabaya 2027"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kode Proyek
                    </label>
                    <input
                      type="text"
                      value={config.projectCode}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, projectCode: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Jenis Proyek
                    </label>
                    <select
                      value={config.projectType || "Umum"}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, projectType: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    >
                      <option value="Umum">Proyek Umum</option>
                      <option value="Produk / IT">Produk / IT &amp; Software</option>
                      <option value="Operasional / Buka Cabang">Operasional / Buka Cabang</option>
                      <option value="Konstruksi">Konstruksi &amp; Infrastruktur</option>
                      <option value="Marketing / Event">Marketing / Campaign / Event</option>
                      <option value="Kustom">Kustom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Project Manager / PIC Utama *
                    </label>
                    <input
                      type="text"
                      value={config.projectLead}
                      onChange={(e) => {
                        setConfig((p) => ({ ...p, projectLead: e.target.value }));
                        setErrorMsg("");
                      }}
                      placeholder="Nama penanggung jawab"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Sponsor Proyek
                    </label>
                    <input
                      type="text"
                      value={config.sponsorName}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, sponsorName: e.target.value }))
                      }
                      placeholder="Komite Eksekutif"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Label Periode
                    </label>
                    <input
                      type="text"
                      value={config.programPeriodLabel}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          programPeriodLabel: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tujuan & Ruang Lingkup Ringkas (Project Charter)
                  </label>
                  <input
                    type="text"
                    value={config.projectDescription}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        projectDescription: e.target.value,
                      }))
                    }
                    placeholder="Sasaran utama yang ingin dicapai pada proyek ini"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Kalender & Preset Durasi */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>2. Jadwal & Durasi Proyek</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset.months}
                        type="button"
                        onClick={() => applyDurationPreset(preset.months)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mulai Proyek
                    </label>
                    <input
                      type="date"
                      value={config.startDate}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, startDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Batas Akhir
                    </label>
                    <input
                      type="date"
                      value={config.endDate}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, endDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Target Go-Live
                    </label>
                    <input
                      type="date"
                      value={config.goLiveDate}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, goLiveDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hari Kerja Efektif
                    </label>
                    <select
                      value={config.workdays}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          workdays: e.target.value as WorkdaysMode,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                    >
                      {(Object.keys(WORKDAYS_LABELS) as WorkdaysMode[]).map((m) => (
                        <option key={m} value={m}>
                          {WORKDAYS_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                  <span className="font-mono bg-slate-50 border border-slate-200 px-2.5 py-1 rounded">
                    Durasi: <strong>{totalCalendarDays}</strong> hari kalender
                  </span>
                  <span className="font-mono bg-slate-50 border border-slate-200 px-2.5 py-1 rounded">
                    Efektif: <strong>{totalWorkdays}</strong> hari kerja
                  </span>
                </div>
              </div>

              {/* Divisi & Template Awal */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-slate-200">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>3. Divisi Terlibat ({departments.length})</span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {departments.map((dept) => (
                      <span
                        key={dept}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200 rounded-full"
                      >
                        {dept}
                        {departments.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDepartment(dept)}
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`Hapus divisi ${dept}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newDeptName}
                      onChange={(e) => setNewDeptName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddDepartment();
                        }
                      }}
                      placeholder="Tambah divisi kustom (mis: Finance, Legal)"
                      className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddDepartment}
                      className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    <span>4. Template Activity Plan Awal</span>
                  </h3>
                  <div className="space-y-2">
                    {[
                      {
                        id: "pmbok-basic" as const,
                        title: "Template 5 Fase (5 Aktivitas)",
                        desc: "Struktur dasar lengkap dari Inisiasi hingga Penutupan.",
                      },
                      {
                        id: "product-launch" as const,
                        title: "Template Peluncuran / Go-Live (8 Aktivitas)",
                        desc: "Rencana lintas departemen siap sesuaikan tanggal & PIC.",
                      },
                      {
                        id: "blank" as const,
                        title: "Mulai dari Kosong (0 Aktivitas)",
                        desc: "Input manual semua activity plan dari awal.",
                      },
                    ].map((opt) => {
                      const active = templateChoice === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleApplyTemplateNow(opt.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                            active
                              ? "bg-blue-50 border-blue-500 ring-1 ring-blue-500/30"
                              : "bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300"
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                              active ? "border-blue-600" : "border-slate-300"
                            }`}
                          >
                            {active && (
                              <span className="w-2 h-2 rounded-full bg-blue-600" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-slate-900">
                              {opt.title}
                            </span>
                            <span className="block text-[11px] text-slate-500 mt-0.5">
                              {opt.desc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Target className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                    <span>{t("Tujuan Bersama & KPI (Opsional)", "Shared Goal & KPIs (Optional)")}</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      "Tetapkan 1 tujuan bersama serta satu atau lebih KPI Bersama / Divisi. Anda juga bisa melewatinya dan melengkapi nanti di Dashboard.",
                      "Define a shared goal plus one or more Shared or Division KPIs. You can also skip this step and complete it later on the Dashboard."
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-full tabular-nums">
                    {(config.kpis || []).length} KPI
                  </span>
                  {wizardSharedWeightTotal > 0 && (
                    <span
                      className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full border tabular-nums ${
                        Math.abs(wizardSharedWeightTotal - 100) < 0.01
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {t("Total Bobot", "Total Weight")}: {wizardSharedWeightTotal}%
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {t("Tujuan Bersama Proyek (Shared Goal)", "Project Shared Goal")}
                </label>
                <input
                  type="text"
                  value={config.sharedGoal || ""}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, sharedGoal: e.target.value }))
                  }
                  placeholder={t(
                    "Contoh: Go-Live tepat waktu dengan 100% kesiapan seluruh divisi",
                    "e.g. Go-Live on time with 100% readiness across all divisions"
                  )}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <form
                onSubmit={handleAddDraftKpi}
                className="p-4 rounded-xl bg-indigo-50/40 border border-indigo-200/80 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t("Nama KPI *", "KPI Name *")}
                    </label>
                    <input
                      type="text"
                      value={kpiTitle}
                      onChange={(e) => {
                        setKpiTitle(e.target.value);
                        setErrorMsg("");
                      }}
                      placeholder={t(
                        "Contoh: Peningkatan Unit Entry / Sales",
                        "e.g. Customer Acquisition / Readiness"
                      )}
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t("Cakupan", "Scope")}
                    </label>
                    <select
                      value={kpiScope}
                      onChange={(e) => setKpiScope(e.target.value)}
                      className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="SHARED">{t("KPI Bersama", "Shared KPI")}</option>
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t("Bobot (%)", "Weight (%)")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={kpiWeight}
                      onFocus={(e) => {
                        const el = e.currentTarget;
                        if (kpiWeight === "0") {
                          setKpiWeight("");
                        } else {
                          requestAnimationFrame(() => el.select());
                        }
                      }}
                      onChange={(e) =>
                        setKpiWeight(
                          sanitizeNumericTyping(e.target.value, {
                            allowNegative: false,
                            allowDecimal: true,
                          })
                        )
                      }
                      placeholder="cth: 50"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t("Satuan", "Unit")}
                    </label>
                    <input
                      type="text"
                      value={kpiUnit}
                      onChange={(e) => setKpiUnit(e.target.value)}
                      placeholder="% / unit"
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t("Aktual", "Actual")}
                    </label>
                    <NumericInput
                      min={0}
                      step="any"
                      value={kpiCurrent}
                      fallbackValue={0}
                      placeholder="0"
                      onValueChange={setKpiCurrent}
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t("Target", "Target")}
                    </label>
                    <NumericInput
                      min={1}
                      step="any"
                      value={kpiTarget}
                      fallbackValue={100}
                      placeholder="100"
                      onValueChange={setKpiTarget}
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="submit"
                      className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t("Tambah KPI", "Add KPI")}</span>
                    </button>
                  </div>
                </div>
              </form>

              {(config.kpis || []).length === 0 ? (
                <div className="py-8 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/40">
                  <Target className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-600">
                    {t(
                      "Belum ada KPI ditambahkan. Anda bisa menambahkannya di atas atau lanjut langsung ke Action Plan.",
                      "No KPIs added yet. Add one above or continue straight to Action Plans."
                    )}
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {(config.kpis || []).map((kpi, idx) => (
                    <div
                      key={kpi.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-mono text-slate-400">
                            #{idx + 1}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                              kpi.scope === "SHARED"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : "bg-teal-50 text-teal-700 border-teal-200"
                            }`}
                          >
                            {kpi.scope === "SHARED" ? t("KPI Bersama", "Shared KPI") : kpi.scope}
                          </span>
                          {kpi.weight && kpi.weight > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                              {t("Bobot", "Weight")} {kpi.weight}%
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                          {kpi.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs font-bold text-slate-900">
                            {computeKpiProgressPct(kpi)}%
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {kpi.currentValue.toLocaleString("id-ID")} /{" "}
                            {kpi.targetValue.toLocaleString("id-ID")} {kpi.metricUnit}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftKpi(kpi.id)}
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          aria-label={t("Hapus KPI", "Delete KPI")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Input Activity Plan & Target Proyek
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tambahkan target kerja awal sekarang atau lengkapi nanti di menu Rencana Kerja.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full tabular-nums">
                  {draftActivities.length} aktivitas terdaftar
                </span>
              </div>

              {/* Inline quick activity creator */}
              <form
                onSubmit={handleAddDraftActivity}
                className={`p-4 rounded-lg border space-y-3 transition-colors ${
                  editingTempId
                    ? "border-blue-300 bg-blue-50/40"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                {editingTempId && (
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-200/70 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-blue-800">
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sedang mengedit aktivitas terpilih</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelEditDraftActivity}
                      className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="wizard-act-title"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Nama Aktivitas / Target *
                    </label>
                    <input
                      id="wizard-act-title"
                      type="text"
                      value={actTitle}
                      onChange={(e) => setActTitle(e.target.value)}
                      placeholder="Contoh: Persetujuan Desain & RAB Proyek"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Fase Proyek
                    </label>
                    <select
                      value={actPhase}
                      onChange={(e) => setActPhase(e.target.value as PmbokPhase)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {PMBOK_PHASES.map((ph, idx) => (
                        <option key={ph} value={ph}>
                          0{idx + 1}. {ph}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Departemen Utama (Lead)
                    </label>
                    <select
                      value={actDept}
                      onChange={(e) => {
                        const nextDept = e.target.value;
                        setActDept(nextDept);
                        if (nextDept === ALL_TEAM_DEPARTMENT) {
                          setActInvolvedDepts([]);
                        } else {
                          setActInvolvedDepts((prev) =>
                            prev.filter((d) => d !== nextDept)
                          );
                        }
                      }}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                      <option value={ALL_TEAM_DEPARTMENT}>
                        All Team (Seluruh Divisi)
                      </option>
                    </select>
                  </div>
                </div>

                {/* Divisi Terlibat / Kolaborator */}
                <div className="px-3 py-2.5 rounded-lg bg-white border border-slate-200/90 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-600">
                      Divisi Terlibat / Kolaborator{" "}
                      <span className="text-slate-400 font-normal">(Opsional)</span>
                    </span>
                    {actDept !== ALL_TEAM_DEPARTMENT && departments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const others = departments.filter((d) => d !== actDept);
                          const allSelected =
                            others.length > 0 &&
                            others.every((d) => actInvolvedDepts.includes(d));
                          setActInvolvedDepts(allSelected ? [] : others);
                        }}
                        className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        {departments
                          .filter((d) => d !== actDept)
                          .every((d) => actInvolvedDepts.includes(d)) &&
                        actInvolvedDepts.length > 0
                          ? "Kosongkan"
                          : "Semua Divisi"}
                      </button>
                    )}
                  </div>
                  {actDept === ALL_TEAM_DEPARTMENT ? (
                    <div className="text-[11px] text-teal-700 font-medium">
                      Seluruh divisi proyek otomatis terlibat (All Team).
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {departments
                        .filter((d) => d !== actDept)
                        .map((d) => {
                          const selected = actInvolvedDepts.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() =>
                                setActInvolvedDepts((prev) =>
                                  selected
                                    ? prev.filter((item) => item !== d)
                                    : [...prev, d]
                                )
                              }
                              className={`px-2 py-0.5 text-[11px] font-medium rounded-full border transition-colors cursor-pointer ${
                                selected
                                  ? "bg-teal-600 text-white border-teal-600"
                                  : "bg-slate-50 text-slate-600 border-slate-200 hover:border-teal-400 hover:text-teal-700"
                              }`}
                            >
                              {selected ? "✓ " : "+ "}
                              {d}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* MS Project Dependency Row */}
                <div className="p-3 rounded-lg bg-white border border-slate-200/90 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1">
                        <Link2 className="w-3 h-3 text-indigo-600" aria-hidden="true" />
                        <span>Tipe Predecessor</span>
                      </label>
                      <select
                        value={actDependencyType}
                        onChange={(e) => {
                          const nextType = e.target.value as TaskDependencyType;
                          setActDependencyType(nextType);
                          if (nextType === "MANUAL") {
                            setActPredecessorTempId("");
                            setActLagDays(0);
                          } else if (!actPredecessorTempId && availablePredecessors.length > 0) {
                            setActPredecessorTempId(
                              availablePredecessors[availablePredecessors.length - 1].tempId
                            );
                          }
                        }}
                        aria-label="Tipe Predecessor"
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      >
                        {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
                          <option
                            key={opt}
                            value={opt}
                            disabled={opt !== "MANUAL" && availablePredecessors.length === 0}
                          >
                            {DEPENDENCY_TYPE_LABELS[opt]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Predecessor
                      </label>
                      <select
                        value={actPredecessorTempId}
                        disabled={
                          actDependencyType === "MANUAL" || availablePredecessors.length === 0
                        }
                        onChange={(e) => setActPredecessorTempId(e.target.value)}
                        aria-label="Predecessor"
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">
                          {availablePredecessors.length === 0
                            ? "Tambahkan min. 1 aktivitas lebih dulu"
                            : "Pilih predecessor..."}
                        </option>
                        {availablePredecessors.map((p) => (
                          <option key={p.tempId} value={p.tempId}>
                            #{p.orderNumber} {p.title} ({formatDateIndo(p.startDate)} – {formatDateIndo(p.deadline)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap"
                        title="Positif = jeda hari kerja (lag), Negatif = overlap (lead)"
                      >
                        Lag / Lead (Hari)
                      </label>
                      <NumericInput
                        integer
                        min={-60}
                        max={120}
                        disabled={actDependencyType === "MANUAL"}
                        value={actLagDays}
                        fallbackValue={0}
                        placeholder="0"
                        onValueChange={setActLagDays}
                        className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {actDependencyType !== "MANUAL" && selectedPredecessor ? (
                      <>
                        <span className="font-mono font-semibold text-indigo-700">
                          {actDependencyType} ← #{selectedPredecessor.orderNumber}{" "}
                          {selectedPredecessor.title}
                        </span>{" "}
                        ({formatDateIndo(selectedPredecessor.startDate)} –{" "}
                        {formatDateIndo(selectedPredecessor.deadline)}) · Mulai{" "}
                        <strong className="text-slate-700">
                          {formatDateIndo(actStart)}
                        </strong>{" "}
                        → Selesai{" "}
                        <strong className="text-slate-700">
                          {formatDateIndo(actDeadline)}
                        </strong>
                        {actLagDays !== 0 && (
                          <span className="font-mono">
                            {" "}
                            (lag {actLagDays > 0 ? `+${actLagDays}` : actLagDays} hari kerja)
                          </span>
                        )}
                      </>
                    ) : (
                      <span>{DEPENDENCY_TYPE_DESCRIPTIONS[actDependencyType]}</span>
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      PIC
                    </label>
                    <input
                      type="text"
                      value={actPic}
                      onChange={(e) => setActPic(e.target.value)}
                      placeholder="Nama PIC"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Mulai
                      {actDependencyType !== "MANUAL" && (
                        <span className="ml-1 text-[9px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1 py-0.5 rounded">
                          Otomatis
                        </span>
                      )}
                    </label>
                    <input
                      type="date"
                      readOnly={actDependencyType !== "MANUAL"}
                      min={actDependencyType === "MANUAL" ? config.startDate : undefined}
                      max={actDependencyType === "MANUAL" ? config.endDate : undefined}
                      value={actStart}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setActStart(nextStart);
                        if (nextStart) {
                          const computedEnd = addWorkdaysSkippingHolidays(
                            nextStart,
                            actDurationDays || 1,
                            config.workdays
                          );
                          setActDeadline(computedEnd);
                        }
                      }}
                      className={`w-full px-2.5 py-2 text-xs font-mono border rounded-lg focus:outline-none ${
                        actDependencyType !== "MANUAL"
                          ? "bg-blue-50/60 border-blue-200 text-blue-950"
                          : "bg-white border-slate-300 focus:border-blue-600"
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      className="block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap"
                      title="Jumlah hari kerja (akhir pekan & tanggal merah dilewati otomatis)"
                    >
                      Durasi (Hari)
                    </label>
                    <NumericInput
                      integer
                      min={1}
                      max={365}
                      value={actDurationDays}
                      fallbackValue={1}
                      placeholder="10"
                      onValueChange={(nextDays) => {
                        const safeDays = Math.max(1, Math.min(365, nextDays || 1));
                        setActDurationDays(safeDays);
                        if (actDependencyType === "MANUAL" && actStart) {
                          setActDeadline(
                            addWorkdaysSkippingHolidays(
                              actStart,
                              safeDays,
                              config.workdays
                            )
                          );
                        }
                      }}
                      className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Target Selesai
                      {actDependencyType !== "MANUAL" && (
                        <span className="ml-1 text-[9px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1 py-0.5 rounded">
                          Otomatis
                        </span>
                      )}
                    </label>
                    <input
                      type="date"
                      readOnly={actDependencyType !== "MANUAL"}
                      min={
                        actDependencyType === "MANUAL"
                          ? actStart || config.startDate
                          : undefined
                      }
                      max={actDependencyType === "MANUAL" ? config.endDate : undefined}
                      value={actDeadline}
                      onChange={(e) => {
                        const nextEnd = e.target.value;
                        if (nextEnd && actStart && nextEnd < actStart) {
                          setActDeadline(actStart);
                          setActDurationDays(
                            Math.max(
                              1,
                              countWorkdaysExcludingHolidays(
                                actStart,
                                actStart,
                                config.workdays
                              )
                            )
                          );
                          return;
                        }
                        setActDeadline(nextEnd);
                        if (nextEnd && actStart) {
                          const computedDays = countWorkdaysExcludingHolidays(
                            actStart,
                            nextEnd,
                            config.workdays
                          );
                          setActDurationDays(Math.max(1, computedDays));
                        }
                      }}
                      className={`w-full px-2.5 py-2 text-xs font-mono border rounded-lg focus:outline-none ${
                        actDependencyType !== "MANUAL"
                          ? "bg-blue-50/60 border-blue-200 text-blue-950"
                          : "bg-white border-slate-300 focus:border-blue-600"
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-3 flex gap-2">
                    <select
                      value={actPriority}
                      onChange={(e) =>
                        setActPriority(e.target.value as TaskPriority)
                      }
                      aria-label="Prioritas Aktivitas"
                      className="flex-1 min-w-0 px-2 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {PRIORITY_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {editingTempId ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Simpan</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {(config.kpis || []).length > 0 && (
                  <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="text-[11px] font-medium text-slate-600 shrink-0">
                      {t("Terkait KPI (Opsional):", "Linked KPI (Optional):")}
                    </label>
                    <select
                      value={actKpiId}
                      onChange={(e) => setActKpiId(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">
                        {t("Tidak terhubung ke KPI", "Not linked to a KPI")}
                      </option>
                      {(config.kpis || []).map((k) => (
                        <option key={k.id} value={k.id}>
                          [{k.scope === "SHARED" ? t("KPI Bersama", "Shared KPI") : k.scope}] {k.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
                  <span>
                    Target selesai otomatis menghitung{" "}
                    <strong className="text-slate-700 font-semibold">
                      {actDurationDays} hari kerja
                    </strong>{" "}
                    {config.workdays === "all-days"
                      ? "(termasuk akhir pekan)."
                      : "(akhir pekan & tanggal merah nasional dilewati)."}
                  </span>
                  {skippedHolidays.length > 0 && (
                    <span className="text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-medium">
                      Melewati {skippedHolidays.length} libur nasional:{" "}
                      {skippedHolidays
                        .slice(0, 2)
                        .map((h) => `${formatDateIndo(h.date)} (${h.name})`)
                        .join(", ")}
                      {skippedHolidays.length > 2
                        ? `, +${skippedHolidays.length - 2} lainnya`
                        : ""}
                    </span>
                  )}
                </div>
              </form>

              {/* Draft activities list */}
              {draftActivities.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/40">
                  <ListTodo className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-600">
                    Belum ada aktivitas. Anda dapat menambahkannya di atas atau lanjut langsung ke monitoring.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {draftActivities.map((item, idx) => (
                    <div
                      key={item.tempId}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        item.tempId === editingTempId
                          ? "bg-blue-50/70"
                          : "hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-mono font-semibold text-slate-400">
                            #{idx + 1}
                          </span>
                          <span
                            className={`font-semibold ${
                              item.department === ALL_TEAM_DEPARTMENT
                                ? "text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded text-[10px]"
                                : "text-slate-700"
                            }`}
                          >
                            {item.department}
                          </span>
                          {item.department !== ALL_TEAM_DEPARTMENT &&
                            item.involvedDepartments &&
                            item.involvedDepartments.length > 0 && (
                              <span
                                title={`Divisi terlibat: ${item.involvedDepartments.join(", ")}`}
                                className="px-1.5 py-0.5 text-[10px] font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded"
                              >
                                +{item.involvedDepartments.length <= 2
                                  ? item.involvedDepartments.join(", ")
                                  : `${item.involvedDepartments.length} divisi`}
                              </span>
                            )}
                          <span>·</span>
                          <span className="text-blue-700 font-medium">
                            {item.phase}
                          </span>
                          <span>·</span>
                          <span>PIC: {item.pic}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900 truncate mt-0.5 flex items-center gap-2">
                          <span className="truncate">{item.title}</span>
                          {(() => {
                            const predIndex = item.predecessorTempId
                              ? draftActivities.findIndex(
                                  (d) => d.tempId === item.predecessorTempId
                                )
                              : -1;
                            const depBadge = formatDependencyBadge(
                              item.dependencyType,
                              predIndex >= 0 ? `#${predIndex + 1}` : undefined,
                              item.dependencyLagDays
                            );
                            if (depBadge) {
                              return (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded shrink-0">
                                  <Link2 className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>{depBadge}</span>
                                </span>
                              );
                            }
                            return (
                              <span className="text-[10px] font-medium text-slate-400 shrink-0">
                                Manual
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline font-mono text-[11px] text-slate-500 tabular-nums mr-1">
                          {formatDateIndo(item.startDate)} – {formatDateIndo(item.deadline)}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-700">
                          {item.priority}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartEditDraftActivity(item)}
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            item.tempId === editingTempId
                              ? "text-blue-700 bg-blue-100"
                              : "text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                          }`}
                          title="Edit aktivitas"
                          aria-label={`Edit ${item.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftActivity(item.tempId)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                          title="Hapus aktivitas"
                          aria-label={`Hapus ${item.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {t(
                    "Data masih berstatus draf sementara. Klik salah satu tombol Simpan di bawah agar proyek dan seluruh rencana kerja tersimpan secara permanen.",
                    "Data is currently stored as a temporary draft. Click one of the Save buttons below to persist the project and all action plans permanently."
                  )}
                </span>
              </div>

              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-mono font-semibold text-blue-700">
                    {config.projectCode} · {config.programPeriodLabel}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {config.projectTitle}
                  </h3>
                  {config.projectDescription && (
                    <p className="text-xs text-slate-600">
                      {config.projectDescription}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-white">
                  <div className="text-[11px] text-slate-500">
                    Periode & Go-Live
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-900 mt-1">
                    {formatDateIndo(config.startDate, true)} –{" "}
                    {formatDateIndo(config.endDate, true)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Go-Live: {formatDateIndo(config.goLiveDate, true)} ({totalWorkdays} hari kerja)
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-white">
                  <div className="text-[11px] text-slate-500">
                    PIC Utama & Sponsor
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-1">
                    {config.projectLead}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Sponsor: {config.sponsorName}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-white">
                  <div className="text-[11px] text-slate-500">
                    Cakupan Proyek
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-900 mt-1 tabular-nums">
                    {draftActivities.length} Activity Plan
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {departments.length} Divisi Terlibat · {(config.kpis || []).length} KPI
                  </div>
                </div>
              </div>

              {(config.sharedGoal?.trim() || (config.kpis || []).length > 0) && (
                <div className="p-3.5 rounded-lg border border-indigo-200/80 bg-indigo-50/40 space-y-1.5 text-xs">
                  <div className="font-semibold text-indigo-900 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    <span>{t("Tujuan Bersama & KPI", "Shared Goal & KPIs")}</span>
                  </div>
                  {config.sharedGoal?.trim() && (
                    <p className="text-slate-700">{config.sharedGoal}</p>
                  )}
                  {(config.kpis || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(config.kpis || []).map((k) => (
                        <span
                          key={k.id}
                          className="px-2 py-0.5 text-[11px] bg-white border border-indigo-200 rounded-full text-slate-700 font-medium"
                        >
                          {k.title}
                          {k.weight && k.weight > 0 ? ` (${k.weight}%)` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                  Distribusi Activity Plan per Fase Proyek
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {phaseBreakdown.map((item, idx) => (
                    <div
                      key={item.phase}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/70"
                    >
                      <div className="text-[10px] font-mono text-slate-400">
                        0{idx + 1}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-800 leading-snug min-h-[2rem]">
                        {item.phase}
                      </div>
                      <div className="text-lg font-mono font-bold text-blue-700 tabular-nums mt-1">
                        {item.count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setStep((s) => (s === 4 ? 3 : s === 3 ? 2 : 1));
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t("Kembali", "Back")}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {t("Batal", "Cancel")}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {step === 1 && (
              <button
                type="button"
                onClick={validateStep1AndContinue}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <span>{t("Lanjut ke Tujuan & KPI", "Continue to Goals & KPIs")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                onClick={handleGoToStep3}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <span>{t("Lanjut ke Activity Plan", "Continue to Action Plans")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setStep(4);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <span>{t("Tinjau & Simpan", "Review & Save")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {step === 4 && (
              <>
                <button
                  type="button"
                  onClick={() => handleFinalize("tracker")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                >
                  <ListTodo className="w-3.5 h-3.5" />
                  <span>{t("Simpan & Buka Rencana Kerja", "Save & Open Action Plans")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFinalize("dashboard")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t("Simpan & Mulai Project", "Save & Start Monitoring")}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
