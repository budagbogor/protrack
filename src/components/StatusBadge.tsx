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

export function StatusIndicator({ status }: { status: TaskStatus }) {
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
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}

export function PriorityText({ priority }: { priority: TaskPriority }) {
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
      {priority}
    </span>
  );
}
