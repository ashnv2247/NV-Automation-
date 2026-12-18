import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listQaQueue, recordQaDecision } from "@/modules/canonical/qa.service";
import { QaStatus } from "@/modules/canonical/workflow";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") ?? "all") as Stage2ContentType | "all";
    const qaStatus = (url.searchParams.get("qa_status") ?? "all") as QaStatus | "all";
    const items = await listQaQueue({ type, qa_status: qaStatus });
    return apiSuccess({ items, total: items.length }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const reviewActionSchema = z.object({
  type: z.enum(["event", "business", "offer"]),
  id: z.string().uuid(),
  action: z.enum(["approve", "reject", "request_changes"]),
  notes: z.string().optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = reviewActionSchema.parse(await parseJsonBody(request));
    requirePermission(actor, body.type === "event" ? "events.review" : "businesses.review");

    const result = await recordQaDecision(body.type, body.id, body.action, body.notes, {
      id: actor.id,
      type: "human",
      label: actor.name
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
