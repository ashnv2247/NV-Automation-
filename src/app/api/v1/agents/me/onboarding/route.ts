import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { isCloudinaryConfigured } from "@/modules/media/cloudinary.service";
import { hasPermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const missing: string[] = [];
    if (!isCloudinaryConfigured()) {
      missing.push("CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET (using local fallback)");
    }

    return apiSuccess(
      {
        platform: "Neighbourhood Voice Automation",
        documentation: "AGENT.md",
        docs_endpoint: "/api/v1/agents/me/docs",
        agent_name: actor.name,
        agent_code: actor.agent_code,
        connection_status: "connected",
        environment: process.env.NODE_ENV === "production" ? "production" : "development",
        assigned_role: actor.workflow_code,
        supported_content_types: ["events", "businesses", "offers"],
        supported_workflows: ["screening", "content_preparation", "publishing_readiness"],
        publishing_channels: ["website", "facebook", "instagram", "email"],
        image_storage_provider: isCloudinaryConfigured() ? "cloudinary" : "supabase_fallback",
        media_upload_mode: "cloudinary_mcp_direct",
        read_access: hasPermission(actor, "events.read") || hasPermission(actor, "businesses.read"),
        draft_write_access: hasPermission(actor, "events.update") || hasPermission(actor, "businesses.update"),
        image_upload_access: hasPermission(actor, "media.upload"),
        commit_access: hasPermission(actor, "events.update") || hasPermission(actor, "businesses.update"),
        publishing_access: hasPermission(actor, "publications.report"),
        storage_delete_access: hasPermission(actor, "media.upload"),
        permissions: actor.permissions,
        missing_configuration: missing,
        onboarding_status: "ready"
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
