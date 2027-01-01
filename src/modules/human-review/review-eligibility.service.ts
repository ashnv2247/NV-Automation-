import { deriveMediaStatus } from "@/modules/media/media-status";
import type {
  BatchReviewStatus,
  QaSummary,
  RecordEligibility,
  ReviewContentType,
  ReviewDecisionRecord
} from "@/types/human-review";

export function extractQaSummary(
  preparationStatus: string | null | undefined,
  preparationVersion: number,
  preparationDraft: Record<string, unknown> | null | undefined
): QaSummary {
  const qaObj =
    preparationDraft && typeof preparationDraft.qa === "object" && preparationDraft.qa !== null
      ? (preparationDraft.qa as Record<string, unknown>)
      : null;

  const status = String(qaObj?.status ?? preparationStatus ?? "pending");
  const rawScore = typeof qaObj?.score === "number" ? qaObj.score : null;
  const reviewedVersion =
    typeof qaObj?.version === "number"
      ? qaObj.version
      : typeof qaObj?.reviewed_version === "number"
        ? qaObj.reviewed_version
        : null;
  const agentId = typeof qaObj?.reviewed_by === "string" ? qaObj.reviewed_by : typeof qaObj?.agent_id === "string" ? qaObj.agent_id : null;
  const checkedAt = typeof qaObj?.reviewed_at === "string" ? qaObj.reviewed_at : null;
  const warnings = Array.isArray(qaObj?.warnings) ? qaObj.warnings.map(String) : [];
  const requiredCorrections = Array.isArray(qaObj?.required_corrections)
    ? qaObj.required_corrections.map(String)
    : [];

  const rawChecks = Array.isArray(qaObj?.checks) ? qaObj.checks : [];
  const checks: QaSummary["checks"] = rawChecks
    .filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null)
    .map((c) => ({
      label: String(c.label ?? c.name ?? "Check"),
      status:
        c.status === "passed" || c.status === "failed" || c.status === "not_verified"
          ? c.status
          : "not_verified",
      note: typeof c.note === "string" ? c.note : undefined
    }));

  return {
    status,
    score: rawScore,
    reviewed_version: reviewedVersion ?? (status === "qa_passed" ? preparationVersion : null),
    agent_id: agentId,
    checked_at: checkedAt,
    warnings,
    required_corrections: requiredCorrections,
    checks
  };
}

export function isQaPassed(
  preparationStatus: string | null | undefined,
  preparationVersion: number,
  qa: QaSummary,
  contentType?: ReviewContentType
): { passed: boolean; stale: boolean } {
  const passedStatus =
    preparationStatus === "qa_passed" ||
    preparationStatus === "ready" ||
    (contentType === "magazine" && preparationStatus === "prepared") ||
    qa.status === "approved" ||
    qa.status === "qa_passed";

  if (!passedStatus) {
    return { passed: false, stale: false };
  }
  if (qa.reviewed_version !== null && qa.reviewed_version !== preparationVersion) {
    return { passed: false, stale: true };
  }
  return { passed: true, stale: false };
}

export function isDecisionStale(
  decision: ReviewDecisionRecord | null | undefined,
  currentVersion: number
): boolean {
  if (!decision) return false;
  return decision.reviewed_version !== currentVersion;
}

export function isEventExpired(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  now = new Date()
): boolean {
  const target = endsAt || startsAt;
  if (!target) return false;
  const dt = new Date(target);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() < now.getTime();
}

export function isOfferExpired(expiresAt: string | null | undefined, now = new Date()): boolean {
  if (!expiresAt) return false;
  const dt = new Date(expiresAt);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() < now.getTime();
}

export function evaluateRecordReadiness(
  type: ReviewContentType,
  row: Record<string, unknown>,
  decision: ReviewDecisionRecord | null,
  now = new Date()
): RecordEligibility {
  const prepStatus = String(row.preparation_status ?? "pending");
  const prepVersion = Number(row.preparation_version ?? 0);
  const prepDraft = (row.preparation_draft as Record<string, unknown> | null) ?? null;
  const qa = extractQaSummary(prepStatus, prepVersion, prepDraft);
  const qaState = isQaPassed(prepStatus, prepVersion, qa, type);
  const staleDecision = isDecisionStale(decision, prepVersion);

  const warnings: string[] = [...qa.warnings];
  const errors: string[] = [];

  if (row.status === "rejected" || row.status === "Rejected" || decision?.decision === "rejected") {
    errors.push("Record is rejected.");
  }
  if (row.is_published || row.status === "Published") {
    warnings.push("Already published.");
  }
  if (qaState.stale) {
    errors.push("Content changed after QA; re-verification required.");
  } else if (!qaState.passed) {
    warnings.push(`QA status is "${prepStatus.replaceAll("_", " ")}" (not qa_passed).`);
  }
  if (staleDecision) {
    errors.push("Content changed after human approval; re-approval required.");
  }

  let expired = false;
  if (type === "event") {
    if (!row.title) errors.push("Missing event title.");
    if (!row.starts_at) errors.push("Missing event start time.");
    if (isEventExpired(row.starts_at as string | null, row.ends_at as string | null, now)) {
      expired = true;
      errors.push("Event date has already passed.");
    }
  } else if (type === "business") {
    if (!row.business_name) errors.push("Missing business name.");
  } else if (type === "offer") {
    if (!row.title) errors.push("Missing offer title.");
    if (isOfferExpired(row.expires_at as string | null, now)) {
      expired = true;
      errors.push("Offer has expired.");
    }
  } else if (type === "magazine") {
    if (!row.title) errors.push("Missing magazine title.");
    if (!row.pdf_url) errors.push("Missing magazine PDF URL.");
  }

  const mediaStatus = deriveMediaStatus({
    image_url: row.image_url as string | null | undefined,
    permanent_image_url: row.permanent_image_url as string | null | undefined,
    cover_image_url: row.cover_image_url as string | null | undefined,
    media_urls: Array.isArray(row.media_urls) ? (row.media_urls as string[]) : null
  });
  if (mediaStatus.state === "invalid") {
    errors.push("Media unavailable.");
  } else if (mediaStatus.state === "missing") {
    warnings.push("Media missing.");
  }

  const eligibleToPublish =
    !row.is_published &&
    errors.length === 0 &&
    decision?.decision === "approved" &&
    !staleDecision;

  return {
    eligible_to_publish: eligibleToPublish,
    qa_passed: qaState.passed,
    stale_qa: qaState.stale,
    stale_decision: staleDecision,
    expired,
    warnings,
    errors
  };
}

export function computeBatchStatus(input: {
  total: number;
  approved: number;
  rejected: number;
  revisionRequested: number;
  published: number;
  failed: number;
  deferred: number;
}): BatchReviewStatus {
  if (input.total === 0) return "awaiting_review";
  if (input.failed > 0) return "requires_attention";
  const resolved = input.published + input.rejected;
  if (resolved >= input.total) return "completed";
  if (input.published > 0) return "partially_published";
  if (input.approved > 0 && input.approved + input.rejected >= input.total) {
    return "ready_to_publish";
  }
  if (input.approved > 0 || input.rejected > 0 || input.revisionRequested > 0 || input.deferred > 0) {
    return "in_review";
  }
  return "awaiting_review";
}
