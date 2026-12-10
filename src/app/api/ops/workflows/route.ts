import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getOpsStore } from "@/lib/database/store";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import {
  listApprovalPolicies,
  listWorkflows,
  updateApprovalPolicy,
  updateWorkflowSettings
} from "@/modules/workflows/workflows.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "workflows.read");
    const store = getOpsStore();
    return apiSuccess(
      {
        workflows: listWorkflows(),
        approval_policies: listApprovalPolicies(),
        lookups: {
          event_types: store.state.eventTypes,
          event_categories: store.state.eventCategories,
          business_categories: store.state.businessCategories,
          offer_types: store.state.offerTypes
        }
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}

const workflowPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_workflow"),
    workflow_code: z.enum(["W01", "W04B"]),
    enabled: z.boolean().optional(),
    configuration: z.record(z.unknown()).optional()
  }),
  z.object({
    action: z.literal("update_policy"),
    content_type: z.enum(["event", "business", "offer"]),
    approval_required: z.boolean().optional(),
    separate_publication_approval: z.boolean().optional(),
    required_reviewer_role: z.enum(["super_admin", "operations_manager", "reviewer", "viewer"]).optional()
  })
]);

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "workflows.configure");
    const body = workflowPatchSchema.parse(await parseJsonBody(request));

    if (body.action === "update_workflow") {
      return apiSuccess(updateWorkflowSettings(body.workflow_code, body, actor), 200, requestId);
    }
    return apiSuccess(updateApprovalPolicy(body.content_type, body, actor), 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
