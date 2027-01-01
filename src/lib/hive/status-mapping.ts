import type { UnifiedWorkflowStatus } from "@/modules/canonical/workflow-contract";

export type DispatchTone = "review" | "published" | "processing" | "problem" | "neutral";

export interface DispatchStatusPresentation {
  label: string;
  shortLabel: string;
  tone: DispatchTone;
  explanation: string;
}

const WORKFLOW_PRESENTATION: Record<UnifiedWorkflowStatus, DispatchStatusPresentation> = {
  pending_screening: {
    label: "Waiting for screening",
    shortLabel: "Research",
    tone: "processing",
    explanation: "Newly researched record awaiting screening by Liam (A4)."
  },
  screening: {
    label: "Being screened",
    shortLabel: "Screening",
    tone: "processing",
    explanation: "Liam (A4) is checking relevance, duplicates, and source quality."
  },
  pending_preparation: {
    label: "Waiting for preparation",
    shortLabel: "To prepare",
    tone: "processing",
    explanation: "Passed screening and queued for Noah (A5) to rewrite and add images."
  },
  preparing: {
    label: "Being prepared",
    shortLabel: "Preparing",
    tone: "processing",
    explanation: "Noah (A5) is preparing editorial copy and Cloudinary media."
  },
  pending_qa: {
    label: "Awaiting quality check",
    shortLabel: "Quality check",
    tone: "processing",
    explanation: "Draft completed and awaiting independent verification by Ethan (A6)."
  },
  qa_in_progress: {
    label: "Quality check in progress",
    shortLabel: "Checking",
    tone: "processing",
    explanation: "Ethan (A6) is verifying facts, dates, imagery, and editorial rules."
  },
  needs_revision: {
    label: "Changes required",
    shortLabel: "Needs revision",
    tone: "problem",
    explanation: "Returned by QA or a human reviewer for updates before publishing."
  },
  pending_human_review: {
    label: "Needs your review",
    shortLabel: "Ready for review",
    tone: "review",
    explanation: "Passed independent quality checks and is waiting for your decision."
  },
  approved_for_publishing: {
    label: "Approved to publish",
    shortLabel: "Approved",
    tone: "published",
    explanation: "Human-approved and ready to send to Neighbourhood Voice."
  },
  publishing: {
    label: "Publishing now",
    shortLabel: "Publishing",
    tone: "processing",
    explanation: "Sending this approved item to the live Neighbourhood Voice website."
  },
  published: {
    label: "Published",
    shortLabel: "Published",
    tone: "published",
    explanation: "Confirmed live on Neighbourhood Voice."
  },
  rejected: {
    label: "Rejected",
    shortLabel: "Rejected",
    tone: "problem",
    explanation: "Declined with a recorded reason."
  },
  publish_failed: {
    label: "Publishing failed",
    shortLabel: "Needs attention",
    tone: "problem",
    explanation: "Last website publishing attempt failed and needs operator attention."
  }
};

export function getDispatchWorkflowPresentation(status: string): DispatchStatusPresentation {
  if (status in WORKFLOW_PRESENTATION) {
    return WORKFLOW_PRESENTATION[status as UnifiedWorkflowStatus];
  }

  switch (status) {
    case "pending":
    case "pending_planning":
    case "pending_plan_review":
    case "pending_content_review":
    case "pending_review":
      return {
        label: status.replaceAll("_", " "),
        shortLabel: "Needs review",
        tone: "review",
        explanation: "Waiting for review or next editorial step."
      };
    case "approved":
    case "completed":
    case "active":
    case "succeeded":
      return {
        label: status === "approved" ? "Approved" : status.replaceAll("_", " "),
        shortLabel: status === "approved" ? "Approved" : "Done",
        tone: "published",
        explanation: "Confirmed complete or approved."
      };
    case "failed":
    case "insufficient_content":
    case "needs_revision":
    case "plan_needs_revision":
      return {
        label: status.replaceAll("_", " "),
        shortLabel: "Attention",
        tone: "problem",
        explanation: "Requires feedback, retry, or follow-up."
      };
    case "planning":
    case "creating_content":
    case "preparing":
    case "draft":
    case "paused":
      return {
        label: status.replaceAll("_", " "),
        shortLabel: "In progress",
        tone: "processing",
        explanation: "Currently in progress or draft."
      };
    default:
      return {
        label: status.replaceAll("_", " "),
        shortLabel: status.replaceAll("_", " "),
        tone: "neutral",
        explanation: "Operational record state."
      };
  }
}

export const TONE_CLASSES: Record<DispatchTone, string> = {
  review: "bg-[#EDB94F]/85 text-[#201A10] border-[#D09E38]",
  published: "bg-[#C7D0BB] text-[#223326] border-[#9AA88D]",
  processing: "bg-[#DFDCCF] text-[#353A33] border-[#B4B09F]",
  problem: "bg-[#F1D7D1] text-[#742821] border-[#C99B92]",
  neutral: "bg-[#EAE4D6] text-[#454840] border-[#BDB7A6]"
};

export function formatDispatchDate(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Australia/Sydney"
  });
}

export function formatDispatchShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt
    .toLocaleDateString("en-AU", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Australia/Sydney"
    })
    .replace(",", "");
}

export function formatDispatchTime(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleTimeString("en-AU", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Australia/Sydney"
  }).toUpperCase();
}

export function formatDispatchBannerDate(date = new Date()): string {
  return date
    .toLocaleDateString("en-AU", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Australia/Sydney"
    })
    .toUpperCase()
    .replaceAll(",", "");
}

export function isSydneyToday(iso?: string | null): boolean {
  if (!iso) return false;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return false;
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
  const itemKey = dt.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
  return itemKey === todayKey;
}

export function formatDispatchRelativeUpdated(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  const now = new Date();
  const sydneyFmt = (d: Date) =>
    d.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
  if (sydneyFmt(dt) === sydneyFmt(now)) {
    return `Today ${formatDispatchTime(iso)}`;
  }
  const yest = new Date(now.getTime() - 86_400_000);
  if (sydneyFmt(dt) === sydneyFmt(yest)) {
    return `Yesterday ${formatDispatchTime(iso)}`;
  }
  return formatDispatchDate(iso);
}

export function getDivisionAEmployeeForStatus(status: string): string {
  switch (status) {
    case "pending_screening":
    case "screening":
      return "Liam";
    case "pending_preparation":
    case "preparing":
    case "needs_revision":
      return "Noah";
    case "pending_qa":
    case "qa_in_progress":
    case "pending_human_review":
    case "approved_for_publishing":
    case "publishing":
    case "publish_failed":
      return "Ethan";
    default:
      return "—";
  }
}
