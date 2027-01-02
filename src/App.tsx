import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Plus,
  Settings,
  Sliders,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { PublicAiConfigStatus } from "./components/AiProviderModal";
import type { NeonSessionUser } from "./components/NeonAuthModal";
import { LanguageSwitch, useLanguage } from "./i18n/LanguageContext";

const loadExecutiveDashboard = () => import("./components/ExecutiveDashboard");
const loadActionPlanTracker = () => import("./components/ActionPlanTracker");
const loadTimelineGantt = () => import("./components/TimelineGantt");
const loadProjectMembersView = () => import("./components/ProjectMembersView");
const loadAiMonitoringPanel = () => import("./components/AiMonitoringPanel");
const loadProjectSettings = () => import("./components/ProjectSettings");
const loadSystemSettingsView = () => import("./components/SystemSettingsView");
const loadUserGuide = () => import("./components/UserGuide");
const loadModals = () => import("./components/Modals");

const ExecutiveDashboard = lazy(() =>
  loadExecutiveDashboard().then((m) => ({ default: m.ExecutiveDashboard }))
);
const ActionPlanTracker = lazy(() =>
  loadActionPlanTracker().then((m) => ({ default: m.ActionPlanTracker }))
);
const LoginScreen = lazy(() =>
  import("./components/LoginScreen").then((m) => ({ default: m.LoginScreen }))
);
const NotificationDrawer = lazy(() =>
  import("./components/NotificationDrawer").then((m) => ({ default: m.NotificationDrawer }))
);
const UpdateProgressModal = lazy(() =>
  loadModals().then((m) => ({ default: m.UpdateProgressModal }))
);
const TaskFormModal = lazy(() =>
  loadModals().then((m) => ({ default: m.TaskFormModal }))
);
const DepartmentModal = lazy(() =>
  loadModals().then((m) => ({ default: m.DepartmentModal }))
);
const DataManagementModal = lazy(() =>
  loadModals().then((m) => ({ default: m.DataManagementModal }))
);
const AiMonitoringPanel = lazy(() =>
  loadAiMonitoringPanel().then((m) => ({ default: m.AiMonitoringPanel }))
);
const AiProviderModal = lazy(() =>
  import("./components/AiProviderModal").then((m) => ({ default: m.AiProviderModal }))
);
const JonAssistantWidget = lazy(() =>
  import("./components/JonAssistantWidget").then((m) => ({ default: m.JonAssistantWidget }))
);
const NewProjectWizard = lazy(() =>
  import("./components/NewProjectWizard").then((m) => ({ default: m.NewProjectWizard }))
);
const NeonAuthModal = lazy(() =>
  import("./components/NeonAuthModal").then((m) => ({ default: m.NeonAuthModal }))
);
const ProjectMembersView = lazy(() =>
  loadProjectMembersView().then((m) => ({ default: m.ProjectMembersView }))
);
const ProjectSettings = lazy(() =>
  loadProjectSettings().then((m) => ({ default: m.ProjectSettings }))
);
const SystemSettingsView = lazy(() =>
  loadSystemSettingsView().then((m) => ({ default: m.SystemSettingsView }))
);
const TimelineGantt = lazy(() =>
  loadTimelineGantt().then((m) => ({ default: m.TimelineGantt }))
);
const UserGuide = lazy(() =>
  loadUserGuide().then((m) => ({ default: m.UserGuide }))
);

const HAS_NEON_AUTH = Boolean(
  (import.meta.env.VITE_NEON_AUTH_URL as string | undefined)?.trim()
);
const HAS_NEON_REALTIME = Boolean(
  (import.meta.env.VITE_NEON_REALTIME_URL as string | undefined)?.trim()
);

async function loadNeonAccessToken(): Promise<string | null> {
  if (!HAS_NEON_AUTH) return null;
  const mod = await import("./lib/neonAuth");
  return mod.getAccessToken();
}

function prefetchView(view: AppView): void {
  switch (view) {
    case "dashboard":
      void loadExecutiveDashboard();
      break;
    case "tracker":
      void loadActionPlanTracker();
      void loadTimelineGantt();
      break;
    case "members":
      void loadProjectMembersView();
      break;
    case "ai":
      void loadAiMonitoringPanel();
      break;
    case "settings":
      void loadProjectSettings();
      break;
    case "system-settings":
      void loadSystemSettingsView();
      break;
    case "guide":
      void loadUserGuide();
      break;
  }
}

import { recalculateDependentTasks } from "./utils/taskDependencies";
import {
  ALL_TEAM_DEPARTMENT,
  ActionTask,
  AppSessionUser,
  AppView,
  DEFAULT_DEPARTMENTS,
  DEFAULT_PROJECT_CONFIG,
  Department,
  PmbokPhase,
  ProjectConfig,
  ProjectKpi,
  ProjectWorkspace,
  ROLE_LABELS,
  RoleScope,
  TaskAuditEntry,
  TaskComment,
  TaskStatus,
  TeamMember,
  TeamNotification,
  createEmptyProjectConfig,
  getTodayIsoDate,
} from "./types/actionPlan";
import {
  ProjectStore,
  computeDashboardMetrics,
  computeDiagnostics,
  countWorkdays,
  diffDays,
  formatDateIndo,
  generateUniqueTaskId,
  normalizeTask,
} from "./utils/trackerAnalytics";
import { hasWizardDraft } from "./utils/wizardDraft";

const LAST_ACTIVE_PROJECT_KEY = "launchtrack_active_project_id_v1";

function readSavedActiveProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

function writeSavedActiveProjectId(projectId: string | null): void {
  try {
    if (!projectId || projectId === "prj-placeholder") {
      localStorage.removeItem(LAST_ACTIVE_PROJECT_KEY);
    } else {
      localStorage.setItem(LAST_ACTIVE_PROJECT_KEY, projectId);
    }
  } catch {
    // Ignore storage errors (e.g., restricted browsing mode)
  }
}

function isWorkspacePlaceholder(p: ProjectWorkspace): boolean {
  return (
    p.id === "prj-placeholder" &&
    p.tasks.length === 0 &&
    (p.teamMembers?.length || 0) === 0 &&
    (p.notifications?.length || 0) === 0 &&
    !p.config.projectCode &&
    !p.config.projectLead
  );
}

export default function App() {
  const { lang, t } = useLanguage();
  const makeEmptyWorkspace = (depts: string[] = DEFAULT_DEPARTMENTS): ProjectWorkspace => {
    const now = new Date().toISOString();
    return {
      id: "prj-placeholder",
      createdAt: now,
      updatedAt: now,
      config: createEmptyProjectConfig(),
      departments: [...depts],
      tasks: [],
      simulatedDate: getTodayIsoDate(),
      teamMembers: [],
      notifications: [],
    };
  };

  const [store, setStore] = useState<{ projects: ProjectWorkspace[]; activeProjectId: string }>(
    () => {
      const initial = makeEmptyWorkspace();
      return { projects: [initial], activeProjectId: initial.id };
    }
  );
  const { projects, activeProjectId } = store;
  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0];
  const tasks = activeProject.tasks;
  const departments = activeProject.departments;
  const projectConfig = activeProject.config;
  const simulatedDate = getTodayIsoDate();

  const [dbLoaded, setDbLoaded] = useState(false);
  const [dbSyncState, setDbSyncState] = useState<"loading" | "synced" | "saving" | "error">(
    "loading"
  );
  const skipNextAutoSaveRef = useRef(true);
  const syncAbortRef = useRef<AbortController | null>(null);
  const syncSeqRef = useRef(0);
  const lastLocalSaveAtRef = useRef(0);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const pendingAutoSaveRef = useRef(false);

  const updateActiveProject = (
    updater: (project: ProjectWorkspace) => ProjectWorkspace
  ) => {
    setStore((prev) => {
      let nextActiveId = prev.activeProjectId;
      const nextProjects = prev.projects.map((p) => {
        if (p.id !== prev.activeProjectId) return p;
        const updated = updater(p);
        const promotedId =
          p.id === "prj-placeholder"
            ? `prj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
            : p.id;
        nextActiveId = promotedId;
        return {
          ...updated,
          id: promotedId,
          updatedAt: new Date().toISOString(),
        };
      });
      return { projects: nextProjects, activeProjectId: nextActiveId };
    });
  };

  const setTasks = (
    action: ActionTask[] | ((prev: ActionTask[]) => ActionTask[])
  ) => {
    updateActiveProject((p) => ({
      ...p,
      tasks: typeof action === "function" ? action(p.tasks) : action,
    }));
  };

  const setDepartments = (
    action: string[] | ((prev: string[]) => string[])
  ) => {
    updateActiveProject((p) => ({
      ...p,
      departments: typeof action === "function" ? action(p.departments) : action,
    }));
  };

  const setProjectConfig = (
    action: ProjectConfig | ((prev: ProjectConfig) => ProjectConfig)
  ) => {
    updateActiveProject((p) => ({
      ...p,
      config: typeof action === "function" ? action(p.config) : action,
    }));
  };

  const [activeScope, setActiveScope] = useState<RoleScope>("ALL");
  const [activeView, setActiveView] = useState<AppView>("dashboard");
  const [trackerMode, setTrackerMode] = useState<"table" | "gantt">("table");
  const [phaseFilter, setPhaseFilter] = useState<PmbokPhase | "ALL">("ALL");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [updatingTask, setUpdatingTask] = useState<ActionTask | null>(null);
  const [updatingTaskInitialTab, setUpdatingTaskInitialTab] = useState<
    "progress" | "intervention" | "discussion" | "history"
  >("progress");
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ActionTask | null>(null);
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [newProjectWizardOpen, setNewProjectWizardOpen] = useState(false);
  const [wizardHasDraft, setWizardHasDraft] = useState<boolean>(() => hasWizardDraft());
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [pendingExportType, setPendingExportType] = useState<"pdf" | "excel" | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [neonModalOpen, setNeonModalOpen] = useState(false);
  const [neonUser, setNeonUser] = useState<NeonSessionUser | null>(null);
  const [neonSyncing, setNeonSyncing] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<string>("Tidak aktif");
  const [authRefreshKey, setAuthRefreshKey] = useState(0);

  const [aiProviderModalOpen, setAiProviderModalOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [aiConfigStatus, setAiConfigStatus] = useState<PublicAiConfigStatus | null>(null);

  // 3-Role RBAC Authentication State (Super Admin, Admin, Member)
  const [authChecking, setAuthChecking] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppSessionUser | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [pwdCurrent, setPwdCurrent] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const isSuperAdmin = currentUser?.role === "super_admin";
  const isAdminOrAbove =
    currentUser?.role === "super_admin" || currentUser?.role === "admin";
  const isDeptLead = currentUser?.role === "dept_lead";
  const canPlanTasks = isAdminOrAbove || isDeptLead;
  const lockedDept = isDeptLead ? (currentUser?.department || "").trim() : "";
  const activeActorName = currentUser?.name || "Manajemen / PMO";

  const teamMembers: TeamMember[] = activeProject.teamMembers || [];
  const notifications: TeamNotification[] = activeProject.notifications || [];
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const activeActorRole = currentUser ? ROLE_LABELS[currentUser.role] : "Manajemen";

  // Check LaunchTrack login session on mount
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        setNeedsBootstrap(Boolean(data?.needsBootstrap));
        setCurrentUser(data?.authenticated && data?.user ? (data.user as AppSessionUser) : null);
      })
      .catch(() => {
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    void fetch("/api/ai-config/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.status) setAiConfigStatus(data.status as PublicAiConfigStatus);
      })
      .catch(() => {
        // Ignore offline check
      });
  }, [currentUser?.id]);

  // Guard activeView if role loses access
  useEffect(() => {
    if (!currentUser) return;
    if (activeView === "system-settings" && !isSuperAdmin) {
      setActiveView("dashboard");
    }
    if (activeView === "settings" && !isAdminOrAbove) {
      setActiveView("dashboard");
    }
  }, [currentUser, activeView, isSuperAdmin, isAdminOrAbove]);

  // Restore Neon Auth session on load / auth change (lazy-loads SDK only when configured)
  useEffect(() => {
    if (!HAS_NEON_AUTH) return;
    let cancelled = false;
    void (async () => {
      try {
        const { authClient } = await import("./lib/neonAuth");
        if (!authClient || cancelled) return;
        const res = await authClient.getSession();
        if (cancelled) return;
        const u = res?.data?.user;
        setNeonUser(u ? { id: u.id, email: u.email, name: u.name } : null);
      } catch {
        if (!cancelled) setNeonUser(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authRefreshKey]);

  // Subscribe to Neon Realtime live task updates when signed in (lazy-loads SDK only when configured)
  useEffect(() => {
    if (!neonUser || !HAS_NEON_REALTIME) {
      setRealtimeStatus("Tidak aktif");
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    setRealtimeStatus("Menghubungkan...");

    void (async () => {
      try {
        const { fetchSealedLiveQuery, realtimeClient } = await import("./lib/neonRealtime");
        if (!realtimeClient || !active) return;
        const sealed = await fetchSealedLiveQuery<{
          pk: string;
          project_id: string;
          id: string;
          title: string;
          data: unknown;
          updated_at: string;
        }>("tasks");
        if (!active) return;
        const sub = realtimeClient.subscribe(sealed);
        const offState = sub.onStateChange((state) => {
          if (!active) return;
          if (state.status === "live") {
            setRealtimeStatus("Live (Tersambung)");
          } else if (state.status === "error" || state.status === "closed") {
            setRealtimeStatus("Terputus");
          } else {
            setRealtimeStatus("Menghubungkan...");
          }
        });
        const offChange = sub.onChange(() => {
          if (!active) return;
          if (Date.now() - lastLocalSaveAtRef.current < 2000) return;
          void (async () => {
            try {
              const token = await loadNeonAccessToken();
              const headers: Record<string, string> = {};
              if (token) headers.Authorization = `Bearer ${token}`;
              const res = await fetch("/api/neon/projects", { headers });
              if (!res.ok || !active) return;
              const data = await res.json();
              if (!Array.isArray(data?.projects) || data.projects.length === 0) return;
              const loaded: ProjectWorkspace[] = data.projects.map(
                (p: Partial<ProjectWorkspace>, idx: number) => ({
                  id: p.id || `prj-${idx + 1}`,
                  createdAt: p.createdAt || new Date().toISOString(),
                  updatedAt: p.updatedAt || new Date().toISOString(),
                  config: { ...createEmptyProjectConfig(), ...(p.config || {}) },
                  departments:
                    Array.isArray(p.departments) && p.departments.length > 0
                      ? p.departments
                      : [...DEFAULT_DEPARTMENTS],
                  tasks: Array.isArray(p.tasks) ? p.tasks.map(normalizeTask) : [],
                  simulatedDate: getTodayIsoDate(),
                  teamMembers: Array.isArray(p.teamMembers) ? p.teamMembers : [],
                  notifications: Array.isArray(p.notifications) ? p.notifications : [],
                })
              );
              skipNextAutoSaveRef.current = true;
              setStore((prev) => ({
                projects: loaded,
                activeProjectId: loaded.some((p) => p.id === prev.activeProjectId)
                  ? prev.activeProjectId
                  : loaded[0].id,
              }));
            } catch {
              // Silent refresh failure — next event or manual sync recovers
            }
          })();
        });
        unsubscribe = () => {
          offChange();
          offState();
          sub.unsubscribe();
        };
      } catch {
        if (active) setRealtimeStatus("Gagal tersambung");
      }
    })();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [neonUser]);

  const handleSyncToNeon = async (
    silent = false,
    overrideProjects?: ProjectWorkspace[]
  ) => {
    const sourceProjects = overrideProjects ?? projectsRef.current;
    const persistable = sourceProjects.filter((p) => !isWorkspacePlaceholder(p));
    pendingAutoSaveRef.current = false;
    syncAbortRef.current?.abort();
    const controller = new AbortController();
    syncAbortRef.current = controller;
    const seq = ++syncSeqRef.current;

    setNeonSyncing(true);
    setDbSyncState("saving");
    try {
      const token = neonUser ? await loadNeonAccessToken() : null;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      lastLocalSaveAtRef.current = Date.now();
      const res = await fetch("/api/neon/projects/sync", {
        method: "POST",
        headers,
        credentials: "same-origin",
        signal: controller.signal,
        body: JSON.stringify({ projects: persistable, replaceAll: true }),
      });
      if (seq !== syncSeqRef.current) return;
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDbSyncState("error");
        if (!silent) {
          showToast(body.error || "Gagal sinkronisasi ke Neon Postgres.", "error");
        }
        return;
      }
      setDbSyncState("synced");
      if (!silent) {
        showToast(
          `Berhasil menyinkronkan ${body.syncedProjects ?? persistable.length} proyek ke database.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      if (seq !== syncSeqRef.current) return;
      setDbSyncState("error");
      if (!silent) {
        showToast("Gagal terhubung ke server untuk sinkronisasi.", "error");
      }
    } finally {
      if (seq === syncSeqRef.current) {
        setNeonSyncing(false);
      }
    }
  };

  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
    undoAction?: () => void;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.title = `${projectConfig.projectTitle} — ${projectConfig.programPeriodLabel}`;
  }, [projectConfig.projectTitle, projectConfig.programPeriodLabel]);

  useEffect(() => {
    setWizardHasDraft(hasWizardDraft());
  }, [newProjectWizardOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pendingExportType) {
          if (!exportBusy) setPendingExportType(null);
        } else if (aiProviderModalOpen) setAiProviderModalOpen(false);
        else if (notifDrawerOpen) setNotifDrawerOpen(false);
        else if (neonModalOpen) setNeonModalOpen(false);
        else if (newProjectWizardOpen) return;
        else if (updatingTask) setUpdatingTask(null);
        else if (taskFormOpen) {
          setTaskFormOpen(false);
          setEditingTask(null);
        } else if (deptModalOpen) setDeptModalOpen(false);
        else if (dataModalOpen) setDataModalOpen(false);
        else if (mobileMenuOpen) setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    pendingExportType,
    exportBusy,
    aiProviderModalOpen,
    notifDrawerOpen,
    neonModalOpen,
    newProjectWizardOpen,
    updatingTask,
    taskFormOpen,
    deptModalOpen,
    dataModalOpen,
    mobileMenuOpen,
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Hydrate primary workspace data directly from Neon Postgres (neondb)
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    syncAbortRef.current?.abort();
    setDbLoaded(false);
    setDbSyncState("loading");
    void (async () => {
      try {
        // Purge any stale legacy localStorage simulation data
        ProjectStore.clearAll();
        const token = neonUser ? await loadNeonAccessToken() : null;
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch("/api/neon/projects", { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        const loaded: ProjectWorkspace[] = Array.isArray(data?.projects)
          ? data.projects.map((p: Partial<ProjectWorkspace>, idx: number) => ({
              id: p.id || `prj-${idx + 1}`,
              createdAt: p.createdAt || new Date().toISOString(),
              updatedAt: p.updatedAt || new Date().toISOString(),
              config: { ...createEmptyProjectConfig(), ...(p.config || {}) },
              departments:
                Array.isArray(p.departments) && p.departments.length > 0
                  ? p.departments
                  : [...DEFAULT_DEPARTMENTS],
              tasks: Array.isArray(p.tasks) ? p.tasks.map(normalizeTask) : [],
              simulatedDate: getTodayIsoDate(),
              teamMembers: Array.isArray(p.teamMembers) ? p.teamMembers : [],
              notifications: Array.isArray(p.notifications) ? p.notifications : [],
            }))
          : [];

        skipNextAutoSaveRef.current = true;
        if (loaded.length > 0) {
          const savedActiveId = readSavedActiveProjectId();
          const chosenId =
            savedActiveId && loaded.some((p) => p.id === savedActiveId)
              ? savedActiveId
              : loaded[0].id;
          writeSavedActiveProjectId(chosenId);
          setStore({ projects: loaded, activeProjectId: chosenId });
        } else {
          const fresh = makeEmptyWorkspace();
          writeSavedActiveProjectId(null);
          setStore({ projects: [fresh], activeProjectId: fresh.id });
        }
        setDbLoaded(true);
        setDbSyncState("synced");
      } catch {
        if (!cancelled) {
          // Do NOT enable auto-save when initial DB load failed, so we never overwrite Neon DB
          setDbLoaded(false);
          setDbSyncState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, neonUser, authRefreshKey]);

  // Auto-persist dynamic changes to Neon Postgres (neondb)
  useEffect(() => {
    if (!dbLoaded) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    const isFreshEmpty =
      projects.length === 1 &&
      projects[0].tasks.length === 0 &&
      (projects[0].teamMembers?.length || 0) === 0 &&
      (projects[0].notifications?.length || 0) === 0 &&
      projects[0].config.projectTitle === DEFAULT_PROJECT_CONFIG.projectTitle &&
      !projects[0].config.projectCode &&
      !projects[0].config.projectLead;
    if (isFreshEmpty) return;

    pendingAutoSaveRef.current = true;
    const timer = setTimeout(() => {
      void handleSyncToNeon(true, projects);
    }, 350);
    return () => clearTimeout(timer);
  }, [projects, dbLoaded]);

  // Flush any pending auto-save immediately if the page is refreshed or closed
  useEffect(() => {
    if (!dbLoaded) return;
    const flushOnPageHide = () => {
      if (!pendingAutoSaveRef.current) return;
      const persistable = projectsRef.current.filter((p) => !isWorkspacePlaceholder(p));
      pendingAutoSaveRef.current = false;
      try {
        void fetch("/api/neon/projects/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          keepalive: true,
          body: JSON.stringify({ projects: persistable, replaceAll: true }),
        });
      } catch {
        // Ignore network abort during page unload
      }
    };
    window.addEventListener("pagehide", flushOnPageHide);
    return () => window.removeEventListener("pagehide", flushOnPageHide);
  }, [dbLoaded]);

  const showToast = (
    message: string,
    tone: "success" | "error" = "success",
    undoAction?: () => void
  ) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, tone, undoAction });
    toastTimerRef.current = setTimeout(
      () => {
        setToast((curr) => (curr?.message === message ? null : curr));
      },
      undoAction ? 5500 : 3200
    );
  };

  const metrics = useMemo(
    () =>
      computeDashboardMetrics(
        tasks,
        departments,
        activeScope,
        simulatedDate,
        projectConfig
      ),
    [tasks, departments, activeScope, simulatedDate, projectConfig]
  );

  const diagnostics = useMemo(
    () =>
      computeDiagnostics(
        activeScope === "ALL"
          ? tasks
          : tasks.filter((t) => t.department === activeScope),
        simulatedDate,
        projectConfig
      ),
    [tasks, activeScope, simulatedDate, projectConfig]
  );

  const totalAlerts =
    diagnostics.missedStart.length + diagnostics.dueSoonOrOverdue.length;

  const totalPeriodDays = Math.max(
    1,
    diffDays(projectConfig.startDate, projectConfig.endDate) + 1
  );
  const daysToGoLive = Math.max(
    0,
    diffDays(simulatedDate, projectConfig.goLiveDate)
  );
  const remainingWorkdays = useMemo(
    () =>
      simulatedDate <= projectConfig.endDate
        ? countWorkdays(
            simulatedDate,
            projectConfig.endDate,
            projectConfig.workdays
          )
        : 0,
    [simulatedDate, projectConfig.endDate, projectConfig.workdays]
  );
  const elapsedDays =
    simulatedDate < projectConfig.startDate
      ? 0
      : Math.min(
          totalPeriodDays,
          Math.max(1, diffDays(projectConfig.startDate, simulatedDate) + 1)
        );
  const periodElapsedPct = Math.round((elapsedDays / totalPeriodDays) * 100);

  const handleCreateProject = (
    workspace: ProjectWorkspace,
    targetView: "dashboard" | "tracker"
  ) => {
    const nextProjects = [
      workspace,
      ...projectsRef.current.filter((p) => !isWorkspacePlaceholder(p)),
    ];
    skipNextAutoSaveRef.current = true;
    writeSavedActiveProjectId(workspace.id);
    setStore({
      projects: nextProjects,
      activeProjectId: workspace.id,
    });
    setActiveScope("ALL");
    setPhaseFilter("ALL");
    setTrackerMode("table");
    setActiveView(targetView);
    setNewProjectWizardOpen(false);
    setMobileMenuOpen(false);
    void handleSyncToNeon(true, nextProjects);
    showToast(
      `Project baru "${workspace.config.projectTitle}" berhasil disimpan & siap dipantau.`
    );
  };

  const handleSwitchProject = (projectId: string) => {
    if (projectId === activeProjectId) return;
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    writeSavedActiveProjectId(projectId);
    setStore((prev) => ({ ...prev, activeProjectId: projectId }));
    setActiveScope("ALL");
    setPhaseFilter("ALL");
    setConfirmDeleteProjectId(null);
    showToast(`Beralih ke project "${target.config.projectTitle}".`);
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const target = projects.find((p) => p.id === projectId);
    setStore((prev) => {
      const remaining = prev.projects.filter((p) => p.id !== projectId);
      const nextActive =
        prev.activeProjectId === projectId
          ? remaining[0].id
          : prev.activeProjectId;
      return { projects: remaining, activeProjectId: nextActive };
    });
    void (async () => {
      try {
        const token = neonUser ? await loadNeonAccessToken() : null;
        await fetch(`/api/neon/projects/${encodeURIComponent(projectId)}`, {
          method: "DELETE",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
      } catch {
        // Auto-sync will reconcile
      }
    })();
    setConfirmDeleteProjectId(null);
    setActiveScope("ALL");
    setPhaseFilter("ALL");
    if (target) {
      showToast(`Proyek "${target.config.projectTitle}" berhasil dihapus.`);
    }
  };

  const handleSaveProjectConfig = (next: ProjectConfig) => {
    setProjectConfig(next);
    showToast("Konfigurasi proyek disimpan.");
  };

  const handleAddDepartment = (rawName: string, targetProjectId?: string): boolean => {
    const cleanName = rawName.trim();
    if (!cleanName) return false;
    const destId =
      targetProjectId && projects.some((p) => p.id === targetProjectId)
        ? targetProjectId
        : activeProjectId;
    const destProj = projects.find((p) => p.id === destId);
    const destDepts = destProj ? destProj.departments : departments;
    const exists = destDepts.some(
      (d) => d.toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) return false;
    setStore((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === destId
          ? {
              ...p,
              departments: [...p.departments, cleanName],
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
    }));
    showToast(`Departemen "${cleanName}" ditambahkan.`);
    return true;
  };

  const handleRenameDepartment = (oldName: string, newName: string): boolean => {
    const cleanNew = newName.trim();
    if (!cleanNew || cleanNew === oldName) return false;
    const exists = departments.some(
      (d) => d.toLowerCase() === cleanNew.toLowerCase() && d !== oldName
    );
    if (exists) return false;
    setDepartments((prev) => prev.map((d) => (d === oldName ? cleanNew : d)));
    setTasks((prev) =>
      prev.map((t) => ({
        ...t,
        department: t.department === oldName ? cleanNew : t.department,
        involvedDepartments: t.involvedDepartments?.map((d) =>
          d === oldName ? cleanNew : d
        ),
      }))
    );
    if (activeScope === oldName) {
      setActiveScope(cleanNew);
    }
    showToast(`Departemen diubah dari "${oldName}" menjadi "${cleanNew}".`);
    return true;
  };

  const handleRemoveDepartment = (deptName: string): boolean => {
    const hasTasks = tasks.some((t) => t.department === deptName);
    if (hasTasks || departments.length <= 1) return false;
    setDepartments((prev) => prev.filter((d) => d !== deptName));
    if (activeScope === deptName) {
      setActiveScope("ALL");
    }
    showToast(`Departemen "${deptName}" dihapus.`);
    return true;
  };

  const handleSaveProgress = (
    taskId: string,
    payload: {
      progress: number;
      status: TaskStatus;
      note: string;
      blockerNote: string;
      updatedBy: string;
      startDate?: string;
      deadline?: string;
    }
  ) => {
    const nowStamp = `${simulatedDate} ${new Date()
      .toTimeString()
      .slice(0, 5)}`;

    const appendAuditEntry = (
      existing: ActionTask,
      action: string,
      detail: string
    ): TaskAuditEntry[] => {
      const entry: TaskAuditEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowStamp,
        actorName: activeActorName,
        actorRole: activeActorRole,
        action,
        detail,
      };
      return [entry, ...(existing.auditTrail || [])].slice(0, 50);
    };

    setTasks((prev) =>
      recalculateDependentTasks(
        prev.map((t) => {
          if (t.id !== taskId) return t;
          const newLog = {
            id: `log-${Date.now()}`,
            timestamp: nowStamp,
            updatedBy: payload.updatedBy,
            previousProgress: t.progress,
            newProgress: payload.progress,
            status: payload.status,
            note: payload.note,
          };
          const nextStart = payload.startDate || t.startDate;
          const nextDeadline = payload.deadline || t.deadline;
          const dateChanged = nextStart !== t.startDate || nextDeadline !== t.deadline;
          return {
            ...t,
            progress: payload.progress,
            status: payload.status,
            startDate: nextStart,
            deadline: nextDeadline,
            baselineStartDate: t.baselineStartDate || t.startDate,
            baselineDeadline: t.baselineDeadline || t.deadline,
            lastUpdateNote: payload.note,
            blockerNote: payload.blockerNote || undefined,
            lastUpdatedBy: payload.updatedBy,
            lastUpdatedAt: nowStamp,
            logs: [newLog, ...t.logs],
            auditTrail: dateChanged
              ? appendAuditEntry(
                  t,
                  "Ubah Jadwal",
                  `Jadwal berubah dari ${t.startDate}–${t.deadline} menjadi ${nextStart}–${nextDeadline}.`
                )
              : t.auditTrail,
          };
        }),
        projectConfig.workdays
      )
    );
    setUpdatingTask(null);
    setUpdatingTaskInitialTab("progress");
    showToast(`Realisasi & jadwal ${taskId} diperbarui (${payload.progress}%).`);
  };

  const makeAuditEntry = (action: string, detail: string): TaskAuditEntry => ({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: `${simulatedDate} ${new Date().toTimeString().slice(0, 5)}`,
    actorName: activeActorName,
    actorRole: activeActorRole,
    action,
    detail,
  });

  const handleUpdateSharedGoal = (goal: string) => {
    setProjectConfig((prev) => ({ ...prev, sharedGoal: goal }));
    showToast("Tujuan bersama proyek diperbarui.");
  };

  const handleSaveKpis = (nextKpis: ProjectKpi[]) => {
    setProjectConfig((prev) => ({ ...prev, kpis: nextKpis }));
    showToast("Target KPI proyek berhasil disimpan.");
  };

  const handleApproveTask = (
    taskId: string,
    decision: "approved" | "revision_requested" | "pending_approval",
    note?: string
  ) => {
    const nowStamp = `${simulatedDate} ${new Date().toTimeString().slice(0, 5)}`;
    const targetTask = tasks.find((t) => t.id === taskId);
    const label =
      decision === "approved"
        ? "Disetujui"
        : decision === "revision_requested"
        ? "Minta Revisi"
        : "Ajukan Review";
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              approvalStatus: decision,
              approvalNote: decision === "revision_requested" ? note : undefined,
              approvedBy: decision === "approved" ? activeActorName : t.approvedBy,
              approvedAt: decision === "approved" ? nowStamp : t.approvedAt,
              auditTrail: [
                makeAuditEntry(label, note || `Status persetujuan diubah ke ${label}.`),
                ...(t.auditTrail || []),
              ].slice(0, 50),
            }
          : t
      )
    );
    if (targetTask) {
      handlePushNotification({
        severity: decision === "revision_requested" ? "warning" : "info",
        recipientName: targetTask.pic,
        department: targetTask.department,
        taskIds: [taskId],
        title: `${label}: ${targetTask.id}`,
        message: note || `Rencana kerja "${targetTask.title}" berstatus ${label} oleh ${activeActorName}.`,
        channels: ["in-app"],
      });
    }
    showToast(`Status persetujuan ${taskId}: ${label}.`);
  };

  const handleIssueIntervention = (
    taskId: string,
    payload: { level: "attention" | "red_flag"; directive: string; notifyTeam: boolean }
  ) => {
    const nowStamp = `${simulatedDate} ${new Date().toTimeString().slice(0, 5)}`;
    const targetTask = tasks.find((t) => t.id === taskId);
    const levelLabel = payload.level === "red_flag" ? "Red Flag Kritis" : "Perhatian Leader";
    const nextIntervention = {
      active: true,
      level: payload.level,
      directive: payload.directive,
      requestedBy: activeActorName,
      requestedAt: nowStamp,
      recoveryPlan: targetTask?.intervention?.recoveryPlan,
      recoveryTargetDate: targetTask?.intervention?.recoveryTargetDate,
      recoverySubmittedBy: targetTask?.intervention?.recoverySubmittedBy,
      recoverySubmittedAt: targetTask?.intervention?.recoverySubmittedAt,
    };
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              intervention: nextIntervention,
              auditTrail: [
                makeAuditEntry(`Intervensi (${levelLabel})`, payload.directive),
                ...(t.auditTrail || []),
              ].slice(0, 50),
            }
          : t
      )
    );
    setUpdatingTask((curr) =>
      curr && curr.id === taskId
        ? {
            ...curr,
            intervention: nextIntervention,
            auditTrail: [
              makeAuditEntry(`Intervensi (${levelLabel})`, payload.directive),
              ...(curr.auditTrail || []),
            ].slice(0, 50),
          }
        : curr
    );

    if (targetTask && payload.notifyTeam) {
      const picMember = teamMembers.find(
        (m) => m.name.trim().toLowerCase() === targetTask.pic.trim().toLowerCase()
      );
      const channels: TeamNotification["channels"] = ["in-app", "browser"];
      if (picMember?.email) channels.push("email");
      if (picMember?.phone) channels.push("whatsapp");

      handlePushNotification({
        severity: payload.level === "red_flag" ? "critical" : "warning",
        recipientName: targetTask.pic,
        recipientEmail: picMember?.email,
        recipientPhone: picMember?.phone,
        department: targetTask.department,
        taskIds: [taskId],
        title: `[${levelLabel}] ${targetTask.title}`,
        message: `${activeActorName}: ${payload.directive}`,
        channels,
      });

      // Best-effort auto dispatch via Resend / Fonnte if configured & contact exists
      if (isAdminOrAbove && picMember?.email) {
        void fetch("/api/email/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: picMember.email,
            recipientName: targetTask.pic,
            department: targetTask.department,
            projectTitle: projectConfig.projectTitle,
            urgency: payload.level === "red_flag" ? "Kritis" : "Peringatan",
            title: `[${levelLabel}] Arahan Intervensi — ${targetTask.title}`,
            message: `${activeActorName} memberikan arahan intervensi pada tugas ${targetTask.id} (${targetTask.title}):\n\n${payload.directive}\n\nMohon segera masuk ke LaunchTrack untuk memperbarui progres & mengisi Recovery Plan.`,
          }),
        }).catch(() => {});
      }
      if (isAdminOrAbove && picMember?.phone) {
        void fetch("/api/whatsapp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target: picMember.phone,
            recipientName: targetTask.pic,
            department: targetTask.department,
            projectTitle: projectConfig.projectTitle,
            urgency: payload.level === "red_flag" ? "Kritis" : "Peringatan",
            title: `[${levelLabel}] ${targetTask.title}`,
            message: `Arahan intervensi dari ${activeActorName} (${targetTask.id}): ${payload.directive}. Mohon segera update progres & isi Recovery Plan di LaunchTrack.`,
          }),
        }).catch(() => {});
      }
    }

    showToast(`Intervensi ${levelLabel} dikirim untuk ${taskId}.`);
  };

  const handleSubmitRecoveryPlan = (
    taskId: string,
    payload: { recoveryPlan: string; recoveryTargetDate: string }
  ) => {
    const nowStamp = `${simulatedDate} ${new Date().toTimeString().slice(0, 5)}`;
    const targetTask = tasks.find((t) => t.id === taskId);
    const nextIntervention = {
      active: targetTask?.intervention?.active ?? true,
      level: targetTask?.intervention?.level ?? ("attention" as const),
      directive:
        targetTask?.intervention?.directive || "Rencana pemulihan diajukan secara proaktif.",
      requestedBy: targetTask?.intervention?.requestedBy || activeActorName,
      requestedAt: targetTask?.intervention?.requestedAt || nowStamp,
      recoveryPlan: payload.recoveryPlan,
      recoveryTargetDate: payload.recoveryTargetDate,
      recoverySubmittedBy: activeActorName,
      recoverySubmittedAt: nowStamp,
    };
    const audit = makeAuditEntry(
      "Recovery Plan",
      `${payload.recoveryPlan} (Target: ${payload.recoveryTargetDate})`
    );
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              intervention: nextIntervention,
              auditTrail: [audit, ...(t.auditTrail || [])].slice(0, 50),
            }
          : t
      )
    );
    setUpdatingTask((curr) =>
      curr && curr.id === taskId
        ? {
            ...curr,
            intervention: nextIntervention,
            auditTrail: [audit, ...(curr.auditTrail || [])].slice(0, 50),
          }
        : curr
    );
    showToast(`Recovery Plan untuk ${taskId} berhasil disimpan.`);
  };

  const handleResolveIntervention = (taskId: string) => {
    const nowStamp = `${simulatedDate} ${new Date().toTimeString().slice(0, 5)}`;
    const audit = makeAuditEntry("Intervensi Selesai", "Isu intervensi dinyatakan selesai.");
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !t.intervention) return t;
        return {
          ...t,
          intervention: {
            ...t.intervention,
            active: false,
            resolvedAt: nowStamp,
            resolvedBy: activeActorName,
          },
          auditTrail: [audit, ...(t.auditTrail || [])].slice(0, 50),
        };
      })
    );
    setUpdatingTask((curr) =>
      curr && curr.id === taskId && curr.intervention
        ? {
            ...curr,
            intervention: {
              ...curr.intervention,
              active: false,
              resolvedAt: nowStamp,
              resolvedBy: activeActorName,
            },
            auditTrail: [audit, ...(curr.auditTrail || [])].slice(0, 50),
          }
        : curr
    );
    showToast(`Intervensi ${taskId} telah diselesaikan.`);
  };

  const handleAddTaskComment = (
    taskId: string,
    comment: Omit<TaskComment, "id" | "createdAt">
  ) => {
    const entry: TaskComment = {
      ...comment,
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, comments: [...(t.comments || []), entry] } : t
      )
    );
    setUpdatingTask((curr) =>
      curr && curr.id === taskId
        ? { ...curr, comments: [...(curr.comments || []), entry] }
        : curr
    );
    showToast(`Komentar ditambahkan oleh ${comment.authorName}.`);
  };

  const handleLockBaseline = () => {
    const lockedAt = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) => ({
        ...t,
        baselineStartDate: t.startDate,
        baselineDeadline: t.deadline,
      }))
    );
    setProjectConfig({ ...projectConfig, baselineLockedAt: lockedAt });
    showToast("Baseline jadwal berhasil dikunci untuk seluruh rencana kerja.");
  };

  const handleAddMember = (member: Omit<TeamMember, "id">, targetProjectId?: string) => {
    const entry: TeamMember = {
      ...member,
      id: `mbr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    const destId =
      targetProjectId && projects.some((p) => p.id === targetProjectId)
        ? targetProjectId
        : activeProjectId;
    setStore((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === destId
          ? {
              ...p,
              teamMembers: [...(p.teamMembers || []), entry],
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
    }));
    showToast(`Personel "${member.name}" ditambahkan ke tim.`);
  };

  const handleUpdateMember = (updated: TeamMember) => {
    const prevMember = (activeProject.teamMembers || []).find(
      (m) => m.id === updated.id
    );
    const oldName = prevMember?.name;
    const renamed = oldName && oldName !== updated.name;
    updateActiveProject((p) => ({
      ...p,
      teamMembers: (p.teamMembers || []).map((m) =>
        m.id === updated.id ? updated : m
      ),
      tasks: renamed
        ? p.tasks.map((t) => ({
            ...t,
            pic: t.pic === oldName ? updated.name : t.pic,
            assignees: t.assignees?.map((a) => (a === oldName ? updated.name : a)),
          }))
        : p.tasks,
    }));
    showToast(`Data personel "${updated.name}" diperbarui.`);
  };

  const handleDeleteMember = (id: string) => {
    updateActiveProject((p) => ({
      ...p,
      teamMembers: (p.teamMembers || []).filter((m) => m.id !== id),
    }));
    showToast("Anggota tim dihapus.");
  };

  const handleReassignTask = (taskId: string, newPic: string) => {
    const cleanPic = newPic.trim();
    if (!cleanPic) return;
    const nowStamp = `${simulatedDate} ${new Date().toTimeString().slice(0, 5)}`;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const oldPic = t.pic;
        const newLog = {
          id: `log-realloc-${Date.now()}`,
          timestamp: nowStamp,
          updatedBy: "Agen AI Manajer",
          previousProgress: t.progress,
          newProgress: t.progress,
          status: t.status,
          note: `Realokasi PIC dari "${oldPic}" ke "${cleanPic}" atas rekomendasi penyeimbangan beban kerja Agen AI.`,
        };
        return {
          ...t,
          pic: cleanPic,
          lastUpdatedBy: activeActorName,
          lastUpdatedAt: nowStamp,
          lastUpdateNote: newLog.note,
          logs: [newLog, ...t.logs],
          auditTrail: [
            makeAuditEntry("Realokasi PIC", `PIC diubah dari "${oldPic}" ke "${cleanPic}".`),
            ...(t.auditTrail || []),
          ].slice(0, 50),
        };
      })
    );
    showToast(`Tugas ${taskId} berhasil direalokasikan ke ${cleanPic}.`);
  };

  const handlePushNotification = (
    notif: Omit<TeamNotification, "id" | "createdAt" | "read">
  ) => {
    const entry: TeamNotification = {
      ...notif,
      id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    updateActiveProject((p) => ({
      ...p,
      notifications: [entry, ...(p.notifications || [])].slice(0, 100),
    }));
    if (
      notif.channels.includes("browser") &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(notif.title, {
          body: `${notif.recipientName} (${notif.department}): ${notif.message.slice(0, 180)}`,
        });
      } catch {
        // Ignore browser notification failure
      }
    }
  };

  const handleMarkNotifRead = (id: string) => {
    updateActiveProject((p) => ({
      ...p,
      notifications: (p.notifications || []).map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  };

  const handleMarkAllNotifsRead = () => {
    updateActiveProject((p) => ({
      ...p,
      notifications: (p.notifications || []).map((n) => ({ ...n, read: true })),
    }));
  };

  const handleDeleteNotif = (id: string) => {
    updateActiveProject((p) => ({
      ...p,
      notifications: (p.notifications || []).filter((n) => n.id !== id),
    }));
  };

  const handleQuickProgressChange = (taskId: string, newProgress: number) => {
    const nowStamp = `${simulatedDate} ${new Date()
      .toTimeString()
      .slice(0, 5)}`;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        let nextStatus = t.status;
        if (newProgress === 100) nextStatus = "Completed";
        else if (newProgress === 0 && t.status === "Completed")
          nextStatus = "Not Started";
        else if (newProgress > 0 && t.status === "Not Started")
          nextStatus = "In Progress";
        return {
          ...t,
          progress: newProgress,
          status: nextStatus,
          lastUpdatedAt: nowStamp,
        };
      })
    );
  };

  const handleSubmitTaskForm = (
    data: Omit<ActionTask, "id" | "logs" | "lastUpdatedAt" | "lastUpdatedBy">,
    existingId?: string,
    targetProjectId?: string
  ) => {
    if (!existingId && isPlaceholderProject) {
      showToast("Buat proyek utama terlebih dahulu melalui Mulai Project Baru.", "error");
      return;
    }

    const nowStamp = `${simulatedDate} ${new Date()
      .toTimeString()
      .slice(0, 5)}`;

    if (existingId) {
      const targetExisting = tasks.find((t) => t.id === existingId);
      if (isDeptLead && lockedDept && targetExisting && targetExisting.department !== lockedDept) {
        showToast("Kepala Divisi hanya dapat mengubah rencana divisinya sendiri.", "error");
        return;
      }
      if (data.department !== ALL_TEAM_DEPARTMENT && !departments.includes(data.department)) {
        setDepartments((prev) => [...prev, data.department]);
      }
      const nextApproval = isDeptLead
        ? "pending_approval"
        : targetExisting?.approvalStatus || "approved";
      setTasks((prev) =>
        recalculateDependentTasks(
          prev.map((t) =>
            t.id === existingId
              ? {
                  ...t,
                  ...data,
                  department: isDeptLead && lockedDept ? lockedDept : data.department,
                  approvalStatus: nextApproval,
                  lastUpdatedAt: nowStamp,
                  auditTrail: [
                    makeAuditEntry(
                      "Edit Rencana",
                      `Detail/jadwal diubah (${data.startDate} – ${data.deadline}, Bobot ${data.weight || 1}x).`
                    ),
                    ...(t.auditTrail || []),
                  ].slice(0, 50),
                }
              : t
          ),
          projectConfig.workdays
        )
      );
      showToast(`Rencana kerja ${existingId} diperbarui.`);
    } else {
      const destProjectId =
        targetProjectId && projects.some((p) => p.id === targetProjectId)
          ? targetProjectId
          : activeProjectId;
      const destProject = projects.find((p) => p.id === destProjectId) ?? activeProject;
      const destStamp = `${destProject.simulatedDate || simulatedDate} ${new Date()
        .toTimeString()
        .slice(0, 5)}`;
      const effectiveDept = isDeptLead && lockedDept ? lockedDept : data.department;
      const newId = generateUniqueTaskId(effectiveDept, destProject.tasks);
      const newTask: ActionTask = {
        ...data,
        department: effectiveDept,
        approvalStatus: isDeptLead ? "pending_approval" : "approved",
        id: newId,
        baselineStartDate: data.baselineStartDate || data.startDate,
        baselineDeadline: data.baselineDeadline || data.deadline,
        comments: [],
        auditTrail: [
          makeAuditEntry(
            isDeptLead ? "Usulan Rencana" : "Rencana Baru",
            isDeptLead
              ? `Diajukan Kepala Divisi ${effectiveDept} untuk ditinjau Project Leader.`
              : `Dibuat oleh ${activeActorName} (${activeActorRole}).`
          ),
        ],
        lastUpdatedBy: activeActorName !== "Manajemen / PMO" ? activeActorName : data.pic,
        lastUpdatedAt: destStamp,
        logs: [],
      };
      setStore((prev) => ({
        ...prev,
        activeProjectId: destProjectId,
        projects: prev.projects.map((p) => {
          if (p.id !== destProjectId) return p;
          const nextDepts =
            data.department === ALL_TEAM_DEPARTMENT ||
            p.departments.includes(data.department)
              ? p.departments
              : [...p.departments, data.department];
          return {
            ...p,
            departments: nextDepts,
            tasks: recalculateDependentTasks(
              [newTask, ...p.tasks],
              p.config.workdays
            ),
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
      if (destProjectId !== activeProjectId) {
        setActiveScope("ALL");
        setPhaseFilter("ALL");
      }
      showToast(
        `Rencana kerja baru ditambahkan ke "${destProject.config.projectTitle}" (${newId}).`
      );
    }
    setTaskFormOpen(false);
    setEditingTask(null);
  };

  const handleDeleteTask = (taskId: string) => {
    const deletedTask = tasks.find((t) => t.id === taskId);
    const deletedIndex = tasks.findIndex((t) => t.id === taskId);
    setTasks((prev) =>
      recalculateDependentTasks(
        prev.filter((t) => t.id !== taskId),
        projectConfig.workdays
      )
    );
    if (deletedTask) {
      showToast(`Rencana kerja ${taskId} dihapus.`, "success", () => {
        setTasks((prev) => {
          if (prev.some((t) => t.id === deletedTask.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(deletedIndex, next.length), 0, deletedTask);
          return next;
        });
        setToast(null);
      });
    } else {
      showToast(`Rencana kerja ${taskId} dihapus.`);
    }
  };

  const handleExportPdf = async () => {
    try {
      const { generateProjectPdfReport } = await import("./utils/generateProjectPdf");
      const fileName = await generateProjectPdfReport({
        config: projectConfig,
        departments,
        tasks,
        simulatedDate,
      });
      showToast(`Laporan PDF "${fileName}" berhasil diunduh.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal membuat laporan PDF.",
        "error"
      );
    }
  };

  const handleExportExcel = async () => {
    try {
      const { exportTasksToExcel } = await import("./utils/excelTasks");
      const fileName = await exportTasksToExcel(
        tasks,
        projectConfig.projectTitle,
        projectConfig.projectCode
      );
      showToast(`File Excel "${fileName}" berhasil diunduh.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengekspor Excel.",
        "error"
      );
    }
  };

  const requestExport = (type: "pdf" | "excel") => {
    if (isPlaceholderProject) {
      showToast(
        t(
          "Buat proyek terlebih dahulu sebelum mengunduh laporan.",
          "Create a project first before downloading a report."
        ),
        "error"
      );
      return;
    }
    setMobileMenuOpen(false);
    setPendingExportType(type);
  };

  const handleConfirmExport = async () => {
    if (!pendingExportType || exportBusy) return;
    const target = pendingExportType;
    setExportBusy(true);
    try {
      if (target === "pdf") {
        await handleExportPdf();
      } else {
        await handleExportExcel();
      }
      setPendingExportType(null);
    } finally {
      setExportBusy(false);
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { importTasksFromExcel } = await import("./utils/excelTasks");
      const { tasks: importedTasks, departments: importedDepts } =
        await importTasksFromExcel(file);
      const mergedDepts = Array.from(new Set([...departments, ...importedDepts]));
      setDepartments(mergedDepts);
      setTasks(importedTasks);
      setDataModalOpen(false);
      showToast(`Berhasil mengimpor ${importedTasks.length} rencana kerja dari Excel.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Format file Excel tidak valid.",
        "error"
      );
    }
  };

  const handleClearAllTasks = (resetDepartments: boolean) => {
    ProjectStore.clearAll();
    const cleanDepts = resetDepartments ? [...DEFAULT_DEPARTMENTS] : [...departments];
    const freshProject = makeEmptyWorkspace(cleanDepts);
    skipNextAutoSaveRef.current = true;
    setStore({
      projects: [freshProject],
      activeProjectId: freshProject.id,
    });
    void (async () => {
      try {
        const token = neonUser ? await loadNeonAccessToken() : null;
        const res = await fetch("/api/neon/projects", {
          method: "DELETE",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) setDbSyncState("synced");
      } catch {
        setDbSyncState("error");
      }
    })();
    setActiveScope("ALL");
    setPhaseFilter("ALL");
    setDataModalOpen(false);
    showToast("Seluruh data proyek berhasil dihapus.");
  };

  const roleLabel = (role: AppSessionUser["role"]) =>
    lang === "en"
      ? role === "super_admin"
        ? "Super Admin"
        : role === "admin"
        ? "Admin"
        : role === "dept_lead"
        ? "Dept Lead"
        : "Member"
      : ROLE_LABELS[role];

  const navSections: Array<{
    key: string;
    title: string;
    items: Array<{
      id: AppView;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeTone?: "alert" | "neutral";
    }>;
  }> = [
    {
      key: "monitor",
      title: t("Pantau & Kendalikan", "Monitor & Control"),
      items: [
        { id: "dashboard", label: t("Ringkasan Eksekutif", "Executive Summary"), icon: LayoutDashboard },
        { id: "tracker", label: t("Rencana Kerja", "Action Plans"), icon: ListTodo },
        {
          id: "ai",
          label: t("Analisis & Pengingat", "Analysis & Reminders"),
          icon: BellRing,
          badge: totalAlerts > 0 ? totalAlerts : undefined,
          badgeTone: "alert",
        },
      ],
    },
    {
      key: "setup",
      title: t("Setup Proyek", "Project Setup"),
      items: [
        {
          id: "members",
          label: t("Member Proyek", "Project Members"),
          icon: Users,
          badge: teamMembers.length > 0 ? teamMembers.length : undefined,
          badgeTone: "neutral",
        },
        ...(isAdminOrAbove
          ? [{ id: "settings" as AppView, label: t("Konfigurasi Proyek", "Project Configuration"), icon: Sliders }]
          : []),
      ],
    },
    {
      key: "system",
      title: t("Sistem & Panduan", "System & Help"),
      items: [
        ...(isSuperAdmin
          ? [{ id: "system-settings" as AppView, label: t("Pengaturan", "Settings"), icon: Settings }]
          : []),
        { id: "guide", label: t("Panduan Sistem", "System Guide"), icon: HelpCircle },
      ],
    },
  ];

  const viewTitle =
    activeView === "dashboard"
      ? t("Ringkasan Eksekutif", "Executive Summary")
      : activeView === "tracker"
      ? trackerMode === "gantt"
        ? t("Timeline & Gantt", "Timeline & Gantt")
        : t("Daftar Rencana Kerja", "Action Plan Tracker")
      : activeView === "members"
      ? t("Member Proyek", "Project Members")
      : activeView === "ai"
      ? t("Analisis & Pengingat", "Analysis & Reminders")
      : activeView === "settings"
      ? t("Konfigurasi Proyek", "Project Configuration")
      : activeView === "system-settings"
      ? t("Pengaturan", "Settings")
      : t("Panduan Sistem", "System Guide");

  const isPlaceholderProject =
    projects.length === 1 &&
    tasks.length === 0 &&
    projectConfig.projectTitle === DEFAULT_PROJECT_CONFIG.projectTitle &&
    projectConfig.projectCode === DEFAULT_PROJECT_CONFIG.projectCode &&
    projectConfig.projectLead === DEFAULT_PROJECT_CONFIG.projectLead;

  const openAddTaskModal = () => {
    if (isPlaceholderProject) {
      showToast(
        "Buat proyek utama terlebih dahulu melalui Mulai Project Baru.",
        "error"
      );
      return;
    }
    setEditingTask(null);
    setTaskFormOpen(true);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/90">
      <div className="px-4 py-4 border-b border-slate-200/80 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
              LT
            </div>
            <div className="min-w-0 leading-none">
              <span className="font-display text-base font-bold tracking-tight text-slate-900 truncate block">
                LaunchTrack
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">
                PMO
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900 shrink-0"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Project Switcher */}
        <div className="space-y-2">
          {isAdminOrAbove && (
            <button
              type="button"
              onClick={() => {
                setNewProjectWizardOpen(true);
                setMobileMenuOpen(false);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {wizardHasDraft
                  ? t("Lanjutkan Draft Project", "Resume Project Draft")
                  : t("Mulai Project Baru", "Start New Project")}
              </span>
              {wizardHasDraft && (
                <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide rounded bg-amber-300 text-slate-900 shrink-0">
                  Draft
                </span>
              )}
            </button>
          )}

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              <span>Project Aktif</span>
              {isAdminOrAbove && projects.length > 1 && confirmDeleteProjectId !== activeProjectId && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProjectId(activeProjectId)}
                  className="text-slate-400 hover:text-red-600 inline-flex items-center gap-0.5 normal-case font-medium"
                  title="Hapus project aktif"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
            <select
              value={activeProjectId}
              disabled={isPlaceholderProject}
              onChange={(e) => handleSwitchProject(e.target.value)}
              aria-label="Pilih Project Aktif"
              className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer disabled:text-slate-400 disabled:cursor-default"
            >
              {isPlaceholderProject ? (
                <option value={activeProjectId}>Belum ada project</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.config.projectTitle} ({p.tasks.length})
                  </option>
                ))
              )}
            </select>

            {confirmDeleteProjectId === activeProjectId && projects.length > 1 && (
              <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 bg-red-50 border border-red-200 rounded-lg text-[11px]">
                <span className="text-red-800 font-medium truncate">
                  Hapus project ini?
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDeleteProject(activeProjectId)}
                    className="px-2 py-0.5 bg-red-600 text-white rounded font-semibold hover:bg-red-700"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProjectId(null)}
                    className="px-1.5 py-0.5 text-slate-600 hover:text-slate-900"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            <div className="pt-0.5 text-center text-[11px] font-medium text-slate-500 whitespace-nowrap">
              {isPlaceholderProject ? "0 Project tersimpan" : `${projects.length} Project tersimpan`}
            </div>
          </div>
        </div>
      </div>

      {/* Go-Live Countdown & Project Calendar Progress */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
        {isPlaceholderProject ? (
          <div className="space-y-1 text-center py-1">
            <div className="text-xs font-semibold text-slate-600">
              Belum ada jadwal aktif
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Klik <strong className="text-slate-600">Mulai Project Baru</strong> untuk mengatur jadwal &amp; target Go-Live.
            </p>
          </div>
        ) : (
          <>
            <div className="text-xs font-medium text-slate-500 truncate">
              Target Go-Live: {formatDateIndo(projectConfig.goLiveDate, true)}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {daysToGoLive}
              </span>
              <span className="text-xs font-medium text-slate-600">
                hari tersisa
              </span>
            </div>
            <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
              {remainingWorkdays} hari kerja · PIC: {projectConfig.projectLead}
            </div>
            <div className="mt-2.5 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                style={{ width: `${periodElapsedPct}%` }}
                className="h-full bg-blue-600 transition-all duration-300"
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
              <span>{formatDateIndo(projectConfig.startDate)}</span>
              <span>
                Hari {elapsedDays}/{totalPeriodDays}
              </span>
              <span>{formatDateIndo(projectConfig.endDate)}</span>
            </div>
          </>
        )}
      </div>

      {/* Navigation */}
      <nav
        className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
        aria-label={t("Navigasi Utama", "Main Navigation")}
      >
        {navSections.map((section) => (
          <div key={section.key} className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {section.title}
            </div>
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => prefetchView(item.id)}
                  onFocus={() => prefetchView(item.id)}
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-blue-50 text-blue-700 font-semibold ring-1 ring-inset ring-blue-600/15"
                      : "text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-blue-600" : "text-slate-400"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === "system-settings" && (
                    <span
                      title={
                        dbSyncState === "error"
                          ? "Status Sistem: Offline / Error"
                          : aiConfigStatus?.configured && dbSyncState === "synced"
                          ? "Status Sistem: Layanan & Database Aktif"
                          : "Status Sistem: Perlu Konfigurasi"
                      }
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        dbSyncState === "error"
                          ? "bg-red-500"
                          : aiConfigStatus?.configured && dbSyncState === "synced"
                          ? "bg-emerald-500"
                          : "bg-amber-400"
                      }`}
                    />
                  )}
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                        item.badgeTone === "neutral"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer Utilities */}
      <div className="px-3 py-4 border-t border-slate-200/80 space-y-1.5 bg-slate-50/40">
        <div className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Utilitas
        </div>
        {isAdminOrAbove && (
          <button
            type="button"
            onClick={() => {
              setDeptModalOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Kelola Divisi</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {departments.length}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => requestExport("pdf")}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>Laporan PDF</span>
        </button>

        <button
          type="button"
          onClick={() => requestExport("excel")}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Ekspor Excel</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => void handleImportExcel(e)}
          className="hidden"
        />
      </div>
    </div>
  );

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network error
    }
    pendingAutoSaveRef.current = false;
    skipNextAutoSaveRef.current = true;
    setDbLoaded(false);
    const fresh = makeEmptyWorkspace();
    setStore({ projects: [fresh], activeProjectId: fresh.id });
    setCurrentUser(null);
    setActiveView("dashboard");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (pwdNew.length < 6) {
      setPwdError("Password baru minimal 6 karakter.");
      return;
    }
    if (pwdNew !== pwdConfirm) {
      setPwdError("Konfirmasi password baru tidak cocok.");
      return;
    }
    setPwdBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: pwdCurrent, newPassword: pwdNew }),
      });
      const data = await res.json();
      if (!res.ok || !data?.user) {
        setPwdError(data?.error || "Gagal mengganti password.");
        return;
      }
      setCurrentUser(data.user as AppSessionUser);
      setChangePwdOpen(false);
      setPwdCurrent("");
      setPwdNew("");
      setPwdConfirm("");
      showToast("Password Anda berhasil diperbarui.");
    } catch {
      setPwdError("Tidak dapat menghubungi server.");
    } finally {
      setPwdBusy(false);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs font-medium text-slate-500">
        {t("Memeriksa sesi login...", "Checking login session...")}
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs font-medium text-slate-500">
            {t("Memuat halaman login...", "Loading sign-in screen...")}
          </div>
        }
      >
        <LoginScreen
          needsBootstrap={needsBootstrap}
          onAuthenticated={(user) => {
            setNeedsBootstrap(false);
            setCurrentUser(user);
            setActiveView("dashboard");
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#f5f7fb] text-slate-900">
      <aside className="hidden lg:block w-[268px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 xl:px-10 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
                aria-label="Buka navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="truncate font-semibold text-slate-700">
                    {isPlaceholderProject
                      ? t("Belum ada project aktif", "No active project")
                      : projectConfig.projectTitle}
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className="truncate">
                    {activeScope === "ALL"
                      ? t("Semua Departemen", "All Departments")
                      : activeScope}
                  </span>
                </div>
                <h1 className="text-lg font-bold text-slate-900 truncate">
                  {viewTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <LanguageSwitch />

              <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                <UserCheck
                  className="w-3.5 h-3.5 text-blue-600 shrink-0"
                  aria-hidden="true"
                />
                <select
                  id="role-dept-select"
                  value={activeScope}
                  aria-label={t("Akses Departemen", "Department Access")}
                  onChange={(e) => setActiveScope(e.target.value as RoleScope)}
                  className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer max-w-[165px] truncate"
                >
                  <option value="ALL">{t("Semua Departemen", "All Departments")}</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setNotifDrawerOpen(true)}
                title="Notifikasi & Push Reminder Tim"
                aria-label="Notifikasi Tim"
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono flex items-center justify-center">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              <span className="hidden sm:block h-5 w-px bg-slate-200" aria-hidden="true" />

              {canPlanTasks && (
                <button
                  type="button"
                  disabled={isPlaceholderProject}
                  title={
                    isPlaceholderProject
                      ? "Buat proyek utama terlebih dahulu melalui Mulai Project Baru"
                      : isDeptLead
                      ? `Tambah usulan rencana divisi ${lockedDept}`
                      : "Tambah rencana kerja baru"
                  }
                  onClick={openAddTaskModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{t("Tambah Rencana", "Add Plan")}</span>
                </button>
              )}

              {/* Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {(currentUser.name || "U")
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase() ?? "")
                      .join("") || "U"}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 max-w-[120px] truncate">
                    {currentUser.name}
                  </span>
                  <span
                    className={`hidden sm:inline text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
                      currentUser.role === "super_admin"
                        ? "bg-purple-50 text-purple-700 border-purple-200"
                        : currentUser.role === "admin"
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : currentUser.role === "dept_lead"
                        ? "bg-teal-50 text-teal-700 border-teal-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {roleLabel(currentUser.role)}
                  </span>
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-slate-100">
                      <div className="font-bold text-slate-900 truncate">{currentUser.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{currentUser.email}</div>
                      <div className="text-[10px] font-semibold text-blue-700 mt-0.5">
                        {roleLabel(currentUser.role)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setPwdError(null);
                        setChangePwdOpen(true);
                      }}
                      className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                      <span>{t("Ganti Password", "Change Password")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full px-3 py-2 text-left text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6">
          {currentUser.mustChangePassword && (
            <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <span>
                Anda sedang menggunakan password sementara. Demi keamanan, segera perbarui password Anda.
              </span>
              <button
                type="button"
                onClick={() => {
                  setPwdError(null);
                  setChangePwdOpen(true);
                }}
                className="px-3 py-1 font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 cursor-pointer"
              >
                Ganti Password Sekarang
              </button>
            </div>
          )}
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center text-xs font-medium text-slate-500">
                Memuat tampilan...
              </div>
            }
          >
          {isPlaceholderProject &&
            activeView !== "system-settings" &&
            activeView !== "guide" && (
              <section className="max-w-3xl mx-auto py-10 px-4">
                <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm p-6 sm:p-8 text-center space-y-6">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
                    <FolderPlus className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-slate-900">
                      {t("Belum Ada Proyek Aktif", "No Active Project Yet")}
                    </h2>
                    <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                      {isAdminOrAbove
                        ? t(
                            "Ikuti 4 langkah berurutan di bawah untuk menyiapkan proyek baru secara lengkap tanpa berpindah-pindah halaman.",
                            "Follow the 4 sequential steps below to set up a new project cleanly without jumping across pages."
                          )
                        : t(
                            "Belum ada proyek yang dibuat. Silakan hubungi Admin atau Super Admin untuk membuat proyek pertama.",
                            "No project has been created yet. Please contact your Admin or Super Admin to create the first project."
                          )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-left">
                    {[
                      {
                        step: "01",
                        title: t("Pengaturan Project", "Project Setup"),
                        desc: t("Identitas, jadwal & divisi", "Identity, timeline & divisions"),
                      },
                      {
                        step: "02",
                        title: t("Tujuan & KPI", "Goals & KPIs"),
                        desc: t("Target bersama & bobot KPI", "Shared goal & KPI weights"),
                      },
                      {
                        step: "03",
                        title: t("Activity Plan", "Action Plans"),
                        desc: t("Daftar tugas & Predecessor", "Tasks & Predecessors"),
                      },
                      {
                        step: "04",
                        title: t("Pantau & AI", "Monitor & AI"),
                        desc: t("Progres, review & notifikasi", "Progress, review & alerts"),
                      },
                    ].map((s) => (
                      <div
                        key={s.step}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5"
                      >
                        <div className="text-[10px] font-mono font-bold text-blue-600">
                          {s.step}
                        </div>
                        <div className="text-xs font-semibold text-slate-900">
                          {s.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{s.desc}</div>
                      </div>
                    ))}
                  </div>

                  {isAdminOrAbove && (
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setNewProjectWizardOpen(true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs cursor-pointer transition-colors"
                      >
                        <FolderPlus className="w-4 h-4" />
                        <span>
                          {wizardHasDraft
                            ? t("Lanjutkan Draft Project", "Resume Project Draft")
                            : t("Mulai Project Baru", "Start New Project")}
                        </span>
                      </button>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setActiveView("system-settings")}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>{t("Pengaturan Sistem", "System Settings")}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

          {!isPlaceholderProject && activeView === "dashboard" && (
            <ExecutiveDashboard
              metrics={metrics}
              tasks={tasks}
              departments={departments}
              activeScope={activeScope}
              simulatedDate={simulatedDate}
              projectConfig={projectConfig}
              teamMembersCount={teamMembers.length}
              canManageSharedKpi={isAdminOrAbove}
              editableKpiDepartment={lockedDept}
              onUpdateSharedGoal={isAdminOrAbove ? handleUpdateSharedGoal : undefined}
              onSaveKpis={canPlanTasks ? handleSaveKpis : undefined}
              onOpenInterventionModal={
                isAdminOrAbove
                  ? (task) => {
                      setUpdatingTaskInitialTab("intervention");
                      setUpdatingTask(task);
                    }
                  : undefined
              }
              onSelectDepartment={(dept: Department) => setActiveScope(dept)}
              onSelectPhase={(phase: PmbokPhase) => {
                setPhaseFilter(phase);
                setTrackerMode("table");
                setActiveView("tracker");
              }}
              onOpenUpdateModal={(task) => {
                setUpdatingTaskInitialTab("progress");
                setUpdatingTask(task);
              }}
              onNavigateView={(v) => setActiveView(v)}
            />
          )}

          {!isPlaceholderProject && activeView === "tracker" &&
            (trackerMode === "table" ? (
              <ActionPlanTracker
                tasks={tasks}
                departments={departments}
                activeScope={activeScope}
                simulatedDate={simulatedDate}
                projectConfig={projectConfig}
                initialPhaseFilter={phaseFilter}
                onClearInitialPhaseFilter={() => setPhaseFilter("ALL")}
                onOpenAddModal={openAddTaskModal}
                onOpenEditModal={(task) => {
                  setEditingTask(task);
                  setTaskFormOpen(true);
                }}
                onOpenUpdateModal={(task) => {
                  setUpdatingTaskInitialTab("progress");
                  setUpdatingTask(task);
                }}
                onQuickProgressChange={handleQuickProgressChange}
                onDeleteTask={handleDeleteTask}
                onLockBaseline={isAdminOrAbove ? handleLockBaseline : undefined}
                canManageTasks={canPlanTasks}
                isLeader={isAdminOrAbove}
                lockedDepartment={lockedDept}
                hasActiveProject={!isPlaceholderProject}
                onApproveTask={handleApproveTask}
                onOpenInterventionModal={(task) => {
                  setUpdatingTaskInitialTab("intervention");
                  setUpdatingTask(task);
                }}
                onSwitchToTimeline={() => setTrackerMode("gantt")}
              />
            ) : (
              <TimelineGantt
                tasks={tasks}
                departments={departments}
                activeScope={activeScope}
                simulatedDate={simulatedDate}
                projectConfig={projectConfig}
                onOpenUpdateModal={(task) => {
                  setUpdatingTaskInitialTab("progress");
                  setUpdatingTask(task);
                }}
                onOpenAddModal={openAddTaskModal}
                hasActiveProject={!isPlaceholderProject}
                onSwitchToTable={() => setTrackerMode("table")}
              />
            ))}

          {!isPlaceholderProject && activeView === "members" && (
            <ProjectMembersView
              projectTitle={projectConfig.projectTitle}
              members={teamMembers}
              departments={departments}
              tasks={tasks}
              currentUser={currentUser}
              readOnly={!isAdminOrAbove}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onDeleteMember={handleDeleteMember}
              onOpenUpdateModal={(task) => {
                setUpdatingTaskInitialTab("progress");
                setUpdatingTask(task);
              }}
            />
          )}

          {!isPlaceholderProject && activeView === "ai" && (
            <AiMonitoringPanel
              projectId={activeProjectId}
              tasks={tasks}
              activeScope={activeScope}
              simulatedDate={simulatedDate}
              projectConfig={projectConfig}
              teamMembers={teamMembers}
              aiConfigStatus={aiConfigStatus}
              onOpenAiProviderModal={
                isSuperAdmin ? () => setAiProviderModalOpen(true) : undefined
              }
              onPushNotification={handlePushNotification}
              onReassignTask={isAdminOrAbove ? handleReassignTask : undefined}
              onOpenUpdateModal={(task) => setUpdatingTask(task)}
            />
          )}

          {!isPlaceholderProject && activeView === "settings" && isAdminOrAbove && (
            <ProjectSettings
              config={projectConfig}
              departmentsCount={departments.length}
              tasksCount={tasks.length}
              onSaveConfig={handleSaveProjectConfig}
              onOpenDeptManager={() => setDeptModalOpen(true)}
            />
          )}

          {activeView === "system-settings" && isSuperAdmin && (
            <SystemSettingsView
              currentUser={currentUser}
              departments={departments}
              aiConfigStatus={aiConfigStatus}
              dbSyncState={dbSyncState}
              neonUser={neonUser}
              realtimeStatus={realtimeStatus}
              neonSyncing={neonSyncing}
              tasksCount={tasks.length}
              projectsCount={projects.length}
              onOpenAiProviderModal={() => setAiProviderModalOpen(true)}
              onOpenNeonModal={() => setNeonModalOpen(true)}
              onSyncNeonNow={() => void handleSyncToNeon()}
              onExportPdf={() => requestExport("pdf")}
              onExportExcel={() => requestExport("excel")}
              onImportExcelClick={() => fileInputRef.current?.click()}
              onClearAllTasks={() => handleClearAllTasks(true)}
            />
          )}

          {activeView === "guide" && (
            <UserGuide
              onOpenNewProject={() => setNewProjectWizardOpen(true)}
              onOpenAddTask={openAddTaskModal}
              onOpenDeptManager={() => setDeptModalOpen(true)}
              onOpenResetModal={() => setActiveView("system-settings")}
              onGoToView={(v) => setActiveView(v)}
            />
          )}
          </Suspense>
        </main>
        <footer
          data-no-translate="true"
          className="mt-auto border-t border-slate-200/80 bg-white/80 px-4 sm:px-6 lg:px-8 xl:px-10 py-3.5 text-[11px] text-slate-500"
        >
          <div className="flex flex-col sm:flex-row items-center justify-between gap-1.5">
            <span>© 2026 Mobeng — Product &amp; Service Development. All rights reserved.</span>
            <span className="text-slate-400">LaunchTrack · Project Management Office</span>
          </div>
        </footer>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-24 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-xs font-medium ${
            toast.tone === "error"
              ? "bg-red-50 text-red-800 border-red-200"
              : "bg-slate-900 text-white border-slate-800"
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              toast.tone === "error" ? "text-red-600" : "text-emerald-400"
            }`}
          />
          <span>{toast.message}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={toast.undoAction}
              className="ml-2 px-2 py-0.5 text-[11px] font-semibold rounded bg-white/15 hover:bg-white/25 text-white transition-colors"
            >
              Urungkan
            </button>
          )}
        </div>
      )}

      {updatingTask && (
        <Suspense fallback={null}>
          <UpdateProgressModal
            task={updatingTask}
            simulatedDate={simulatedDate}
            currentActorName={activeActorName}
            currentActorRole={activeActorRole}
            teamMembers={teamMembers}
            workdaysMode={projectConfig.workdays}
            initialTab={updatingTaskInitialTab}
            canIssueIntervention={isAdminOrAbove}
            onIssueIntervention={handleIssueIntervention}
            onSubmitRecoveryPlan={handleSubmitRecoveryPlan}
            onResolveIntervention={handleResolveIntervention}
            onAddComment={handleAddTaskComment}
            onClose={() => {
              setUpdatingTask(null);
              setUpdatingTaskInitialTab("progress");
            }}
            onSave={handleSaveProgress}
          />
        </Suspense>
      )}

      {taskFormOpen && (
        <Suspense fallback={null}>
          <TaskFormModal
            isOpen={taskFormOpen}
            editingTask={editingTask}
            projects={isPlaceholderProject ? [] : projects}
            activeProjectId={isPlaceholderProject ? "" : activeProjectId}
            existingTasks={tasks}
            departments={departments}
            teamMembers={teamMembers}
            defaultDepartment={
              lockedDept || (activeScope === "ALL" ? departments[0] || "Operation" : activeScope)
            }
            projectConfig={projectConfig}
            lockedDepartment={lockedDept}
            onQuickAddDepartment={handleAddDepartment}
            onQuickAddMember={handleAddMember}
            onClose={() => {
              setTaskFormOpen(false);
              setEditingTask(null);
            }}
            onSubmit={handleSubmitTaskForm}
          />
        </Suspense>
      )}

      {deptModalOpen && (
        <Suspense fallback={null}>
          <DepartmentModal
            isOpen={deptModalOpen}
            departments={departments}
            tasks={tasks}
            onClose={() => setDeptModalOpen(false)}
            onAddDepartment={handleAddDepartment}
            onRenameDepartment={handleRenameDepartment}
            onRemoveDepartment={handleRemoveDepartment}
          />
        </Suspense>
      )}

      {dataModalOpen && (
        <Suspense fallback={null}>
          <DataManagementModal
            isOpen={dataModalOpen}
            totalTasks={tasks.length}
            onClose={() => setDataModalOpen(false)}
            onExportExcel={() => {
              setDataModalOpen(false);
              requestExport("excel");
            }}
            onImportClick={() => fileInputRef.current?.click()}
            onClearAll={handleClearAllTasks}
          />
        </Suspense>
      )}

      {newProjectWizardOpen && (
        <Suspense fallback={null}>
          <NewProjectWizard
            isOpen={newProjectWizardOpen}
            existingProjects={projects}
            onClose={() => setNewProjectWizardOpen(false)}
            onCreateProject={handleCreateProject}
          />
        </Suspense>
      )}

      {neonModalOpen && (
        <Suspense fallback={null}>
          <NeonAuthModal
            isOpen={neonModalOpen}
            onClose={() => setNeonModalOpen(false)}
            user={neonUser}
            realtimeStatus={realtimeStatus}
            isSyncing={neonSyncing}
            onAuthChanged={() => setAuthRefreshKey((k) => k + 1)}
            onSyncNow={() => void handleSyncToNeon()}
          />
        </Suspense>
      )}

      {aiProviderModalOpen && (
        <Suspense fallback={null}>
          <AiProviderModal
            isOpen={aiProviderModalOpen}
            onClose={() => setAiProviderModalOpen(false)}
            onStatusChange={(next) => setAiConfigStatus(next)}
          />
        </Suspense>
      )}

      {notifDrawerOpen && (
        <Suspense fallback={null}>
          <NotificationDrawer
            isOpen={notifDrawerOpen}
            notifications={notifications}
            onClose={() => setNotifDrawerOpen(false)}
            onMarkRead={handleMarkNotifRead}
            onMarkAllRead={handleMarkAllNotifsRead}
            onDelete={handleDeleteNotif}
          />
        </Suspense>
      )}

      {pendingExportType !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-confirm-title"
          onClick={() => {
            if (!exportBusy) setPendingExportType(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                {pendingExportType === "pdf" ? (
                  <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <h2
                  id="export-confirm-title"
                  className="text-sm font-bold text-slate-900 truncate"
                >
                  {pendingExportType === "pdf"
                    ? t("Konfirmasi Unduh Laporan PDF", "Confirm PDF Report Download")
                    : t("Konfirmasi Unduh File Excel", "Confirm Excel File Download")}
                </h2>
              </div>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => setPendingExportType(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-50"
                aria-label={t("Tutup dialog konfirmasi", "Close confirmation dialog")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {pendingExportType === "pdf"
                  ? t(
                      "Apakah Anda yakin ingin membuat dan mengunduh Laporan Eksekutif PDF untuk proyek ini?",
                      "Are you sure you want to generate and download the PDF Executive Report for this project?"
                    )
                  : t(
                      "Apakah Anda yakin ingin mengekspor dan mengunduh file Excel (.xlsx) rencana kerja untuk proyek ini?",
                      "Are you sure you want to export and download the action plan Excel (.xlsx) file for this project?"
                    )}
              </p>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">{t("Proyek", "Project")}</span>
                  <span className="font-semibold text-slate-900 text-right truncate">
                    {projectConfig.projectTitle}
                    {projectConfig.projectCode ? ` (${projectConfig.projectCode})` : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">{t("Format File", "File Format")}</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {pendingExportType === "pdf" ? "PDF (.pdf)" : "Excel (.xlsx)"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">{t("Jumlah Rencana Kerja", "Action Plans")}</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {tasks.length}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={exportBusy}
                  onClick={() => setPendingExportType(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {t("Batal", "Cancel")}
                </button>
                <button
                  type="button"
                  disabled={exportBusy}
                  onClick={() => void handleConfirmExport()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {exportBusy
                      ? t("Menyiapkan file...", "Preparing file...")
                      : pendingExportType === "pdf"
                      ? t("Ya, Unduh PDF", "Yes, Download PDF")
                      : t("Ya, Unduh Excel", "Yes, Download Excel")}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {changePwdOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Ganti Password</h2>
              <button
                type="button"
                onClick={() => setChangePwdOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup modal password"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleChangePassword(e)} className="p-5 space-y-3">
              {pwdError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {pwdError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Saat Ini
                </label>
                <input
                  type="password"
                  required
                  value={pwdCurrent}
                  onChange={(e) => setPwdCurrent(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Baru (min. 6 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwdNew}
                  onChange={(e) => setPwdNew(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setChangePwdOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {pwdBusy ? "Menyimpan..." : "Simpan Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <Suspense fallback={null}>
        <JonAssistantWidget
          currentUser={currentUser}
          projects={isPlaceholderProject ? [] : projects}
          activeProjectId={isPlaceholderProject ? "" : activeProjectId}
          aiConfigStatus={aiConfigStatus}
          onOpenAiSettings={isSuperAdmin ? () => setActiveView("system-settings") : undefined}
        />
      </Suspense>
    </div>
  );
}
