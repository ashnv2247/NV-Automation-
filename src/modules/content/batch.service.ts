import { ValidationError } from "@/lib/errors";
import { ensurePublicationJobForApprovedItem } from "@/modules/publishing/publishing.service";
import { AuthenticatedActor } from "@/types/domain";
import { createBusinessItem, createEventItem, createOfferItem } from "./content.service";
import { batchSubmissionSchema } from "./schemas";

export interface BatchItemOutcome {
  kind: "business" | "event" | "offer";
  client_ref?: string;
  success: boolean;
  content_item_id?: string;
  review_status?: string;
  duplicate_warnings?: unknown[];
  error?: string;
}

export async function processBatchSubmission(rawBody: unknown, actor: AuthenticatedActor) {
  const maxItems = Number(process.env.AGENT_BATCH_MAX_ITEMS || 50);
  const parsed = batchSubmissionSchema.parse(rawBody);
  const totalCount = parsed.businesses.length + parsed.events.length + parsed.offers.length;

  if (totalCount === 0) {
    throw new ValidationError("Batch submission must contain at least one business, event, or offer.");
  }
  if (totalCount > maxItems) {
    throw new ValidationError(`Batch size ${totalCount} exceeds maximum limit of ${maxItems} items.`);
  }

  const outcomes: BatchItemOutcome[] = [];
  const clientRefMap = new Map<string, string>();
  const onAutoApproved = (item: Parameters<typeof ensurePublicationJobForApprovedItem>[0], rev: Parameters<typeof ensurePublicationJobForApprovedItem>[1]) => {
    ensurePublicationJobForApprovedItem(item, rev, actor);
  };

  // 1. Businesses first so client_refs can be resolved by offers
  for (const entry of parsed.businesses) {
    try {
      const created = await createBusinessItem(
        { ...entry.data, run_id: entry.data.run_id ?? parsed.run_id ?? null },
        actor,
        onAutoApproved
      );
      clientRefMap.set(entry.client_ref, created.item.id);
      outcomes.push({
        kind: "business",
        client_ref: entry.client_ref,
        success: true,
        content_item_id: created.item.id,
        review_status: created.item.review_status,
        duplicate_warnings: created.current_revision?.duplicate_warnings ?? []
      });
    } catch (err) {
      outcomes.push({
        kind: "business",
        client_ref: entry.client_ref,
        success: false,
        error: err instanceof Error ? err.message : "Failed to create business."
      });
    }
  }

  // 2. Events
  for (const evt of parsed.events) {
    try {
      const created = await createEventItem(
        { ...evt, run_id: evt.run_id ?? parsed.run_id ?? null },
        actor,
        onAutoApproved
      );
      outcomes.push({
        kind: "event",
        success: true,
        content_item_id: created.item.id,
        review_status: created.item.review_status,
        duplicate_warnings: created.current_revision?.duplicate_warnings ?? []
      });
    } catch (err) {
      outcomes.push({
        kind: "event",
        success: false,
        error: err instanceof Error ? err.message : "Failed to create event."
      });
    }
  }

  // 3. Offers (resolving business_client_ref if provided)
  for (const offer of parsed.offers) {
    try {
      const resolvedBizId = offer.business_id ?? (offer.business_client_ref ? clientRefMap.get(offer.business_client_ref) : undefined);
      if (!resolvedBizId) {
        throw new ValidationError("Offer could not resolve business_id or business_client_ref.");
      }
      const created = await createOfferItem(
        { ...offer, business_id: resolvedBizId, run_id: offer.run_id ?? parsed.run_id ?? null },
        actor,
        onAutoApproved
      );
      outcomes.push({
        kind: "offer",
        success: true,
        content_item_id: created.item.id,
        review_status: created.item.review_status,
        duplicate_warnings: created.current_revision?.duplicate_warnings ?? []
      });
    } catch (err) {
      outcomes.push({
        kind: "offer",
        success: false,
        error: err instanceof Error ? err.message : "Failed to create offer."
      });
    }
  }

  return {
    total: totalCount,
    succeeded: outcomes.filter((o) => o.success).length,
    failed: outcomes.filter((o) => !o.success).length,
    outcomes
  };
}
