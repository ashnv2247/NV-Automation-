import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  CanonicalContentType,
  resolveWorkflowStatus,
  UNIFIED_WORKFLOW_STATES,
  UnifiedWorkflowStatus,
  WORKFLOW_GROUPS,
  WORKFLOW_STATES
} from "@/modules/canonical/workflow-contract";

interface TypeCounts {
  total: number;
  event: number;
  business: number;
  offer: number;
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const sb = getSupabaseAdmin();

    // Explicit narrow column projections (avoids transferring heavy descriptions/raw payloads for summary counts)
    const eventCols = "id, title, suburb, status, preparation_status, is_published, last_publish_error, review_notes, updated_at";
    const businessCols = "id, business_name, suburb, status, preparation_status, is_published, last_publish_error, review_notes, updated_at";
    const offerCols = "id, title, suburb, status, preparation_status, is_published, last_publish_error, review_notes, updated_at";

    const [eventsRes, businessesRes, offersRes, leadsRes, contactsRes, campaignsRes, readyCampaignsRes] =
      await Promise.all([
        sb.from("events").select(eventCols).order("updated_at", { ascending: false }).limit(1000),
        sb.from("businesses").select(businessCols).order("updated_at", { ascending: false }).limit(1000),
        sb.from("offers").select(offerCols).order("updated_at", { ascending: false }).limit(1000),
        sb.from("outreach_leads").select("id", { count: "exact", head: true }).is("archived_at", null),
        sb.from("outreach_contacts").select("id", { count: "exact", head: true }).is("archived_at", null),
        sb.from("outreach_campaigns").select("id", { count: "exact", head: true }).is("archived_at", null),
        sb
          .from("outreach_campaigns")
          .select("id", { count: "exact", head: true })
          .eq("email_campaign_status", "ready")
      ]);

    for (const r of [eventsRes, businessesRes, offersRes]) {
      if (r.error) throw new AppError("DATABASE_ERROR", r.error.message, 500);
    }

    const byState = {} as Record<UnifiedWorkflowStatus, TypeCounts>;
    for (const s of UNIFIED_WORKFLOW_STATES) {
      byState[s] = { total: 0, event: 0, business: 0, offer: 0 };
    }

    const byType: Record<CanonicalContentType, number> = { event: 0, business: 0, offer: 0 };
    let schemaMode: "workflow_status" | "compatibility_adapter" = "compatibility_adapter";
    let ambiguousCount = 0;

    const rejectedRecords: Array<{
      id: string;
      type: CanonicalContentType;
      title: string;
      suburb: string | null;
      reason: string | null;
      updated_at: string;
      href: string;
    }> = [];

    const failedPublishes: Array<{
      id: string;
      type: CanonicalContentType;
      title: string;
      suburb: string | null;
      error: string;
      updated_at: string;
      href: string;
    }> = [];

    const recentContent: Array<{
      id: string;
      type: CanonicalContentType;
      title: string;
      suburb: string | null;
      workflow_status: UnifiedWorkflowStatus;
      responsible_agent: string;
      updated_at: string;
      href: string;
    }> = [];

    const datasets: Array<{ type: CanonicalContentType; rows: Array<Record<string, unknown>> }> = [
      { type: "event", rows: (eventsRes.data ?? []) as Array<Record<string, unknown>> },
      { type: "business", rows: (businessesRes.data ?? []) as Array<Record<string, unknown>> },
      { type: "offer", rows: (offersRes.data ?? []) as Array<Record<string, unknown>> }
    ];

    for (const { type, rows } of datasets) {
      for (const row of rows) {
        if ("workflow_status" in row && typeof row.workflow_status === "string") {
          schemaMode = "workflow_status";
        }
        const resolved = resolveWorkflowStatus({
          workflow_status: row.workflow_status as string | null | undefined,
          status: row.status as string | null | undefined,
          preparation_status: row.preparation_status as string | null | undefined,
          website_status: row.website_status as string | null | undefined,
          is_published: Boolean(row.is_published),
          last_publish_error: row.last_publish_error as string | null | undefined,
          preparation_draft: (row.preparation_draft as Record<string, unknown> | null) ?? null
        });

        if (resolved.is_ambiguous) ambiguousCount += 1;
        byType[type] += 1;
        byState[resolved.workflow_status].total += 1;
        byState[resolved.workflow_status][type] += 1;

        const title =
          type === "business"
            ? String(row.business_name ?? "Untitled Business")
            : String(row.title ?? "Untitled");
        const suburb = (row.suburb as string | null) ?? null;
        const href =
          type === "event"
            ? `/events/${String(row.id)}`
            : type === "business"
              ? `/businesses/${String(row.id)}`
              : `/offers/${String(row.id)}`;

        if (resolved.workflow_status === "rejected") {
          rejectedRecords.push({
            id: String(row.id),
            type,
            title,
            suburb,
            reason: (row.review_notes as string | null) ?? null,
            updated_at: String(row.updated_at),
            href
          });
        }

        if (resolved.workflow_status === "publish_failed") {
          failedPublishes.push({
            id: String(row.id),
            type,
            title,
            suburb,
            error: String(row.last_publish_error ?? "Unknown publishing error"),
            updated_at: String(row.updated_at),
            href
          });
        }

        recentContent.push({
          id: String(row.id),
          type,
          title,
          suburb,
          workflow_status: resolved.workflow_status,
          responsible_agent: WORKFLOW_STATES[resolved.workflow_status].responsibleLabel,
          updated_at: String(row.updated_at),
          href
        });
      }
    }

    recentContent.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    rejectedRecords.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    failedPublishes.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));

    const groups = WORKFLOW_GROUPS.map((g) => {
      const groupTotals = g.states.reduce<TypeCounts>(
        (acc, st) => ({
          total: acc.total + byState[st].total,
          event: acc.event + byState[st].event,
          business: acc.business + byState[st].business,
          offer: acc.offer + byState[st].offer
        }),
        { total: 0, event: 0, business: 0, offer: 0 }
      );
      return {
        key: g.key,
        label: g.label,
        description: g.description,
        totals: groupTotals,
        states: g.states.map((st) => ({
          value: st,
          label: WORKFLOW_STATES[st].label,
          responsible_agent: WORKFLOW_STATES[st].responsibleLabel,
          counts: byState[st]
        }))
      };
    });

    return apiSuccess(
      {
        operator: { name: actor.name, role: actor.role },
        schema_mode: schemaMode,
        ambiguous_count: ambiguousCount,
        total_records: byType.event + byType.business + byType.offer,
        by_type: byType,
        by_state: byState,
        groups,
        rejected_records: rejectedRecords.slice(0, 10),
        failed_publishes: failedPublishes.slice(0, 10),
        recent_content: recentContent.slice(0, 12),
        outreach_counts: {
          leads: leadsRes.count ?? 0,
          contacts: contactsRes.count ?? 0,
          campaigns: campaignsRes.count ?? 0,
          ready_campaigns: readyCampaignsRes.count ?? 0
        }
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
