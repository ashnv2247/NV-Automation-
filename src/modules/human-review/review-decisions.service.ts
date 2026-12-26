import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { approveAndPublishCanonicalRecord } from "@/modules/canonical/canonical.service";
import { approveAndPublishMagazine } from "@/modules/magazines/magazines.service";
import type { ReviewContentType, ReviewDecisionType } from "@/types/human-review";
import { getReviewBatchDetail } from "./review-batches.service";

function tableForType(type: ReviewContentType): string {
  if (type === "event") return "events";
  if (type === "business") return "businesses";
  if (type === "offer") return "offers";
  if (type === "social_media") return "social_media_posts";
  return "magazines";
}

export async function recordReviewDecisions(input: {
  batchId: string;
  items: Array<{ content_type: ReviewContentType; record_id: string }>;
  decision: ReviewDecisionType;
  rejectionReason?: string;
  reviewNotes?: string;
  reviewerId: string | null;
  reviewerName: string;
}) {
  if (input.items.length === 0) {
    throw new ValidationError("Select at least one record.");
  }
  if (input.decision === "rejected" && !input.rejectionReason?.trim()) {
    throw new ValidationError("A rejection reason is required.");
  }
  if (input.decision === "revision_requested" && !input.reviewNotes?.trim()) {
    throw new ValidationError("Editorial revision instructions are required.");
  }

  const sb = getSupabaseAdmin();
  const { data: batch } = await sb.from("review_batches").select("id").eq("id", input.batchId).maybeSingle();
  if (!batch) throw new NotFoundError("Review batch not found.");

  const results: Array<{
    content_type: ReviewContentType;
    record_id: string;
    success: boolean;
    error?: string;
  }> = [];

  for (const item of input.items) {
    try {
      if (item.content_type === "social_media") {
        const { data: smRec, error: smErr } = await sb
          .from("social_media_posts")
          .select("id, batch_id, status, preparation_status, preparation_version")
          .eq("id", item.record_id)
          .maybeSingle();
        if (smErr) throw new Error(smErr.message);
        if (!smRec) throw new Error("Social media post not found.");
        if (smRec.batch_id !== input.batchId) throw new Error("Post does not belong to this batch.");

        const currentVersion = Number(smRec.preparation_version ?? 0);
        const nowIso = new Date().toISOString();

        const { error: decErr } = await sb.from("review_decisions").upsert(
          {
            batch_id: input.batchId,
            content_type: "social_media",
            record_id: item.record_id,
            decision: input.decision,
            reviewed_version: currentVersion,
            reviewer_id: input.reviewerId,
            reviewer_name: input.reviewerName,
            rejection_reason: input.decision === "rejected" ? input.rejectionReason?.trim() ?? null : null,
            review_notes: input.reviewNotes?.trim() ?? null,
            reviewed_at: nowIso
          },
          { onConflict: "batch_id,content_type,record_id" }
        );
        if (decErr) throw new Error(decErr.message);

        if (input.decision === "approved") {
          await sb
            .from("social_media_posts")
            .update({
              status: "Approved",
              reviewed_by: input.reviewerId,
              reviewed_at: nowIso,
              updated_by: input.reviewerName
            })
            .eq("id", item.record_id);
        } else if (input.decision === "rejected") {
          await sb
            .from("social_media_posts")
            .update({
              status: "Rejected",
              review_feedback: [input.rejectionReason, input.reviewNotes].filter(Boolean).join(" — "),
              reviewed_by: input.reviewerId,
              reviewed_at: nowIso,
              updated_by: input.reviewerName
            })
            .eq("id", item.record_id);
        } else if (input.decision === "revision_requested") {
          await sb
            .from("social_media_posts")
            .update({
              status: "Needs Revision",
              preparation_status: "needs_revision",
              preparation_version: currentVersion + 1,
              review_feedback: input.reviewNotes?.trim() ?? null,
              reviewed_by: input.reviewerId,
              reviewed_at: nowIso,
              qa_completed_at: null,
              qa_completed_by: null,
              updated_by: input.reviewerName
            })
            .eq("id", item.record_id);
        }

        results.push({ content_type: item.content_type, record_id: item.record_id, success: true });
        continue;
      }

      const table = tableForType(item.content_type);
      const { data: rec, error: recErr } = await sb
        .from(table)
        .select("id, batch_id, status, preparation_version, is_published")
        .eq("id", item.record_id)
        .maybeSingle();

      if (recErr) throw new Error(recErr.message);
      if (!rec) throw new Error("Record not found.");
      if (rec.batch_id !== input.batchId) throw new Error("Record does not belong to this batch.");

      const currentVersion = Number(rec.preparation_version ?? 0);
      const nowIso = new Date().toISOString();

      const { error: decErr } = await sb.from("review_decisions").upsert(
        {
          batch_id: input.batchId,
          content_type: item.content_type,
          record_id: item.record_id,
          decision: input.decision,
          reviewed_version: currentVersion,
          reviewer_id: input.reviewerId,
          reviewer_name: input.reviewerName,
          rejection_reason: input.decision === "rejected" ? input.rejectionReason?.trim() ?? null : null,
          review_notes: input.reviewNotes?.trim() ?? null,
          reviewed_at: nowIso
        },
        { onConflict: "batch_id,content_type,record_id" }
      );
      if (decErr) throw new Error(decErr.message);

      if (input.decision === "rejected") {
        await sb
          .from(table)
          .update({
            status: "rejected",
            review_notes: [input.rejectionReason, input.reviewNotes].filter(Boolean).join(" — "),
            updated_by: input.reviewerName
          })
          .eq("id", item.record_id);
      } else if (input.decision === "revision_requested") {
        await sb
          .from(table)
          .update({
            status: "preparing",
            preparation_status: "needs_revision",
            preparation_version: currentVersion + 1,
            preparation_notes: input.reviewNotes?.trim() ?? null,
            review_notes: input.reviewNotes?.trim() ?? null,
            updated_by: input.reviewerName
          })
          .eq("id", item.record_id);
      } else if (input.decision === "approved" && rec.status === "rejected") {
        await sb
          .from(table)
          .update({ status: "preparing", updated_by: input.reviewerName })
          .eq("id", item.record_id);
      }

      results.push({ content_type: item.content_type, record_id: item.record_id, success: true });
    } catch (err) {
      results.push({
        content_type: item.content_type,
        record_id: item.record_id,
        success: false,
        error: err instanceof Error ? err.message : "Failed to save decision."
      });
    }
  }

  const updatedDetail = await getReviewBatchDetail(input.batchId);
  await sb
    .from("review_batches")
    .update({ review_status: updatedDetail.batch.review_status })
    .eq("id", input.batchId);

  return {
    results,
    succeeded_count: results.filter((r) => r.success).length,
    failed_count: results.filter((r) => !r.success).length,
    batch: updatedDetail.batch
  };
}

export async function publishBatchSelection(input: {
  batchId: string;
  items: Array<{ content_type: ReviewContentType; record_id: string }>;
  actorLabel: string;
}) {
  if (input.items.length === 0) {
    throw new ValidationError("Select at least one approved item to publish.");
  }

  const detail = await getReviewBatchDetail(input.batchId);
  const itemMap = new Map(detail.items.map((i) => [`${i.content_type}:${i.id}`, i]));
  const sb = getSupabaseAdmin();

  await sb.from("review_batches").update({ review_status: "publishing" }).eq("id", input.batchId);

  // Publish businesses before offers so business external_record_id resolves cleanly
  const order: Record<ReviewContentType, number> = {
    business: 1,
    event: 2,
    magazine: 3,
    offer: 4,
    social_media: 5
  };
  const sorted = [...input.items]
    .filter((i) => i.content_type !== "social_media")
    .sort((a, b) => order[a.content_type] - order[b.content_type]);

  const results: Array<{
    content_type: ReviewContentType;
    record_id: string;
    title: string;
    success: boolean;
    published_url: string | null;
    error: string | null;
  }> = [];

  for (const target of sorted) {
    const item = itemMap.get(`${target.content_type}:${target.record_id}`);
    if (!item) {
      results.push({
        content_type: target.content_type,
        record_id: target.record_id,
        title: target.record_id,
        success: false,
        published_url: null,
        error: "Record does not belong to this batch."
      });
      continue;
    }

    if (item.is_published) {
      results.push({
        content_type: target.content_type,
        record_id: target.record_id,
        title: item.title,
        success: true,
        published_url: item.published_url,
        error: null
      });
      continue;
    }

    if (item.eligibility.errors.length > 0 && !item.last_publish_error) {
      results.push({
        content_type: target.content_type,
        record_id: target.record_id,
        title: item.title,
        success: false,
        published_url: null,
        error: item.eligibility.errors.join(" ")
      });
      continue;
    }

    if (item.decision?.decision !== "approved" && item.status !== "approved") {
      results.push({
        content_type: target.content_type,
        record_id: target.record_id,
        title: item.title,
        success: false,
        published_url: null,
        error: "Record must be approved by a human reviewer before publishing."
      });
      continue;
    }

    try {
      if (target.content_type === "social_media") {
        throw new Error("Social media posts cannot be dispatched to website publishing.");
      }
      const published =
        target.content_type === "magazine"
          ? await approveAndPublishMagazine(target.record_id, input.actorLabel)
          : await approveAndPublishCanonicalRecord(target.content_type, target.record_id, input.actorLabel);

      results.push({
        content_type: target.content_type,
        record_id: target.record_id,
        title: item.title,
        success: true,
        published_url: published.published_url ?? null,
        error: null
      });
    } catch (err) {
      results.push({
        content_type: target.content_type,
        record_id: target.record_id,
        title: item.title,
        success: false,
        published_url: null,
        error: err instanceof Error ? err.message : "Publication failed."
      });
    }
  }

  const finalDetail = await getReviewBatchDetail(input.batchId);
  await sb
    .from("review_batches")
    .update({
      review_status: finalDetail.batch.review_status,
      ...(finalDetail.batch.review_status === "completed"
        ? { completed_at: new Date().toISOString(), completed_by: input.actorLabel }
        : {})
    })
    .eq("id", input.batchId);

  return {
    published_count: results.filter((r) => r.success).length,
    failed_count: results.filter((r) => !r.success).length,
    results,
    batch: finalDetail.batch
  };
}
