import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { AppError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const db = await getSupabaseUserClient();
    const queries = [
      ["events", "events", null, null],
      ["businesses", "businesses", null, null],
      ["offers", "offers", null, null],
      ["leads", "outreach_leads", "archived_at", null],
      ["contacts", "outreach_contacts", "archived_at", null],
      ["segments", "outreach_segments", "archived_at", null],
      ["templates", "outreach_email_templates", "archived_at", null],
      ["campaigns", "outreach_campaigns", "archived_at", null],
      ["ready_campaigns", "outreach_campaigns", "email_campaign_status", "ready"]
    ] as const;
    const counts: Record<string, number> = {};
    const results = await Promise.all(queries.map(async ([key, table, column, value]) => {
      let query = db.from(table).select("id", { count: "exact", head: true });
      if (column === "archived_at") query = query.is(column, null);
      else if (column && value) query = query.eq(column, value);
      const { count, error } = await query;
      if (error) throw new AppError("DATABASE_ERROR", `${table}: ${error.message}`, 500);
      return [key, count ?? 0] as const;
    }));
    for (const [key, count] of results) counts[key] = count;

    const [events, businesses, offers, leads, campaigns] = await Promise.all([
      db.from("events").select("id,title,status,updated_at").order("updated_at", { ascending: false }).limit(5),
      db.from("businesses").select("id,business_name,status,updated_at").order("updated_at", { ascending: false }).limit(5),
      db.from("offers").select("id,title,status,updated_at").order("updated_at", { ascending: false }).limit(5),
      db.from("outreach_leads").select("id,business_name,lead_status,updated_at").is("archived_at", null).order("updated_at", { ascending: false }).limit(5),
      db.from("outreach_campaigns").select("id,campaign_name,email_campaign_status,updated_at").is("archived_at", null).order("updated_at", { ascending: false }).limit(5)
    ]);
    for (const result of [events, businesses, offers, leads, campaigns]) {
      if (result.error) throw new AppError("DATABASE_ERROR", result.error.message, 500);
    }
    const recent = [
      ...(events.data ?? []).map(row => ({ id: row.id, title: row.title, type: "Event", status: row.status, updated_at: row.updated_at, href: `/events/${row.id}` })),
      ...(businesses.data ?? []).map(row => ({ id: row.id, title: row.business_name, type: "Business", status: row.status, updated_at: row.updated_at, href: `/businesses/${row.id}` })),
      ...(offers.data ?? []).map(row => ({ id: row.id, title: row.title, type: "Offer", status: row.status, updated_at: row.updated_at, href: `/offers/${row.id}` })),
      ...(leads.data ?? []).map(row => ({ id: row.id, title: row.business_name, type: "Lead", status: row.lead_status, updated_at: row.updated_at, href: "/leads" })),
      ...(campaigns.data ?? []).map(row => ({ id: row.id, title: row.campaign_name, type: "Campaign", status: row.email_campaign_status, updated_at: row.updated_at, href: "/outreach/campaigns" }))
    ].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, 8);

    return apiSuccess({ operator: { name: actor.name, role: actor.role }, counts, recent }, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
