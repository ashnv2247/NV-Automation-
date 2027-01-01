import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Globe,
  Loader2,
  ShieldCheck,
  UserCheck,
  XCircle
} from "lucide-react";
import {
  UnifiedWorkflowStatus,
  WORKFLOW_STATES
} from "@/modules/canonical/workflow-contract";

const ICONS: Record<UnifiedWorkflowStatus, React.ComponentType<{ className?: string }>> = {
  pending_screening: Clock,
  screening: Loader2,
  pending_preparation: Clock,
  preparing: FileEdit,
  pending_qa: ShieldCheck,
  qa_in_progress: Loader2,
  needs_revision: AlertTriangle,
  pending_human_review: UserCheck,
  approved_for_publishing: CheckCircle2,
  publishing: Loader2,
  published: Globe,
  rejected: XCircle,
  publish_failed: AlertCircle
};

export function WorkflowStatusBadge({
  status,
  showDescription = false
}: {
  status: UnifiedWorkflowStatus;
  showDescription?: boolean;
}) {
  const def = WORKFLOW_STATES[status];
  const Icon = ICONS[status];
  return (
    <span
      title={showDescription ? def.description : `${def.label} — ${def.description}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${def.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${def.dotClass}`} aria-hidden="true" />
      <Icon
        className={`h-3 w-3 shrink-0 ${def.isProcessing ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      <span>{def.label}</span>
    </span>
  );
}
