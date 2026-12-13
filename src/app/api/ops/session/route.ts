import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listNotifications, markNotificationRead } from "@/modules/notifications/notifications.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    return apiSuccess(
      {
        active_operator: actor,
        notifications: listNotifications(actor.id)
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}

const sessionSchema = z.object({ action: z.literal("mark_notification_read"), notification_id: z.string().uuid() });

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const body = sessionSchema.parse(await parseJsonBody(request));
    return apiSuccess(markNotificationRead(body.notification_id), 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
