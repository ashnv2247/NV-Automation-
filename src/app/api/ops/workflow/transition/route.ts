import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  publishCanonicalRecordToNV,
  reconcileExistingNvPublication
} from "@/modules/canonical/canonical.service";
import {
  buildWorkflowWritePatch,
  isValidUnifiedTransition,
  resolveWorkflowStatus,
  UNIFIED_WORKFLOW_STATES,
  UnifiedWorkflowStatus
} from "@/modules/canonical/workflow-contract";
import { extractQaSummary, isQaPassed } from "@/modules/human-review/review-eligibility.service";
import { hasPermission } from "@/modules/permissions/permissions.service";

const transitionSchema = z.object({
  type: z.enum(["event", "business", "offer"]),
  id: z.string().uuid(),
  target_status: z.enum(UNIFIED_WORKFLOW_STATES),
  expected_version: z.number().int().nonnegative().optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
  invoke_publish: z.boolean().optional()
});

function tableName(type: "event" | "business" | "offer") {
  return type === "event" ? "events" : type === "business" ? "businesses" : "offers";
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = transitionSchema.parse(await parseJsonBody(request));

    // Never allow frontend to directly mark a record as `published`
    if (body.target_status === "published") {
      throw new ForbiddenError(
        "Direct transition to 'published' is blocked. Publishing confirmation must come from the website publishing workflow."
      );
    }

    const reviewPerm =
      body.type === "event"
        ? "events.review"
        : body.type === "business"
          ? "businesses.review"
          : "offers.review";

    if (body.target_status === "publishing" || body.target_status === "approved_for_publishing") {
      if (!hasPermission(actor, reviewPerm) && !hasPermission(actor, "publications.retry")) {
        throw new ForbiddenError("You do not have permission to approve or publish this record.");
      }
    } else if (!hasPermission(actor, reviewPerm)) {
      throw new ForbiddenError("You do not have permission to transition this record.");
    }

    const sb = getSupabaseAdmin();
    const table = tableName(body.type);
    const { data: existing, error: fetchErr } = await sb
      .from(table)
      .select("*")
      .eq("id", body.id)
      .maybeSingle();

    if (fetchErr) throw new AppError("DATABASE_ERROR", fetchErr.message, 500);
    if (!existing) throw new NotFoundError(`${body.type} ${body.id} not found.`);

    const row = existing as Record<string, unknown>;
    const hasWorkflowColumn = "workflow_status" in row;
    const current = resolveWorkflowStatus({
      workflow_status: row.workflow_status as string | null | undefined,
      status: row.status as string | null | undefined,
      preparation_status: row.preparation_status as string | null | undefined,
      website_status: row.website_status as string | null | undefined,
      is_published: Boolean(row.is_published),
      last_publish_error: row.last_publish_error as string | null | undefined,
      preparation_draft: (row.preparation_draft as Record<string, unknown> | null) ?? null
    });

    const currentVersion = Number(row.preparation_version ?? 0);
    if (body.expected_version !== undefined && body.expected_version !== currentVersion) {
      throw new ConflictError(
        `Version mismatch: expected v${body.expected_version}, current record is v${currentVersion}. Refresh and review before deciding.`,
        "VERSION_CONFLICT"
      );
    }

    // Validate transition graph
    if (!isValidUnifiedTransition(current.workflow_status, body.target_status)) {
      throw new ConflictError(
        `Invalid workflow transition from "${current.workflow_status}" to "${body.target_status}".`,
        "INVALID_STATE_TRANSITION"
      );
    }

    // Enforce required reason for permanent rejection & revision request
    if (body.target_status === "rejected" && !body.reason?.trim()) {
      throw new ValidationError("A rejection reason is required.");
    }
    if (body.target_status === "needs_revision" && !(body.reason?.trim() || body.notes?.trim())) {
      throw new ValidationError("Revision instructions are required.");
    }

    // Enforce independent QA pass before human approval -> approved_for_publishing
    if (body.target_status === "approved_for_publishing") {
      const qa = extractQaSummary(
        row.preparation_status as string | null | undefined,
        currentVersion,
        (row.preparation_draft as Record<string, unknown> | null) ?? null
      );
      const qaCheck = isQaPassed(
        row.preparation_status as string | null | undefined,
        currentVersion,
        qa,
        body.type
      );
      if (qaCheck.stale) {
        throw new ConflictError(
          "Content changed after A6 Quality Assurance. Re-verification is required before approval.",
          "STALE_QA"
        );
      }
      if (!qaCheck.passed) {
        throw new ConflictError(
          "Record has not passed A6 Quality Assurance and cannot be approved for publishing.",
          "QA_REQUIRED"
        );
      }
    }

    // Reconcile against live website before retrying failed publish
    if (
      current.workflow_status === "publish_failed" &&
      (body.target_status === "publishing" || body.target_status === "approved_for_publishing")
    ) {
      const reconciled = await reconcileExistingNvPublication(body.type, body.id, actor.name);
      if (reconciled) {
        return apiSuccess(
          {
            reconciled: true,
            workflow_status: "published" as UnifiedWorkflowStatus,
            record: reconciled
          },
          200,
          requestId
        );
      }
    }

    const nowIso = new Date().toISOString();
    const patch: Record<string, unknown> = {
      ...buildWorkflowWritePatch(body.target_status, hasWorkflowColumn),
      updated_by: actor.name
    };

    if (body.target_status === "approved_for_publishing") {
      patch.approved_at = nowIso;
      patch.approved_by = actor.name;
      if (body.notes?.trim()) patch.review_notes = body.notes.trim();
    } else if (body.target_status === "rejected") {
      patch.review_notes = [body.reason?.trim(), body.notes?.trim()].filter(Boolean).join(" — ");
    } else if (body.target_status === "needs_revision") {
      const msg = [body.reason?.trim(), body.notes?.trim()].filter(Boolean).join(" — ");
      patch.preparation_notes = msg;
      patch.review_notes = msg;
      patch.preparation_version = currentVersion + 1;
    }

    const { data: updated, error: updErr } = await sb
      .from(table)
      .update(patch)
      .eq("id", body.id)
      .select("*")
      .single();

    if (updErr) throw new AppError("DATABASE_ERROR", updErr.message, 500);

    // Record human review decision if linked to a batch
    if (
      row.batch_id &&
      (body.target_status === "approved_for_publishing" ||
        body.target_status === "rejected" ||
        body.target_status === "needs_revision")
    ) {
      const dec =
        body.target_status === "approved_for_publishing"
          ? "approved"
          : body.target_status === "rejected"
            ? "rejected"
            : "revision_requested";
      await sb.from("review_decisions").upsert(
        {
          batch_id: row.batch_id,
          content_type: body.type,
          record_id: body.id,
          decision: dec,
          reviewed_version: currentVersion,
          reviewer_id: actor.id,
          reviewer_name: actor.name,
          rejection_reason: dec === "rejected" ? body.reason?.trim() ?? null : null,
          review_notes: (body.notes?.trim() || body.reason?.trim()) ?? null,
          reviewed_at: nowIso
        },
        { onConflict: "batch_id,content_type,record_id" }
      );
    }

    // Optionally invoke website publishing after approved_for_publishing or retry
    if (
      body.invoke_publish &&
      (body.target_status === "approved_for_publishing" || body.target_status === "publishing")
    ) {
      const published = await publishCanonicalRecordToNV(body.type, body.id, actor.name);
      return apiSuccess(
        {
          reconciled: false,
          workflow_status: "published" as UnifiedWorkflowStatus,
          record: published
        },
        200,
        requestId
      );
    }

    return apiSuccess(
      {
        reconciled: false,
        workflow_status: body.target_status,
        record: updated
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
