import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { AppError, ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const membership = z.object({ kind: z.enum(["lead","contact","campaign"]), owner_id: z.string().uuid() });
const tables = { lead: ["outreach_lead_segments","lead_id"], contact: ["outreach_contact_segments","contact_id"], campaign: ["outreach_campaign_segments","campaign_id"] } as const;
const readPermissions = { lead: "leads.read", contact: "contacts.read", campaign: "campaigns.read" } as const;
const writePermissions = { lead: "segments.write", contact: "segments.write", campaign: "campaigns.write" } as const;

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const url = new URL(request.url);
    const input = membership.parse({ kind: url.searchParams.get("kind"), owner_id: url.searchParams.get("owner_id") });
    requirePermission(await getActiveHumanOperator(request), readPermissions[input.kind]);
    const [table, column] = tables[input.kind];
    const { data, error } = await (await getSupabaseUserClient()).from(table).select("segment_id").eq(column, input.owner_id);
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    return apiSuccess((data ?? []).map(row => row.segment_id), 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}

export async function PUT(request: Request) {
  const requestId = createRequestId();
  try {
    const input = membership.extend({ segment_ids: z.array(z.string().uuid()).max(500) }).parse(await parseJsonBody(request));
    requirePermission(await getActiveHumanOperator(request), writePermissions[input.kind]);
    const { data, error } = await (await getSupabaseUserClient()).rpc("outreach_set_segments", {
      p_kind: input.kind, p_owner_id: input.owner_id, p_segment_ids: [...new Set(input.segment_ids)]
    });
    if (error) throw new ValidationError(error.message);
    return apiSuccess({ count: data }, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
