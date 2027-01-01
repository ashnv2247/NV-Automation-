// ============================================================================
// Central Unified A-Series Workflow Contract (Single Source of Truth)
// ============================================================================
// Supports BOTH:
//   - Direct authoritative `workflow_status` column (post-Gemini migration)
//   - Safe backward-compatible derivation from legacy columns (pre-cutover)
// Never manufactures QA approval, human approval, or publishing confirmation.
// ============================================================================

export type CanonicalContentType = "event" | "business" | "offer";

export const UNIFIED_WORKFLOW_STATES = [
  "pending_screening",
  "screening",
  "pending_preparation",
  "preparing",
  "pending_qa",
  "qa_in_progress",
  "needs_revision",
  "pending_human_review",
  "approved_for_publishing",
  "publishing",
  "published",
  "rejected",
  "publish_failed"
] as const;

export type UnifiedWorkflowStatus = (typeof UNIFIED_WORKFLOW_STATES)[number];

export type WorkflowGroupKey =
  | "research_screening"
  | "preparation"
  | "quality_assurance"
  | "human_review"
  | "publishing"
  | "rejected";

export type ResponsibleRole =
  | "A1"
  | "A2"
  | "A3"
  | "A4"
  | "A5"
  | "A6"
  | "human_reviewer"
  | "website_publishing"
  | "none";

export type WorkflowActionKey =
  | "view"
  | "screen_approve"
  | "start_preparation"
  | "submit_qa"
  | "qa_approve"
  | "qa_reject"
  | "approve_and_post"
  | "request_revision"
  | "reject"
  | "defer"
  | "retry_publish"
  | "reopen";

export const AGENT_DISPLAY_NAMES: Record<ResponsibleRole, string> = {
  A1: "A1 — Event Research",
  A2: "A2 — Business Research",
  A3: "A3 — Offer Research",
  A4: "A4 — Content Screening",
  A5: "A5 — Content Preparation",
  A6: "A6 — Quality Assurance",
  human_reviewer: "Human Reviewer",
  website_publishing: "Website Publishing",
  none: "—"
};

export interface WorkflowGroupDefinition {
  key: WorkflowGroupKey;
  label: string;
  description: string;
  states: UnifiedWorkflowStatus[];
  accentClass: string;
}

export const WORKFLOW_GROUPS: WorkflowGroupDefinition[] = [
  {
    key: "research_screening",
    label: "Research and Screening",
    description: "Newly researched records awaiting or undergoing A4 screening.",
    states: ["pending_screening", "screening"],
    accentClass: "border-sky-200/80 dark:border-sky-800/50"
  },
  {
    key: "preparation",
    label: "Content Preparation",
    description: "Records being enriched, formatted, or revised by A5.",
    states: ["pending_preparation", "preparing", "needs_revision"],
    accentClass: "border-amber-200/80 dark:border-amber-800/50"
  },
  {
    key: "quality_assurance",
    label: "Quality Assurance",
    description: "Independent automated verification by A6.",
    states: ["pending_qa", "qa_in_progress"],
    accentClass: "border-violet-200/80 dark:border-violet-800/50"
  },
  {
    key: "human_review",
    label: "Human Review",
    description: "QA-passed records awaiting or approved by a human reviewer.",
    states: ["pending_human_review", "approved_for_publishing"],
    accentClass: "border-teal-200/80 dark:border-teal-800/50"
  },
  {
    key: "publishing",
    label: "Publishing",
    description: "Live website publishing queue, confirmed posts, and failures.",
    states: ["publishing", "published", "publish_failed"],
    accentClass: "border-emerald-200/80 dark:border-emerald-800/50"
  },
  {
    key: "rejected",
    label: "Rejected",
    description: "Permanently rejected records with recorded reasons.",
    states: ["rejected"],
    accentClass: "border-rose-200/80 dark:border-rose-800/50"
  }
];

export interface WorkflowStateDefinition {
  value: UnifiedWorkflowStatus;
  label: string;
  description: string;
  group: WorkflowGroupKey;
  badgeClass: string;
  dotClass: string;
  responsibleRole: ResponsibleRole;
  responsibleLabel: string;
  allowedTransitions: UnifiedWorkflowStatus[];
  isTerminal: boolean;
  isProcessing: boolean;
  isError: boolean;
  availableActions: WorkflowActionKey[];
}

export const WORKFLOW_STATES: Record<UnifiedWorkflowStatus, WorkflowStateDefinition> = {
  pending_screening: {
    value: "pending_screening",
    label: "Pending Screening",
    description: "Researched record awaiting initial screening by A4.",
    group: "research_screening",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200/90 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800/60",
    dotClass: "bg-sky-500",
    responsibleRole: "A4",
    responsibleLabel: AGENT_DISPLAY_NAMES.A4,
    allowedTransitions: ["screening", "pending_preparation", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: false,
    availableActions: ["view", "screen_approve", "reject"]
  },
  screening: {
    value: "screening",
    label: "Screening",
    description: "A4 is verifying relevance, duplicates, and source authenticity.",
    group: "research_screening",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200/90 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800/60",
    dotClass: "bg-blue-500",
    responsibleRole: "A4",
    responsibleLabel: AGENT_DISPLAY_NAMES.A4,
    allowedTransitions: ["pending_preparation", "rejected", "pending_screening"],
    isTerminal: false,
    isProcessing: true,
    isError: false,
    availableActions: ["view", "screen_approve", "reject"]
  },
  pending_preparation: {
    value: "pending_preparation",
    label: "Pending Preparation",
    description: "Passed screening; awaiting content & image preparation by A5.",
    group: "preparation",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200/90 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/60",
    dotClass: "bg-amber-500",
    responsibleRole: "A5",
    responsibleLabel: AGENT_DISPLAY_NAMES.A5,
    allowedTransitions: ["preparing", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: false,
    availableActions: ["view", "start_preparation", "reject"]
  },
  preparing: {
    value: "preparing",
    label: "Preparing",
    description: "A5 is rewriting editorial copy and attaching verified Cloudinary media.",
    group: "preparation",
    badgeClass: "bg-orange-50 text-orange-900 border-orange-200/90 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800/60",
    dotClass: "bg-orange-500",
    responsibleRole: "A5",
    responsibleLabel: AGENT_DISPLAY_NAMES.A5,
    allowedTransitions: ["pending_qa", "needs_revision", "rejected"],
    isTerminal: false,
    isProcessing: true,
    isError: false,
    availableActions: ["view", "submit_qa", "reject"]
  },
  pending_qa: {
    value: "pending_qa",
    label: "Pending QA",
    description: "Prepared draft awaiting independent verification by A6.",
    group: "quality_assurance",
    badgeClass: "bg-violet-50 text-violet-900 border-violet-200/90 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-800/60",
    dotClass: "bg-violet-500",
    responsibleRole: "A6",
    responsibleLabel: AGENT_DISPLAY_NAMES.A6,
    allowedTransitions: ["qa_in_progress", "pending_human_review", "needs_revision", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: false,
    availableActions: ["view", "qa_approve", "qa_reject"]
  },
  qa_in_progress: {
    value: "qa_in_progress",
    label: "QA in Progress",
    description: "A6 is independently checking factual accuracy, media, and editorial rules.",
    group: "quality_assurance",
    badgeClass: "bg-purple-50 text-purple-900 border-purple-200/90 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800/60",
    dotClass: "bg-purple-500",
    responsibleRole: "A6",
    responsibleLabel: AGENT_DISPLAY_NAMES.A6,
    allowedTransitions: ["pending_human_review", "needs_revision", "rejected"],
    isTerminal: false,
    isProcessing: true,
    isError: false,
    availableActions: ["view", "qa_approve", "qa_reject"]
  },
  needs_revision: {
    value: "needs_revision",
    label: "Needs Revision",
    description: "Returned by A6 or a human reviewer for corrections by A5.",
    group: "preparation",
    badgeClass: "bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700",
    dotClass: "bg-amber-600",
    responsibleRole: "A5",
    responsibleLabel: AGENT_DISPLAY_NAMES.A5,
    allowedTransitions: ["preparing", "pending_qa", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: true,
    availableActions: ["view", "start_preparation", "reject"]
  },
  pending_human_review: {
    value: "pending_human_review",
    label: "Pending Human Review",
    description: "Passed A6 Quality Assurance; awaiting authorised human decision.",
    group: "human_review",
    badgeClass: "bg-teal-50 text-teal-900 border-teal-200/90 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800/60",
    dotClass: "bg-teal-500",
    responsibleRole: "human_reviewer",
    responsibleLabel: AGENT_DISPLAY_NAMES.human_reviewer,
    allowedTransitions: ["approved_for_publishing", "needs_revision", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: false,
    availableActions: ["view", "approve_and_post", "request_revision", "reject", "defer"]
  },
  approved_for_publishing: {
    value: "approved_for_publishing",
    label: "Approved for Publishing",
    description: "Human-approved and queued for Website Publishing.",
    group: "human_review",
    badgeClass: "bg-cyan-50 text-cyan-900 border-cyan-200/90 dark:bg-cyan-950/60 dark:text-cyan-200 dark:border-cyan-800/60",
    dotClass: "bg-cyan-600",
    responsibleRole: "website_publishing",
    responsibleLabel: AGENT_DISPLAY_NAMES.website_publishing,
    allowedTransitions: ["publishing", "needs_revision", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: false,
    availableActions: ["view", "approve_and_post", "request_revision", "reject"]
  },
  publishing: {
    value: "publishing",
    label: "Publishing",
    description: "Website Publishing is sending this approved record to Neighbourhood Voice.",
    group: "publishing",
    badgeClass: "bg-indigo-50 text-indigo-900 border-indigo-200/90 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800/60",
    dotClass: "bg-indigo-500",
    responsibleRole: "website_publishing",
    responsibleLabel: AGENT_DISPLAY_NAMES.website_publishing,
    allowedTransitions: ["published", "publish_failed"],
    isTerminal: false,
    isProcessing: true,
    isError: false,
    availableActions: ["view"]
  },
  published: {
    value: "published",
    label: "Published",
    description: "Confirmed live on Neighbourhood Voice.",
    group: "publishing",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200/90 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/60",
    dotClass: "bg-emerald-500",
    responsibleRole: "none",
    responsibleLabel: "Live on Neighbourhood Voice",
    allowedTransitions: ["needs_revision"],
    isTerminal: true,
    isProcessing: false,
    isError: false,
    availableActions: ["view"]
  },
  rejected: {
    value: "rejected",
    label: "Rejected",
    description: "Permanently rejected with a recorded reason.",
    group: "rejected",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200/90 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800/60",
    dotClass: "bg-rose-500",
    responsibleRole: "none",
    responsibleLabel: AGENT_DISPLAY_NAMES.none,
    allowedTransitions: ["pending_screening"],
    isTerminal: true,
    isProcessing: false,
    isError: false,
    availableActions: ["view", "reopen"]
  },
  publish_failed: {
    value: "publish_failed",
    label: "Publishing Failed",
    description: "Last website publishing attempt failed; reconcile and retry after checking.",
    group: "publishing",
    badgeClass: "bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-700",
    dotClass: "bg-rose-600",
    responsibleRole: "website_publishing",
    responsibleLabel: AGENT_DISPLAY_NAMES.website_publishing,
    allowedTransitions: ["publishing", "approved_for_publishing", "needs_revision", "rejected"],
    isTerminal: false,
    isProcessing: false,
    isError: true,
    availableActions: ["view", "retry_publish", "request_revision", "reject"]
  }
};

export function isUnifiedWorkflowStatus(value: unknown): value is UnifiedWorkflowStatus {
  return typeof value === "string" && (UNIFIED_WORKFLOW_STATES as readonly string[]).includes(value);
}

export function isValidUnifiedTransition(
  from: UnifiedWorkflowStatus,
  to: UnifiedWorkflowStatus
): boolean {
  if (from === to) return false;
  return WORKFLOW_STATES[from].allowedTransitions.includes(to);
}

export function isTerminalWorkflowStatus(status: UnifiedWorkflowStatus): boolean {
  return WORKFLOW_STATES[status].isTerminal;
}

export function isProcessingWorkflowStatus(status: UnifiedWorkflowStatus): boolean {
  return WORKFLOW_STATES[status].isProcessing;
}

export function isErrorWorkflowStatus(status: UnifiedWorkflowStatus): boolean {
  return WORKFLOW_STATES[status].isError;
}

export function getResponsibleAgentForState(status: UnifiedWorkflowStatus): string {
  return WORKFLOW_STATES[status].responsibleLabel;
}

export function getResearchAgentForType(type: CanonicalContentType): string {
  if (type === "event") return AGENT_DISPLAY_NAMES.A1;
  if (type === "business") return AGENT_DISPLAY_NAMES.A2;
  return AGENT_DISPLAY_NAMES.A3;
}

export interface WorkflowResolution {
  workflow_status: UnifiedWorkflowStatus;
  source: "workflow_status" | "compatibility_adapter";
  is_ambiguous: boolean;
}

/**
 * Backward-compatible workflow state resolver.
 * 1. If authoritative `workflow_status` is present & valid, uses it directly.
 * 2. Otherwise maps legacy (`status`, `preparation_status`, `is_published`,
 *    `last_publish_error`) without ever manufacturing QA/human/publish approval.
 */
export function resolveWorkflowStatus(row: {
  workflow_status?: string | null;
  status?: string | null;
  preparation_status?: string | null;
  website_status?: string | null;
  is_published?: boolean | null;
  last_publish_error?: string | null;
  preparation_draft?: Record<string, unknown> | null;
}): WorkflowResolution {
  if (isUnifiedWorkflowStatus(row.workflow_status)) {
    return {
      workflow_status: row.workflow_status,
      source: "workflow_status",
      is_ambiguous: false
    };
  }

  const legacyStatus = String(row.status ?? "pending").trim().toLowerCase();
  const prepStatus = String(row.preparation_status ?? "pending").trim().toLowerCase();
  const hasPublishError = Boolean(String(row.last_publish_error ?? "").trim());
  const isPublished = Boolean(row.is_published);

  if (isPublished) {
    return { workflow_status: "published", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (legacyStatus === "rejected") {
    return { workflow_status: "rejected", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (hasPublishError && legacyStatus === "approved") {
    return { workflow_status: "publish_failed", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (legacyStatus === "approved") {
    return {
      workflow_status: "approved_for_publishing",
      source: "compatibility_adapter",
      is_ambiguous: false
    };
  }

  if (prepStatus === "qa_passed" || prepStatus === "ready") {
    return {
      workflow_status: "pending_human_review",
      source: "compatibility_adapter",
      is_ambiguous: false
    };
  }

  if (prepStatus === "qa_failed" || prepStatus === "needs_revision") {
    return { workflow_status: "needs_revision", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (prepStatus === "qa_in_progress") {
    return { workflow_status: "qa_in_progress", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (prepStatus === "pending_qa") {
    return { workflow_status: "pending_qa", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (prepStatus === "screened") {
    return { workflow_status: "pending_preparation", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (prepStatus === "in_progress") {
    return { workflow_status: "preparing", source: "compatibility_adapter", is_ambiguous: false };
  }

  if (legacyStatus === "preparing") {
    return {
      workflow_status: "pending_preparation",
      source: "compatibility_adapter",
      is_ambiguous: true
    };
  }

  return { workflow_status: "pending_screening", source: "compatibility_adapter", is_ambiguous: false };
}

/**
 * Compatibility patch mapper when writing against pre-cutover schema (no `workflow_status` column yet).
 * When `hasWorkflowStatusColumn` is true, writes ONLY `workflow_status` as the authoritative field.
 */
export function buildWorkflowWritePatch(
  target: UnifiedWorkflowStatus,
  hasWorkflowStatusColumn: boolean
): Record<string, unknown> {
  if (hasWorkflowStatusColumn) {
    return { workflow_status: target };
  }

  switch (target) {
    case "pending_screening":
      return { status: "pending", preparation_status: "pending" };
    case "screening":
      return { status: "pending", preparation_status: "screening" };
    case "pending_preparation":
      return { status: "preparing", preparation_status: "screened" };
    case "preparing":
      return { status: "preparing", preparation_status: "in_progress" };
    case "pending_qa":
      return { status: "preparing", preparation_status: "pending_qa" };
    case "qa_in_progress":
      return { status: "preparing", preparation_status: "qa_in_progress" };
    case "needs_revision":
      return { status: "preparing", preparation_status: "needs_revision" };
    case "pending_human_review":
      return { status: "preparing", preparation_status: "qa_passed" };
    case "approved_for_publishing":
      return { status: "approved" };
    case "publishing":
      return { status: "approved", website_status: "publishing" };
    case "published":
      return { status: "approved", is_published: true, last_publish_error: null };
    case "publish_failed":
      return { status: "approved" };
    case "rejected":
      return { status: "rejected" };
  }
}

/**
 * Maps a unified status back to the 4-state legacy `status` CHECK column (for compatibility).
 */
export function toLegacyStatus(status: UnifiedWorkflowStatus): "pending" | "preparing" | "approved" | "rejected" {
  if (status === "pending_screening" || status === "screening") return "pending";
  if (status === "rejected") return "rejected";
  if (
    status === "approved_for_publishing" ||
    status === "publishing" ||
    status === "published" ||
    status === "publish_failed"
  ) {
    return "approved";
  }
  return "preparing";
}

/**
 * Maps a legacy status value into its closest unified state group for compatibility UIs.
 */
export function fromLegacyFilter(value: string): UnifiedWorkflowStatus | null {
  if (isUnifiedWorkflowStatus(value)) return value;
  if (value === "pending") return "pending_screening";
  if (value === "preparing") return "preparing";
  if (value === "approved") return "approved_for_publishing";
  if (value === "rejected") return "rejected";
  return null;
}

export interface TimelineEntry {
  id: string;
  label: string;
  actor: string;
  timestamp: string;
  tone: "neutral" | "info" | "success" | "warning" | "error";
  detail?: string | null;
}

/**
 * Builds a strictly factual workflow timeline ONLY from persisted timestamps
 * and audit/decision records. Never fabricates missing historical events.
 */
export function buildFactualTimeline(
  type: CanonicalContentType,
  row: Record<string, unknown>,
  decisions: Array<{
    id: string;
    decision: string;
    reviewed_version: number;
    reviewer_name: string | null;
    rejection_reason: string | null;
    review_notes: string | null;
    reviewed_at: string;
  }> = []
): { entries: TimelineEntry[]; missingNotes: string[] } {
  const entries: TimelineEntry[] = [];
  const missingNotes: string[] = [];

  if (row.created_at) {
    entries.push({
      id: "created",
      label: "Research record created",
      actor: String(row.created_by || getResearchAgentForType(type)),
      timestamp: String(row.created_at),
      tone: "neutral",
      detail: row.source_url ? `Source recorded` : null
    });
  } else {
    missingNotes.push("Creation timestamp unavailable.");
  }

  if (row.prepared_at) {
    entries.push({
      id: "prepared",
      label: `Content prepared (v${Number(row.preparation_version ?? 0)})`,
      actor: String(row.prepared_by || AGENT_DISPLAY_NAMES.A5),
      timestamp: String(row.prepared_at),
      tone: "info",
      detail: row.preparation_notes ? String(row.preparation_notes) : null
    });
  }

  const draft = (row.preparation_draft as Record<string, unknown> | null) ?? null;
  const qa = draft && typeof draft.qa === "object" && draft.qa !== null
    ? (draft.qa as Record<string, unknown>)
    : null;

  if (qa?.reviewed_at) {
    const qaStatus = String(qa.status ?? row.preparation_status ?? "");
    const passed = qaStatus === "qa_passed" || qaStatus === "approved";
    entries.push({
      id: "qa",
      label: passed ? "QA approved" : "QA revision requested",
      actor: String(qa.reviewed_by || qa.agent_id || AGENT_DISPLAY_NAMES.A6),
      timestamp: String(qa.reviewed_at),
      tone: passed ? "success" : "warning",
      detail:
        typeof qa.score === "number"
          ? `Score: ${qa.score}/100${qa.reviewed_version != null ? ` · v${String(qa.reviewed_version)}` : ""}`
          : null
    });
  } else if (row.preparation_status === "qa_passed" || row.preparation_status === "qa_failed") {
    missingNotes.push("QA timestamp was not persisted for this historical record.");
  }

  for (const dec of decisions) {
    entries.push({
      id: `decision-${dec.id}`,
      label:
        dec.decision === "approved"
          ? "Human review approved"
          : dec.decision === "rejected"
            ? "Human review rejected"
            : dec.decision === "revision_requested"
              ? "Revision requested"
              : "Review deferred",
      actor: dec.reviewer_name || AGENT_DISPLAY_NAMES.human_reviewer,
      timestamp: dec.reviewed_at,
      tone:
        dec.decision === "approved"
          ? "success"
          : dec.decision === "rejected"
            ? "error"
            : "warning",
      detail: [
        `Reviewed v${dec.reviewed_version}`,
        dec.rejection_reason,
        dec.review_notes
      ]
        .filter(Boolean)
        .join(" · ")
    });
  }

  if (row.approved_at && !decisions.some((d) => d.decision === "approved")) {
    entries.push({
      id: "approved",
      label: "Approved for publishing",
      actor: String(row.approved_by || AGENT_DISPLAY_NAMES.human_reviewer),
      timestamp: String(row.approved_at),
      tone: "success",
      detail: row.review_notes ? String(row.review_notes) : null
    });
  }

  if (row.published_at && row.is_published) {
    entries.push({
      id: "published",
      label: "Published to Neighbourhood Voice",
      actor: AGENT_DISPLAY_NAMES.website_publishing,
      timestamp: String(row.published_at),
      tone: "success",
      detail: row.published_url ? String(row.published_url) : null
    });
  } else if (row.last_publish_error) {
    entries.push({
      id: "publish-error",
      label: "Publishing failed",
      actor: AGENT_DISPLAY_NAMES.website_publishing,
      timestamp: String(row.updated_at || row.created_at),
      tone: "error",
      detail: String(row.last_publish_error)
    });
  }

  entries.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  if (!row.prepared_at && Number(row.preparation_version ?? 0) === 0 && !row.is_published) {
    missingNotes.push("No preparation history recorded yet.");
  }

  return { entries, missingNotes };
}
