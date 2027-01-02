import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_DEPARTMENTS, DEFAULT_PROJECT_CONFIG } from "../types/actionPlan";
import {
  NEW_PROJECT_WIZARD_DRAFT_KEY,
  clearWizardDraft,
  hasWizardDraft,
  loadWizardDraft,
  saveWizardDraft,
  type WizardDraftActivity,
} from "./wizardDraft";

function createMockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe("wizardDraft persistence", () => {
  it("does not persist an empty or default draft", () => {
    const storage = createMockStorage();
    const savedAt = saveWizardDraft(
      {
        step: 1,
        config: {
          ...DEFAULT_PROJECT_CONFIG,
          projectTitle: "   ",
          projectDescription: "",
          projectLead: "",
        },
        departments: [...DEFAULT_DEPARTMENTS],
        templateChoice: "pmbok-basic",
        draftActivities: [],
      },
      storage
    );

    assert.equal(savedAt, null);
    assert.equal(hasWizardDraft(storage), false);
    assert.equal(storage.getItem(NEW_PROJECT_WIZARD_DRAFT_KEY), null);
  });

  it("saves and restores a Step 2/3 draft including predecessor metadata", () => {
    const storage = createMockStorage();
    const activities: WizardDraftActivity[] = [
      {
        tempId: "act-1",
        title: "Kick-off Proyek",
        description: "Penyelarasan awal",
        department: "Operation",
        phase: "Inisiasi",
        pic: "Budi",
        startDate: "2027-01-04",
        deadline: "2027-01-08",
        priority: "Kritis",
        dependencyType: "MANUAL",
      },
      {
        tempId: "act-2",
        title: "Penyusunan Jadwal",
        description: "Timeline detail lintas divisi",
        department: "Marketing",
        involvedDepartments: ["Operation"],
        phase: "Perencanaan",
        pic: "Siti",
        startDate: "2027-01-11",
        deadline: "2027-01-20",
        priority: "Tinggi",
        dependencyType: "FS",
        predecessorTempId: "act-1",
        dependencyLagDays: 1,
      },
    ];

    const savedAt = saveWizardDraft(
      {
        step: 3,
        config: {
          ...DEFAULT_PROJECT_CONFIG,
          projectTitle: "Peluncuran Cabang Bandung",
          projectLead: "Budi",
          projectCode: "PRJ-2027-01",
        },
        departments: ["Operation", "Marketing", "Engineering"],
        templateChoice: "product-launch",
        draftActivities: activities,
      },
      storage
    );

    assert.ok(savedAt);
    assert.equal(hasWizardDraft(storage), true);

    const restored = loadWizardDraft(storage);
    assert.ok(restored);
    assert.equal(restored.version, 1);
    assert.equal(restored.step, 3);
    assert.equal(restored.config.projectTitle, "Peluncuran Cabang Bandung");
    assert.equal(restored.config.projectLead, "Budi");
    assert.deepEqual(restored.departments, ["Operation", "Marketing", "Engineering"]);
    assert.equal(restored.templateChoice, "product-launch");
    assert.equal(restored.draftActivities.length, 2);
    assert.equal(restored.draftActivities[1].dependencyType, "FS");
    assert.equal(restored.draftActivities[1].predecessorTempId, "act-1");
    assert.equal(restored.draftActivities[1].dependencyLagDays, 1);
    assert.deepEqual(restored.draftActivities[1].involvedDepartments, ["Operation"]);
  });

  it("clamps step to 1 when projectTitle or projectLead is missing", () => {
    const storage = createMockStorage();
    saveWizardDraft(
      {
        step: 3,
        config: {
          ...DEFAULT_PROJECT_CONFIG,
          projectTitle: "Proyek Tanpa Lead",
          projectLead: "",
        },
        departments: ["Operation"],
        templateChoice: "blank",
        draftActivities: [],
      },
      storage
    );

    const restored = loadWizardDraft(storage);
    assert.ok(restored);
    assert.equal(restored.step, 1);
  });

  it("returns null safely on corrupt JSON", () => {
    const storage = createMockStorage();
    storage.setItem(NEW_PROJECT_WIZARD_DRAFT_KEY, "{not-valid-json");

    assert.equal(loadWizardDraft(storage), null);
    assert.equal(hasWizardDraft(storage), false);
  });

  it("clears stored draft and resets hasWizardDraft", () => {
    const storage = createMockStorage();
    saveWizardDraft(
      {
        step: 2,
        config: {
          ...DEFAULT_PROJECT_CONFIG,
          projectTitle: "Draft Sementara",
          projectLead: "Andi",
        },
        departments: ["Operation"],
        templateChoice: "blank",
        draftActivities: [],
      },
      storage
    );

    assert.equal(hasWizardDraft(storage), true);
    clearWizardDraft(storage);
    assert.equal(hasWizardDraft(storage), false);
    assert.equal(loadWizardDraft(storage), null);
  });

  it("saves and restores a 4-step draft including sharedGoal, KPIs, and task kpiId", () => {
    const storage = createMockStorage();
    const savedAt = saveWizardDraft(
      {
        step: 4,
        config: {
          ...DEFAULT_PROJECT_CONFIG,
          projectTitle: "Branch Opening Jakarta",
          projectLead: "Rina",
          sharedGoal: "Go-live on time with 500 early customers",
          kpis: [
            {
              id: "kpi-s1",
              title: "Early Customers",
              scope: "SHARED",
              metricUnit: "customers",
              targetValue: 500,
              currentValue: 100,
              weight: 60,
            },
          ],
        },
        departments: ["Operation", "Marketing"],
        templateChoice: "blank",
        draftActivities: [
          {
            tempId: "act-10",
            title: "Launch Campaign",
            description: "Opening teaser",
            department: "Marketing",
            phase: "Eksekusi",
            pic: "Siti",
            startDate: "2027-01-05",
            deadline: "2027-01-15",
            priority: "Tinggi",
            dependencyType: "MANUAL",
            kpiId: "kpi-s1",
          },
        ],
      },
      storage
    );

    assert.ok(savedAt);
    const restored = loadWizardDraft(storage);
    assert.ok(restored);
    assert.equal(restored.step, 4);
    assert.equal(restored.config.sharedGoal, "Go-live on time with 500 early customers");
    assert.equal(restored.config.kpis?.length, 1);
    assert.equal(restored.config.kpis?.[0].weight, 60);
    assert.equal(restored.draftActivities[0].kpiId, "kpi-s1");
  });
});
