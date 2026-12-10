import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getOpsStore } from "@/lib/database/store";
import { NotFoundError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import {
  approvePublicationJob,
  claimPublicationJob,
  completePublicationJob,
  ensurePublicationJobForApprovedItem,
  listPublicationJobs,
  reconcilePublicationJob,
  retryPublicationJob
} from "@/modules/publishing/publishing.service";
import { simulateNeighbourhoodVoicePublish } from "@/modules/publishing/simulator";
import { isNvPublisherConfigured, publishJobToNeighbourhoodVoice } from "@/modules/publishing/nv-publisher";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const jobs = listPublicationJobs({ status });
    return apiSuccess({ jobs, count: jobs.length }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const pubActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve_job"), job_id: z.string().uuid() }),
  z.object({ action: z.literal("publish_nv"), job_id: z.string().uuid() }),
  z.object({ action: z.literal("retry_job"), job_id: z.string().uuid() }),
  z.object({ action: z.literal("queue_content"), content_item_id: z.string().uuid() }),
  z.object({
    action: z.literal("reconcile_job"),
    job_id: z.string().uuid(),
    outcome: z.enum(["verified_published", "confirmed_not_published"]),
    external_record_id: z.string().optional(),
    external_url: z.string().optional().nullable()
  }),
  z.object({ action: z.literal("simulate_publish"), job_id: z.string().uuid() })
]);

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = pubActionSchema.parse(await parseJsonBody(request));

    if (body.action === "approve_job") {
      const approvedJob = approvePublicationJob(body.job_id, actor);
      if (isNvPublisherConfigured() && !approvedJob.blocked_reason) {
        const published = await publishJobToNeighbourhoodVoice(body.job_id);
        return apiSuccess({ ...published, auto_published_to_nv: true }, 200, requestId);
      }
      return apiSuccess(approvedJob, 200, requestId);
    }
    if (body.action === "publish_nv") {
      requirePermission(actor, "publications.retry");
      const published = await publishJobToNeighbourhoodVoice(body.job_id);
      return apiSuccess(published, 200, requestId);
    }
    if (body.action === "retry_job") {
      return apiSuccess(retryPublicationJob(body.job_id, actor), 200, requestId);
    }
    if (body.action === "reconcile_job") {
      return apiSuccess(reconcilePublicationJob(body.job_id, actor, body), 200, requestId);
    }
    if (body.action === "queue_content") {
      requirePermission(actor, "publications.retry");
      const store = getOpsStore();
      const item = store.state.contentItems.find((i) => i.id === body.content_item_id);
      const rev = item?.approved_revision_id
        ? store.state.revisions.find((r) => r.id === item.approved_revision_id)
        : undefined;
      if (!item || !rev) throw new NotFoundError("Approved content item not found.");
      const job = ensurePublicationJobForApprovedItem(item, rev, actor);
      return apiSuccess(job, 201, requestId);
    }

    // Development Simulator Action
    requirePermission(actor, "publications.retry");
    const simAgent = getOpsStore().state.agents.find((a) => a.workflow_code === "W04B");
    if (!simAgent) throw new NotFoundError("W04B agent not found.");
    const agentActor = {
      type: "agent" as const,
      id: simAgent.id,
      agent_code: simAgent.agent_code,
      name: simAgent.name,
      workflow_id: simAgent.workflow_id,
      workflow_code: "W04B" as const,
      credential_id: "dev-simulator",
      permissions: simAgent.permissions
    };
    claimPublicationJob(body.job_id, agentActor);
    const simResult = simulateNeighbourhoodVoicePublish(body.job_id);
    const completed = await completePublicationJob(body.job_id, agentActor, {
      external_record_id: simResult.external_record_id,
      published_url: simResult.published_url,
      published_at: simResult.published_at,
      execution_notes: simResult.execution_notes,
      result_metadata: { simulated: true, simulator_notice: simResult.simulator_notice }
    });
    return apiSuccess({ ...completed, simulator_notice: simResult.simulator_notice }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
