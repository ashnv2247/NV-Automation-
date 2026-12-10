import { apiSuccess } from "@/lib/api/response";

export async function GET() {
  return apiSuccess({
    status: "ok",
    service: "muse-ops-platform",
    version: "v1",
    timestamp: new Date().toISOString()
  });
}
