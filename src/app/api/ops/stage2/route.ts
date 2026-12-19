import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  commitBatchEligible,
  commitPreparedContent,
  commitSelectedRecords,
  inspectStage2Record,
  listApprovedForPreparation,
  listBatchPreparationSummaries,
  reopenPreparation,
  setChannelReadiness,
  startPreparation,
  updatePreparationDraft
} from "@/modules/canonical/stage2.service";
import { PreparationStatus } from "@/modules/canonical/workflow";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const channelStatusEnum = z.enum(["not_selected", "pending", "ready", "published", "failed", "archived"]);
const channelsSchema = z.object({
  website: channelStatusEnum.optional(),
  facebook: channelStatusEnum.optional(),
  instagram: channelStatusEnum.optional(),
  email: channelStatusEnum.optional()
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") ?? "list";

    if (mode === "batches") {
      const batchId = url.searchParams.get("batch_id") || undefined;
      return apiSuccess({ batches: await listBatchPreparationSummaries(batchId) }, 200, requestId);
    }
    if (mode === "inspect") {
      const type = (url.searchParams.get("type") ?? "event") as Stage2ContentType;
      const id = url.searchParams.get("id") ?? "";
      return apiSuccess(await inspectStage2Record(type, id), 200, requestId);
    }

    const type = (url.searchParams.get("type") ?? "all") as Stage2ContentType | "all";
    const data = await listApprovedForPreparation({
      type,
      batch_id: url.searchParams.get("batch_id") || undefined,
      batch_name: url.searchParams.get("batch_name") || undefined,
      preparation_status: (url.searchParams.get("preparation_status") || undefined) as PreparationStatus | undefined,
      image_availability: (url.searchParams.get("image_availability") || undefined) as
        | "permanent"
        | "external_only"
        | "missing"
        | undefined,
      completeness: (url.searchParams.get("completeness") || undefined) as "complete" | "incomplete" | undefined,
      search: url.searchParams.get("search") || undefined,
      page: Number(url.searchParams.get("page") || 1),
      page_size: Number(url.searchParams.get("page_size") || 50)
    });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const mutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start_preparation"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid()
  }),
  z.object({
    action: z.literal("update_draft"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    draft: z.record(z.unknown()),
    expected_version: z.number().int().nonnegative().optional().nullable(),
    notes: z.string().optional().nullable()
  }),
  z.object({
    action: z.literal("commit"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    expected_version: z.number().int().nonnegative().optional().nullable(),
    channels: channelsSchema.optional(),
    notes: z.string().optional()
  }),
  z.object({
    action: z.literal("commit_batch"),
    type: z.enum(["event", "business", "offer"]),
    batch_id: z.string().uuid(),
    channels: channelsSchema.optional(),
    notes: z.string().optional()
  }),
  z.object({
    action: z.literal("commit_selected"),
    items: z.array(z.object({ type: z.enum(["event", "business", "offer"]), id: z.string().uuid() })).min(1),
    channels: channelsSchema.optional(),
    notes: z.string().optional()
  }),
  z.object({
    action: z.literal("reopen"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    reason: z.string().optional()
  }),
  z.object({
    action: z.literal("set_channels"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    channels: channelsSchema
  })
]);

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = mutationSchema.parse(await parseJsonBody(request));

    if (body.action === "commit_selected") {
      const types = new Set(body.items.map((i) => i.type));
      for (const t of types) {
        const perm = t === "business" ? "businesses.update" : t === "offer" ? "offers.update" : "events.update";
        requirePermission(actor, perm);
      }
      return apiSuccess(
        await commitSelectedRecords(body.items, { channels: body.channels, notes: body.notes }, actor.name),
        200,
        requestId
      );
    }

    const perm = body.type === "business" ? "businesses.update" : body.type === "offer" ? "offers.update" : "events.update";
    requirePermission(actor, perm);

    if (body.action === "start_preparation") {
      return apiSuccess(await startPreparation(body.type, body.id, actor.name), 200, requestId);
    }
    if (body.action === "update_draft") {
      return apiSuccess(
        await updatePreparationDraft(body.type, body.id, body.draft, body.expected_version, body.notes, actor.name),
        200,
        requestId
      );
    }
    if (body.action === "commit") {
      return apiSuccess(
        await commitPreparedContent(
          body.type,
          body.id,
          { expected_version: body.expected_version, channels: body.channels, notes: body.notes },
          actor.name
        ),
        200,
        requestId
      );
    }
    if (body.action === "commit_batch") {
      return apiSuccess(
        await commitBatchEligible(body.type, body.batch_id, { channels: body.channels, notes: body.notes }, actor.name),
        200,
        requestId
      );
    }
    if (body.action === "reopen") {
      return apiSuccess(await reopenPreparation(body.type, body.id, body.reason, actor.name), 200, requestId);
    }
    return apiSuccess(await setChannelReadiness(body.type, body.id, body.channels, actor.name), 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
