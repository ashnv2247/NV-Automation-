import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getOpsStore } from "@/lib/database/store";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { enrichContentItem } from "@/modules/content/content.service";
import { listPublicationJobs } from "@/modules/publishing/publishing.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const store = getOpsStore();
    const items = store.state.contentItems.filter((i) => !i.archived_at);
    const enriched = items.map(enrichContentItem);

    const byType = (type: "event" | "business" | "offer") => {
      const subset = items.filter((i) => i.content_type === type);
      return {
        total: subset.length,
        submitted: subset.filter((i) => i.review_status === "submitted" || i.review_status === "under_review").length,
        approved: subset.filter((i) => i.review_status === "approved").length,
        changes_requested: subset.filter((i) => i.review_status === "changes_requested").length
      };
    };

    const jobs = listPublicationJobs();
    const nowMs = Date.now();
    const soonMs = nowMs + 7 * 86_400_000;

    const expiringOffers = enriched.filter((e) => {
      if (e.item.content_type !== "offer" || !e.current_revision?.offer_data?.expires_at) return false;
      const exp = new Date(e.current_revision.offer_data.expires_at).getTime();
      return exp > nowMs && exp <= soonMs;
    });

    const upcomingEvents = enriched
      .filter((e) => {
        if (e.item.content_type !== "event" || !e.current_revision?.event_data?.starts_at) return false;
        return new Date(e.current_revision.event_data.starts_at).getTime() > nowMs;
      })
      .slice(0, 5);

    return apiSuccess(
      {
        operator: { id: actor.id, name: actor.name, email: actor.email, role: actor.role },
        summary: {
          events: byType("event"),
          businesses: byType("business"),
          offers: byType("offer"),
          pending_reviews: items.filter((i) => ["submitted", "under_review"].includes(i.review_status)).length,
          eligible_publication_jobs: jobs.filter(
            (j) =>
              j.job.status === "queued" &&
              (j.job.approval_status === "approved" || j.job.approval_status === "not_required") &&
              !j.job.blocked_reason
          ).length,
          blocked_publication_jobs: jobs.filter((j) => Boolean(j.job.blocked_reason)).length,
          published_records: jobs.filter((j) => j.job.status === "published").length,
          failed_publication_jobs: jobs.filter((j) => ["failed", "verification_required"].includes(j.job.status)).length
        },
        recent_submissions: enriched.slice(0, 6),
        recent_publications: jobs.slice(0, 6),
        agents: store.state.agents,
        expiring_offers: expiringOffers.slice(0, 5),
        upcoming_events: upcomingEvents
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
