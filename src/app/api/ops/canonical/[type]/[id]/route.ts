import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  buildFactualTimeline,
  CanonicalContentType,
  resolveWorkflowStatus,
  WORKFLOW_STATES
} from "@/modules/canonical/workflow-contract";
import { extractQaSummary } from "@/modules/human-review/review-eligibility.service";
import { deriveMediaStatus, resolveEffectiveMediaUrl } from "@/modules/media/media-status";

function tableFor(type: string): { contentType: CanonicalContentType; table: string } | null {
  if (type === "event" || type === "events") return { contentType: "event", table: "events" };
  if (type === "business" || type === "businesses") return { contentType: "business", table: "businesses" };
  if (type === "offer" || type === "offers") return { contentType: "offer", table: "offers" };
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const { type, id } = await context.params;
    const mapped = tableFor(type);
    if (!mapped) throw new ValidationError(`Unsupported content type "${type}".`);

    const sb = getSupabaseAdmin();
    const [{ data: record, error }, { data: decisions }] = await Promise.all([
      sb.from(mapped.table).select("*").eq("id", id).maybeSingle(),
      sb
        .from("review_decisions")
        .select("*")
        .eq("content_type", mapped.contentType)
        .eq("record_id", id)
        .order("reviewed_at", { ascending: true })
    ]);

    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    if (!record) throw new NotFoundError(`${mapped.contentType} ${id} not found.`);

    const row = record as Record<string, unknown>;
    const resolved = resolveWorkflowStatus({
      workflow_status: row.workflow_status as string | null | undefined,
      status: row.status as string | null | undefined,
      preparation_status: row.preparation_status as string | null | undefined,
      website_status: row.website_status as string | null | undefined,
      is_published: Boolean(row.is_published),
      last_publish_error: row.last_publish_error as string | null | undefined,
      preparation_draft: (row.preparation_draft as Record<string, unknown> | null) ?? null
    });

    const stateDef = WORKFLOW_STATES[resolved.workflow_status];
    const effectiveImageUrl = resolveEffectiveMediaUrl({
      image_url: row.image_url as string | null | undefined,
      permanent_image_url: row.permanent_image_url as string | null | undefined
    });
    const media = deriveMediaStatus({
      image_url: row.image_url as string | null | undefined,
      permanent_image_url: row.permanent_image_url as string | null | undefined
    });

    const prepVersion = Number(row.preparation_version ?? 0);
    const qa = extractQaSummary(
      row.preparation_status as string | null | undefined,
      prepVersion,
      (row.preparation_draft as Record<string, unknown> | null) ?? null
    );

    const decisionList = (decisions ?? []) as Array<{
      id: string;
      decision: string;
      reviewed_version: number;
      reviewer_name: string | null;
      rejection_reason: string | null;
      review_notes: string | null;
      reviewed_at: string;
    }>;

    const latestApproval = [...decisionList].reverse().find((d) => d.decision === "approved") ?? null;
    const timeline = buildFactualTimeline(mapped.contentType, row, decisionList);

    return apiSuccess(
      {
        content_type: mapped.contentType,
        record: {
          ...row,
          stored_image_url: effectiveImageUrl
        },
        workflow: {
          ...resolved,
          label: stateDef.label,
          description: stateDef.description,
          group: stateDef.group,
          responsible_agent: stateDef.responsibleLabel,
          is_terminal: stateDef.isTerminal,
          is_processing: stateDef.isProcessing,
          is_error: stateDef.isError,
          available_actions: stateDef.availableActions
        },
        media,
        versions: {
          current_preparation_version: prepVersion,
          qa_reviewed_version: qa.reviewed_version,
          human_approved_version: latestApproval?.reviewed_version ?? null
        },
        qa,
        decisions: decisionList,
        timeline
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
