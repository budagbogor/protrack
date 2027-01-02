import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MinusCircle,
} from "lucide-react";
import {
  STATUS_COLORS,
  STATUS_LABELS,
  TaskPriority,
  TaskStatus,
} from "../types/actionPlan";
import { useLanguage } from "../i18n/LanguageContext";

const STATUS_LABELS_EN: Record<TaskStatus, string> = {
  Completed: "Completed",
  "In Progress": "In Progress",
  "At Risk": "At Risk",
  Overdue: "Overdue",
  "Not Started": "Not Started",
};

const PRIORITY_LABELS_EN: Record<TaskPriority, string> = {
  Kritis: "Critical",
  Tinggi: "High",
  Sedang: "Medium",
  Rendah: "Low",
};

export function StatusIndicator({ status }: { status: TaskStatus }) {
  const { lang } = useLanguage();
  const cfg = STATUS_COLORS[status];
  const Icon =
    status === "Completed"
      ? CheckCircle2
      : status === "In Progress"
      ? Clock
      : status === "At Risk"
      ? AlertTriangle
      : status === "Overdue"
      ? AlertCircle
      : MinusCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{lang === "en" ? STATUS_LABELS_EN[status] : STATUS_LABELS[status]}</span>
    </span>
  );
}

export function PriorityText({ priority }: { priority: TaskPriority }) {
  const { lang } = useLanguage();
  const colorClass =
    priority === "Kritis"
      ? "text-red-700 font-semibold"
      : priority === "Tinggi"
      ? "text-amber-700 font-semibold"
      : priority === "Sedang"
      ? "text-slate-700 font-medium"
      : "text-slate-500 font-normal";

  return (
    <span className={`text-xs whitespace-nowrap ${colorClass}`}>
      {lang === "en" ? PRIORITY_LABELS_EN[priority] : priority}
    </span>
  );
}
