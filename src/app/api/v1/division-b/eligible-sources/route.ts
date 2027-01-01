import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { listEligibleSources } from "@/modules/division-b/division-b.service";
import { SOURCE_TYPES, type DivBSourceType } from "@/types/division-b";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    authenticateDivBAgent(request, ["B1", "B2", "B3", "B4", "B5"]);
    const url = new URL(request.url);
    const rawType = url.searchParams.get("source_type");
    const sourceType = rawType && (SOURCE_TYPES as readonly string[]).includes(rawType)
      ? (rawType as DivBSourceType)
      : undefined;
    const sources = await listEligibleSources({
      sourceType,
      suburb: url.searchParams.get("suburb") ?? undefined,
      limit: Number(url.searchParams.get("limit") ?? 200)
    });
    return apiSuccess({ sources }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
