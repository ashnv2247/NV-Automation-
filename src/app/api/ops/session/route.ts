import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getOpsStore } from "@/lib/database/store";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listNotifications, markNotificationRead } from "@/modules/notifications/notifications.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const store = getOpsStore();
    return apiSuccess(
      {
        active_operator: actor,
        profiles: store.state.profiles,
        notifications: listNotifications(actor.id)
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}

const sessionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("switch_dev_operator"), profile_id: z.string().uuid() }),
  z.object({ action: z.literal("mark_notification_read"), notification_id: z.string().uuid() })
]);

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const body = sessionSchema.parse(await parseJsonBody(request));
    if (body.action === "mark_notification_read") {
      return apiSuccess(markNotificationRead(body.notification_id), 200, requestId);
    }

    const res = NextResponse.json({ success: true, data: { profile_id: body.profile_id }, request_id: requestId });
    res.cookies.set("nv_dev_operator_id", body.profile_id, { httpOnly: false, path: "/", sameSite: "lax" });
    return res;
  } catch (err) {
    return apiError(err, requestId);
  }
}
