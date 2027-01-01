import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listEligibleSources } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { SOURCE_TYPES, type DivBSourceType } from "@/types/division-b";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.read");
    const url = new URL(request.url);
    const rawType = url.searchParams.get("source_type");
    const sourceType = rawType && (SOURCE_TYPES as readonly string[]).includes(rawType)
      ? (rawType as DivBSourceType)
      : undefined;
    const sources = await listEligibleSources({
      sourceType,
      suburb: url.searchParams.get("suburb") ?? undefined,
      limit: Number(url.searchParams.get("limit") ?? 100)
    });
    return apiSuccess({ sources }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
