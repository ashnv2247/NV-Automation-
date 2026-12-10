import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { getOpsStore } from "@/lib/database/store";
import { NotificationRecord } from "@/types/domain";

export interface SendNotificationInput {
  recipientUserId?: string | null;
  recipientEmail?: string | null;
  notificationType: string;
  title: string;
  message: string;
  resourceType?: string | null;
  resourceId?: string | null;
  actionUrl?: string | null;
  sendEmail?: boolean;
}

async function sendEmailViaAdapter(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<"sent" | "skipped" | "failed"> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // Explicitly labeled development notification adapter
    console.info(`[DEV_NOTIFICATION_ADAPTER] Email skipped (no RESEND_API_KEY). To=${params.to} Subject="${params.subject}"`);
    return "skipped";
  }

  try {
    const resend = new Resend(apiKey);
    const from = process.env.NOTIFICATION_FROM_EMAIL || "ops@neighbourhoodvoice.local";
    await resend.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text
    });
    return "sent";
  } catch (err) {
    console.error("[EMAIL_NOTIFICATION_ERROR]", err);
    return "failed";
  }
}

export async function createNotification(input: SendNotificationInput): Promise<NotificationRecord> {
  const store = getOpsStore();
  let emailStatus: NotificationRecord["email_status"] = "skipped";

  if (input.sendEmail && input.recipientEmail) {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const fullUrl = input.actionUrl ? `${baseUrl}${input.actionUrl}` : baseUrl;
    emailStatus = await sendEmailViaAdapter({
      to: input.recipientEmail,
      subject: `[Muse Ops] ${input.title}`,
      html: `<p>${input.message}</p><p><a href="${fullUrl}">Open in Operations Dashboard</a></p>`,
      text: `${input.message}\n\nOpen in Operations Dashboard: ${fullUrl}`
    });
  }

  const record: NotificationRecord = {
    id: randomUUID(),
    recipient_user_id: input.recipientUserId ?? null,
    notification_type: input.notificationType,
    title: input.title,
    message: input.message,
    resource_type: input.resourceType ?? null,
    resource_id: input.resourceId ?? null,
    action_url: input.actionUrl ?? null,
    read_at: null,
    email_status: emailStatus,
    created_at: new Date().toISOString()
  };

  store.state.notifications.unshift(record);
  return record;
}

export function listNotifications(userId?: string): NotificationRecord[] {
  const store = getOpsStore();
  if (!userId) return store.state.notifications;
  return store.state.notifications.filter((n) => !n.recipient_user_id || n.recipient_user_id === userId);
}

export function markNotificationRead(id: string): NotificationRecord | null {
  const store = getOpsStore();
  const found = store.state.notifications.find((n) => n.id === id);
  if (!found) return null;
  found.read_at = new Date().toISOString();
  return found;
}
