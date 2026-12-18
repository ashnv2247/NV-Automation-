import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { listQaQueue, recordQaDecision } from "@/modules/canonical/qa.service";
import { QaStatus } from "@/modules/canonical/workflow";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") ?? "all") as Stage2ContentType | "all";
    if (type === "event") requirePermission(actor, "events.read");
    else if (type === "business") requirePermission(actor, "businesses.read");
    else requirePermission(actor, "events.read");

    const qaStatus = (url.searchParams.get("qa_status") ?? "all") as QaStatus | "all";
    const items = await listQaQueue({ type, qa_status: qaStatus });
    return apiSuccess({ items, total: items.length }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const qaBodySchema = z.object({
  type: z.enum(["event", "business", "offer"]),
  id: z.string().uuid(),
  action: z.enum(["approve", "reject", "request_changes"]),
  notes: z.string().optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const body = qaBodySchema.parse(await parseJsonBody(request));
    requirePermission(actor, body.type === "event" ? "events.review" : "businesses.review");

    const result = await recordQaDecision(body.type, body.id, body.action, body.notes, {
      id: actor.id,
      type: "agent",
      label: actor.agent_code
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
