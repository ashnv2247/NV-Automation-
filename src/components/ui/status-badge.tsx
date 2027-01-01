import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  FileEdit,
  Loader2,
  XCircle
} from "lucide-react";

import {
  isUnifiedWorkflowStatus,
  WORKFLOW_STATES
} from "@/modules/canonical/workflow-contract";

const STATUS_CONFIG: Record<
  string,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  draft: { label: "Draft", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", icon: FileEdit },
  submitted: { label: "Submitted", className: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300", icon: Clock },
  under_review: { label: "Under Review", className: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", icon: Clock },
  changes_requested: { label: "Changes Requested", className: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300", icon: AlertTriangle },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  rejected: { label: "Rejected", className: "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300", icon: XCircle },
  archived: { label: "Archived", className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400", icon: Archive },
  queued: { label: "Queued", className: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", icon: Clock },
  claimed: { label: "Claimed", className: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", icon: Loader2 },
  publishing: { label: "Publishing", className: "bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300", icon: Loader2 },
  published: { label: "Published", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  failed: { label: "Failed", className: "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300", icon: XCircle },
  verification_required: { label: "Needs Verification", className: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300", icon: AlertCircle },
  active: { label: "Active", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  disabled: { label: "Disabled", className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400", icon: XCircle },
  pending_screening: { label: "Pending screening", className: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300", icon: Clock },
  accepted: { label: "Accepted", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  preparing: { label: "Preparing", className: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", icon: FileEdit },
  ready_to_publish: { label: "Ready to publish", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  new: { label: "New", className: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", icon: Clock },
  researching: { label: "Researching", className: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", icon: Clock },
  qualified: { label: "Qualified", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  contacted: { label: "Contacted", className: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", icon: CheckCircle2 },
  interested: { label: "Interested", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  not_interested: { label: "Not interested", className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400", icon: XCircle },
  converted: { label: "Converted", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  invalid: { label: "Invalid", className: "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300", icon: AlertCircle },
  inactive: { label: "Inactive", className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400", icon: Clock },
  ready: { label: "Ready", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  in_progress: { label: "In progress", className: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", icon: Loader2 },
  paused: { label: "Paused", className: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300", icon: Clock },
  completed: { label: "Completed", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", icon: CheckCircle2 },
  cancelled: { label: "Cancelled", className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400", icon: XCircle }
};

export function StatusBadge({ status }: { status: string }) {
  if (isUnifiedWorkflowStatus(status)) {
    const def = WORKFLOW_STATES[status];
    return (
      <span
        title={def.description}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${def.badgeClass}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${def.dotClass}`} aria-hidden="true" />
        <span>{def.label}</span>
      </span>
    );
  }
  const cfg = STATUS_CONFIG[status] ?? {
    label: status.replace(/_/g, " "),
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    icon: Clock
  };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border border-transparent ${cfg.className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
