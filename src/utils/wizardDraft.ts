import type {
  PmbokPhase,
  ProjectConfig,
  TaskDependencyType,
  TaskPriority,
} from "../types/actionPlan";

export const NEW_PROJECT_WIZARD_DRAFT_KEY = "launchtrack_new_project_wizard_draft_v1";

export type WizardTemplateChoice = "blank" | "pmbok-basic" | "product-launch";

export interface WizardDraftActivity {
  tempId: string;
  title: string;
  description: string;
  department: string;
  involvedDepartments?: string[];
  phase: PmbokPhase;
  pic: string;
  startDate: string;
  deadline: string;
  priority: TaskPriority;
  dependencyType: TaskDependencyType;
  predecessorTempId?: string;
  dependencyLagDays?: number;
  kpiId?: string;
}

export interface WizardDraftPayload {
  version: 1;
  savedAt: string;
  step: 1 | 2 | 3 | 4;
  config: ProjectConfig;
  departments: string[];
  templateChoice: WizardTemplateChoice;
  draftActivities: WizardDraftActivity[];
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function hasMeaningfulWizardDraft(draft: {
  config: ProjectConfig;
  draftActivities: WizardDraftActivity[];
}): boolean {
  return Boolean(
    draft.config.projectTitle?.trim() ||
      draft.config.projectDescription?.trim() ||
      draft.config.projectLead?.trim() ||
      draft.config.sharedGoal?.trim() ||
      (draft.config.kpis?.length || 0) > 0 ||
      draft.draftActivities.length > 0
  );
}

function normalizeTemplateChoice(value: unknown): WizardTemplateChoice {
  if (value === "blank" || value === "pmbok-basic" || value === "product-launch") {
    return value;
  }
  return "pmbok-basic";
}

export function clearWizardDraft(
  storage?: Pick<Storage, "removeItem">
): void {
  const target = storage ?? getDefaultStorage();
  if (!target) return;
  try {
    target.removeItem(NEW_PROJECT_WIZARD_DRAFT_KEY);
  } catch {
    // Ignore storage removal errors (e.g., private browsing quota restrictions)
  }
}

export function loadWizardDraft(
  storage?: Pick<Storage, "getItem">
): WizardDraftPayload | null {
  const target = storage ?? getDefaultStorage();
  if (!target) return null;
  try {
    const raw = target.getItem(NEW_PROJECT_WIZARD_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WizardDraftPayload>;
    if (!parsed || typeof parsed !== "object" || parsed.version !== 1) {
      return null;
    }
    if (!parsed.config || typeof parsed.config !== "object") {
      return null;
    }
    if (
      !Array.isArray(parsed.departments) ||
      parsed.departments.length === 0 ||
      !parsed.departments.every((d) => typeof d === "string" && d.trim().length > 0)
    ) {
      return null;
    }
    if (!Array.isArray(parsed.draftActivities)) {
      return null;
    }

    const config = parsed.config as ProjectConfig;
    const draftActivities = parsed.draftActivities as WizardDraftActivity[];

    if (!hasMeaningfulWizardDraft({ config, draftActivities })) {
      return null;
    }

    let step: 1 | 2 | 3 | 4 =
      parsed.step === 1 || parsed.step === 2 || parsed.step === 3 || parsed.step === 4
        ? parsed.step
        : 1;
    if (step > 1 && (!config.projectTitle?.trim() || !config.projectLead?.trim())) {
      step = 1;
    }

    return {
      version: 1,
      savedAt:
        typeof parsed.savedAt === "string" && parsed.savedAt
          ? parsed.savedAt
          : new Date().toISOString(),
      step,
      config,
      departments: parsed.departments.map((d) => d.trim()),
      templateChoice: normalizeTemplateChoice(parsed.templateChoice),
      draftActivities,
    };
  } catch {
    return null;
  }
}

export function saveWizardDraft(
  draft: Omit<WizardDraftPayload, "version" | "savedAt">,
  storage?: Pick<Storage, "setItem" | "removeItem">
): string | null {
  if (!hasMeaningfulWizardDraft(draft)) {
    clearWizardDraft(storage);
    return null;
  }
  const target = storage ?? getDefaultStorage();
  if (!target) return null;
  const savedAt = new Date().toISOString();
  const payload: WizardDraftPayload = {
    version: 1,
    savedAt,
    step: draft.step,
    config: draft.config,
    departments: draft.departments,
    templateChoice: normalizeTemplateChoice(draft.templateChoice),
    draftActivities: draft.draftActivities,
  };
  try {
    target.setItem(NEW_PROJECT_WIZARD_DRAFT_KEY, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function hasWizardDraft(
  storage?: Pick<Storage, "getItem">
): boolean {
  return loadWizardDraft(storage) !== null;
}
