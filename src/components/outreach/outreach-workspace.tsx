"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ICellRendererParams, ModuleRegistry } from "ag-grid-community";
import { Archive, Check, ChevronDown, ChevronRight, Filter, Plus, RefreshCw, Search, X } from "lucide-react";
import { useThemeStore } from "@/components/providers/app-providers";
import { GridPagination } from "@/components/shared/grid-pagination";
import { CampaignAudienceDetailPanel, CampaignAudienceGrid, CampaignAudienceRecipient } from "./campaign-audience-grid";
import { EmailLivePreview } from "./email-live-preview";
import { Resource, resourceConfig } from "@/modules/outreach/schemas";

ModuleRegistry.registerModules([AllCommunityModule]);
type Row = Record<string, unknown> & { id: string; created_at: string; updated_at?: string };
type Field = { key: string; label: string; type?: "email" | "date" | "textarea" | "select" | "relation"; options?: string[]; required?: boolean };
const commonStatus = {
  leads: ["new","researching","qualified","contacted","interested","not_interested","converted","invalid","archived"],
  contacts: ["active","inactive","archived"], segments: ["active","archived"],
  templates: ["draft","ready","archived"], campaigns: ["draft","ready","in_progress","paused","completed","cancelled","archived"], suppressions: []
};
const fields: Record<Resource, Field[]> = {
  leads: [
    { key: "business_name", label: "Business name", required: true }, { key: "contact_name", label: "Contact name" },
    { key: "contact_role", label: "Contact role" }, { key: "email", label: "Email", type: "email" },
    { key: "phone", label: "Phone" }, { key: "website_url", label: "Website URL" },
    { key: "category", label: "Category" }, { key: "subcategory", label: "Subcategory" },
    { key: "suburb", label: "Suburb" }, { key: "address", label: "Address" },
    { key: "source", label: "Source" }, { key: "source_url", label: "Source URL" },
    { key: "lead_status", label: "Status", type: "select", options: commonStatus.leads },
    { key: "business_description", label: "Description", type: "textarea" }, { key: "notes", label: "Notes", type: "textarea" }
  ],
  contacts: [
    { key: "display_name", label: "Display name", required: true }, { key: "full_name", label: "Full name" },
    { key: "email", label: "Email", type: "email", required: true }, { key: "business_id", label: "Business", type: "relation" },
    { key: "job_title", label: "Job title" }, { key: "phone", label: "Phone" },
    { key: "contact_type", label: "Type", type: "select", options: ["person","organization"] },
    { key: "contact_status", label: "Status", type: "select", options: commonStatus.contacts },
    { key: "newsletter_subscription_status", label: "Newsletter preference", type: "select", options: ["unknown","subscribed","unsubscribed"] },
    { key: "relationship_type", label: "Relationship" }, { key: "notes", label: "Notes", type: "textarea" }
  ],
  segments: [
    { key: "segment_name", label: "Segment name", required: true }, { key: "segment_description", label: "Description", type: "textarea" },
    { key: "segment_color", label: "Color" }, { key: "segment_status", label: "Status", type: "select", options: commonStatus.segments }
  ],
  templates: [
    { key: "template_name", label: "Template name", required: true }, { key: "template_description", label: "Description" },
    { key: "template_category", label: "Category" }, { key: "email_subject", label: "Subject" },
    { key: "preview_text", label: "Preview text" }, { key: "html_content", label: "HTML content", type: "textarea" },
    { key: "plain_text_content", label: "Plain text", type: "textarea" },
    { key: "email_template_status", label: "Status", type: "select", options: commonStatus.templates }
  ],
  campaigns: [
    { key: "campaign_name", label: "Campaign name", required: true },
    { key: "campaign_type", label: "Type", type: "select", options: ["lead_outreach","business_engagement","newsletter","event_promotion","offer_collection","partnership","general"] },
    { key: "campaign_description", label: "Description", type: "textarea" },
    { key: "campaign_objective", label: "Objective" }, { key: "campaign_instructions", label: "Muse instructions", type: "textarea" },
    { key: "email_template_id", label: "Email template", type: "relation" },
    { key: "start_date", label: "Start date", type: "date" }, { key: "end_date", label: "End date", type: "date" }
  ],
  suppressions: [
    { key: "email", label: "Email", type: "email", required: true },
    { key: "suppression_scope", label: "Scope", type: "select", options: ["all_email","newsletter","marketing_outreach"] },
    { key: "suppression_reason", label: "Reason", type: "select", options: ["unsubscribed","manual_exclusion","invalid_email","hard_bounce","complaint","other"] },
    { key: "suppression_source", label: "Source" }, { key: "notes", label: "Notes", type: "textarea" }
  ]
};
const names: Record<Resource,string> = { leads: "Leads", contacts: "Contacts", segments: "Segments", templates: "Email templates", campaigns: "Campaigns", suppressions: "Suppressions" };

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options?.headers }, cache: "no-store" });
  const body = await response.json();
  if (!body.success) throw new Error(body.error?.message ?? "Request failed");
  return body.data as T;
}

export function OutreachWorkspace({ resource }: { resource: Resource }) {
  const dark = useThemeStore(s => s.dark);
  const client = useQueryClient();
  const cfg = resourceConfig[resource];
  const session = useQuery({ queryKey: ["ops-session"], queryFn: () => api<{active_operator:{permissions:string[]}}>("/api/ops/session") });
  const permissions = session.data?.active_operator.permissions ?? [];
  const canWrite = permissions.includes(cfg.write);
  const canEditSegments = permissions.includes(resource === "campaigns" ? "campaigns.write" : "segments.write");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [draft, setDraft] = useState<Record<string,string> | null>(null);
  const [segmentIds, setSegmentIds] = useState<string[] | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const base = `/api/ops/outreach/${resource}`;
  const list = useQuery({
    queryKey: ["outreach",resource,page,pageSize,search,status],
    queryFn: () => api<{items:Row[];total:number;page:number;page_size:number}>(`${base}?page=${page}&page_size=${pageSize}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`)
  });
  const segments = useQuery({ queryKey: ["outreach","segments","options"], queryFn: () => api<{items:Row[]}>("/api/ops/outreach/segments?page_size=100"), enabled: resource === "leads" || resource === "contacts" || resource === "campaigns" });
  const memberships = useQuery({ queryKey: ["outreach","membership",resource,selected?.id], enabled: !!selected && (resource === "leads" || resource === "contacts" || resource === "campaigns"), queryFn: () => api<string[]>(`/api/ops/outreach/memberships?kind=${resource === "leads" ? "lead" : resource === "contacts" ? "contact" : "campaign"}&owner_id=${selected!.id}`) });
  const audience = useQuery({ queryKey: ["outreach","audience",selected?.id], enabled: resource === "campaigns" && !!selected, queryFn: () => api<{counts:Record<string,number>;total:number;recipients:CampaignAudienceRecipient[]}>(`/api/ops/outreach/campaign-audience?id=${selected!.id}`) });
  const summary = useQuery({ queryKey: ["outreach","segment-summary"], enabled: resource === "segments", queryFn: () => api<{items:Row[]}>("/api/ops/outreach/segment-summary") });
  const businesses = useQuery({ queryKey: ["outreach","business-options"], enabled: resource === "contacts", queryFn: () => api<Array<{id:string;business_name:string}>>("/api/ops/outreach/business-options") });
  const templates = useQuery({ queryKey: ["outreach","template-options"], enabled: resource === "campaigns", queryFn: () => api<{items:Row[]}>("/api/ops/outreach/templates?page_size=100") });
const STATUS_PILL_MAP: Record<string, string> = {
  new: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
  researching: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  qualified: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  contacted: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  interested: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60",
  converted: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  ready: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  in_progress: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  completed: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  draft: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700",
  paused: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  not_interested: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  invalid: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  inactive: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700",
  archived: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700"
};

function statusPill(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return <span className="text-xs text-muted-foreground">—</span>;
  const cls =
    STATUS_PILL_MAP[raw] ??
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize whitespace-nowrap ${cls}`}>
      {raw.replaceAll("_", " ")}
    </span>
  );
}

  const gridRows = useMemo(() => {
    const items = list.data?.items ?? [];
    if (resource !== "campaigns") return items;
    const out: Row[] = [];
    for (const item of items) {
      out.push(item);
      if (expandedIds[item.id]) {
        out.push({
          id: `${item.id}__detail`,
          created_at: item.created_at,
          __isDetail: true,
          __campaignId: item.id
        });
      }
    }
    return out;
  }, [list.data?.items, resource, expandedIds]);

const columns = useMemo<ColDef<Row>[]>(() => {
  const expandCol: ColDef<Row> = {
    headerName: "",
    width: 48,
    sortable: false,
    filter: false,
    resizable: false,
    cellRenderer: (p: ICellRendererParams<Row>) => {
      const row = p.data;
      if (!row || row.__isDetail) return null;
      const isOpen = Boolean(expandedIds[row.id]);
      return (
        <button
          type="button"
          aria-label={isOpen ? "Collapse audience" : "Expand audience"}
          aria-expanded={isOpen}
          onClick={(e) => {
            e.stopPropagation();
            setExpandedIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }));
          }}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      );
    }
  };
  const nameCol: ColDef<Row> = {
    headerName: resource === "leads" ? "Business Name" : cfg.name.replaceAll("_", " "),
    field: cfg.name,
    flex: 1.8,
    minWidth: 200,
    cellRenderer: (p: ICellRendererParams<Row>) => {
      const row = p.data;
      if (!row) return null;
      const primary = String(row[cfg.name] ?? "—");
      const sub =
        resource === "leads"
          ? [row.contact_name, row.suburb].filter(Boolean).join(" • ")
          : resource === "contacts"
            ? String(row.full_name ?? row.job_title ?? "")
            : resource === "templates"
              ? String(row.email_subject ?? "")
              : String(row.segment_description ?? row.campaign_objective ?? "");
      const initial = primary.slice(0, 1).toUpperCase() || "?";
      return (
        <div className="flex items-center gap-3 py-1 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brandSoft text-xs font-bold text-brandSoft-foreground">
            {initial}
          </span>
          <div className="flex flex-col justify-center min-w-0 flex-1">
            <span className="truncate text-[13px] font-semibold text-foreground">{primary}</span>
            {sub && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
          </div>
        </div>
      );
    }
  };

  const statusCol: ColDef<Row> = {
    headerName: "Status",
    field: cfg.status,
    width: 135,
    cellRenderer: (p: ICellRendererParams<Row>) => statusPill(p.value)
  };

  const updatedCol: ColDef<Row> = {
    headerName: "Updated",
    field: "updated_at",
    width: 118,
    cellClass: "tabular-nums text-xs text-muted-foreground",
    valueFormatter: (p) =>
      p.value ? new Date(String(p.value)).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "—"
  };

  const actionsCol: ColDef<Row> = {
    headerName: "Actions",
    width: 108,
    pinned: "right",
    sortable: false,
    filter: false,
    resizable: false,
    cellRenderer: (p: ICellRendererParams<Row>) => (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!p.data) return;
          const editable =
            canWrite &&
            resource !== "suppressions" &&
            (resource !== "campaigns" || p.data.email_campaign_status === "draft");
          if (editable) {
            openEditor(p.data);
          } else {
            setSelected(p.data);
            setDraft(null);
            setSegmentIds(null);
          }
        }}
        className="inline-flex items-center gap-1 rounded-xl border border-primary/40 bg-card px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
      >
        <span>{resource === "suppressions" ? "View" : "Edit"}</span>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    )
  };

  if (resource === "leads") {
    return [
      nameCol,
      { headerName: "Contact", field: "contact_name", flex: 1, minWidth: 140, valueGetter: (p) => p.data?.contact_name || "—" },
      { headerName: "Email", field: "email", flex: 1.4, minWidth: 185, valueGetter: (p) => p.data?.email || "—" },
      {
        headerName: "Business Type",
        field: "category",
        width: 140,
        cellRenderer: (p: ICellRendererParams<Row>) =>
          p.value ? (
            <span className="inline-flex items-center rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300">
              {String(p.value)}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )
      },
      { headerName: "Suburb", field: "suburb", width: 120, valueGetter: (p) => p.data?.suburb || "—" },
      { headerName: "Platform / Source", field: "source", width: 130, valueGetter: (p) => p.data?.source || "—" },
      statusCol,
      updatedCol,
      actionsCol
    ];
  }

  if (resource === "contacts") {
    return [
      nameCol,
      { headerName: "Email", field: "email", flex: 1.4, minWidth: 185 },
      { headerName: "Job Title", field: "job_title", flex: 1, minWidth: 130, valueGetter: (p) => p.data?.job_title || "—" },
      { headerName: "Phone", field: "phone", width: 130, cellClass: "tabular-nums text-xs", valueGetter: (p) => p.data?.phone || "—" },
      {
        headerName: "Newsletter",
        field: "newsletter_subscription_status",
        width: 125,
        cellRenderer: (p: ICellRendererParams<Row>) => statusPill(p.value ?? "unknown")
      },
      statusCol,
      updatedCol,
      actionsCol
    ];
  }

  if (resource === "campaigns") {
    return [
      expandCol,
      nameCol,
      {
        headerName: "Type",
        field: "campaign_type",
        width: 145,
        cellRenderer: (p: ICellRendererParams<Row>) => (
          <span className="inline-flex items-center rounded-full border border-violet-200/80 bg-violet-50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/60 dark:text-violet-300">
            {String(p.value ?? "general").replaceAll("_", " ")}
          </span>
        )
      },
      { headerName: "Start Date", field: "start_date", width: 118, cellClass: "tabular-nums text-xs text-muted-foreground", valueGetter: (p) => p.data?.start_date || "—" },
      statusCol,
      updatedCol,
      actionsCol
    ];
  }

  if (resource === "templates") {
    return [
      nameCol,
      { headerName: "Subject", field: "email_subject", flex: 1.5, minWidth: 200, valueGetter: (p) => p.data?.email_subject || "—" },
      { headerName: "Category", field: "template_category", width: 130, valueGetter: (p) => p.data?.template_category || "—" },
      statusCol,
      updatedCol,
      actionsCol
    ];
  }

  if (resource === "suppressions") {
    return [
      nameCol,
      {
        headerName: "Scope",
        field: "suppression_scope",
        width: 155,
        cellRenderer: (p: ICellRendererParams<Row>) => (
          <span className="inline-flex items-center rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300">
            {String(p.value ?? "").replaceAll("_", " ")}
          </span>
        )
      },
      { headerName: "Reason", field: "suppression_reason", width: 150, valueGetter: (p) => String(p.data?.suppression_reason ?? "—").replaceAll("_", " ") },
      { headerName: "Source", field: "suppression_source", width: 130, valueGetter: (p) => p.data?.suppression_source || "—" },
      updatedCol,
      actionsCol
    ];
  }

  return [
    nameCol,
    { headerName: "Description", field: "segment_description", flex: 1.5, minWidth: 200, valueGetter: (p) => p.data?.segment_description || "—" },
    statusCol,
    updatedCol,
    actionsCol
  ];
}, [cfg, resource, canWrite, expandedIds]);

  function openEditor(row?: Row) {
    setSelected(row ?? null); setFailure(""); setMessage("");
    setDraft(row ? Object.fromEntries(fields[resource].map(f => [f.key, String(row[f.key] ?? "")])) : Object.fromEntries(fields[resource].map(f => [f.key, ""])));
    setSegmentIds(null);
  }
  async function save() {
    if (!draft) return;
    setBusy(true); setFailure(""); setMessage("");
    try {
      const payload: Record<string,unknown> = {};
      for (const field of fields[resource]) {
        const value = draft[field.key];
        if (value !== "") payload[field.key] = value;
        else if (selected && field.type !== "select") payload[field.key] = null;
      }
      if (resource === "leads" && !payload.email) payload.email = null;
      if (resource === "campaigns" && !selected) payload.campaign_timezone = "Australia/Sydney";
      const saved = selected
        ? await api<Row>(base, { method: "PATCH", body: JSON.stringify({ id: selected.id, patch: payload }) })
        : await api<Row>(base, { method: "POST", body: JSON.stringify(payload) });
      setSelected(saved); setDraft(null); setMessage(`${names[resource]} record saved.`);
      await client.invalidateQueries({ queryKey: ["outreach"] });
    } catch (error) { setFailure(error instanceof Error ? error.message : "Save failed."); }
    finally { setBusy(false); }
  }
  async function archive() {
    if (!selected || !window.confirm(`Archive this ${resource.slice(0,-1)}?`)) return;
    setBusy(true); setFailure("");
    try { await api(base, { method: "DELETE", body: JSON.stringify({ id: selected.id }) }); setSelected(null); setDraft(null); setMessage("Record archived."); await client.invalidateQueries({ queryKey: ["outreach"] }); }
    catch (error) { setFailure(error instanceof Error ? error.message : "Archive failed."); }
    finally { setBusy(false); }
  }
  async function revokeSuppression() {
    if (!selected || !window.confirm("Revoke this suppression? This may allow the address into a future audience.")) return;
    setBusy(true); setFailure("");
    try {
      await api("/api/ops/outreach/suppression-revoke", { method: "POST", body: JSON.stringify({ id: selected.id }) });
      setSelected(null); setMessage("Suppression revoked.");
      await client.invalidateQueries({ queryKey: ["outreach"] });
    } catch (error) { setFailure(error instanceof Error ? error.message : "Revoke failed."); }
    finally { setBusy(false); }
  }
  async function saveSegments() {
    if (!selected) return;
    setBusy(true); setFailure("");
    try {
      await api("/api/ops/outreach/memberships", { method: "PUT", body: JSON.stringify({ kind: resource === "leads" ? "lead" : resource === "contacts" ? "contact" : "campaign", owner_id: selected.id, segment_ids: segmentIds ?? memberships.data ?? [] }) });
      setMessage("Segment memberships saved."); await client.invalidateQueries({ queryKey: ["outreach"] });
    } catch (error) { setFailure(error instanceof Error ? error.message : "Membership update failed."); }
    finally { setBusy(false); }
  }
  async function markReady() {
    if (!selected) return;
    setBusy(true); setFailure("");
    try {
      const row = await api<Row>("/api/ops/outreach/campaign-ready", { method: "POST", body: JSON.stringify({ id: selected.id }) });
      setSelected(row); setMessage("Campaign is ready for Muse. No email was sent."); await client.invalidateQueries({ queryKey: ["outreach"] });
    } catch (error) { setFailure(error instanceof Error ? error.message : "Readiness check failed."); }
    finally { setBusy(false); }
  }
  async function changeCampaignStatus(next: string) {
    if (!selected) return;
    setBusy(true); setFailure("");
    try {
      const row = await api<Row>("/api/ops/outreach/campaign-status", { method: "POST", body: JSON.stringify({ id: selected.id, status: next }) });
      setSelected(row); setMessage(`Campaign status is ${next.replaceAll("_", " ")}.`);
      await client.invalidateQueries({ queryKey: ["outreach"] });
    } catch (error) { setFailure(error instanceof Error ? error.message : "Status change failed."); }
    finally { setBusy(false); }
  }
  const nextCampaignStatuses: Record<string,string[]> = { ready: ["draft","in_progress","cancelled"], in_progress: ["paused","completed","cancelled"], paused: ["in_progress","completed","cancelled"], completed: ["archived"], cancelled: ["archived"] };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Outreach repository</p><h1 className="mt-1 text-2xl font-semibold">{names[resource]}</h1><p className="mt-1 text-sm text-muted-foreground">Organize records and campaign information for human operators and Muse.</p></div>{canWrite && <button onClick={() => openEditor()} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> New {resource === "templates" ? "template" : resource === "suppressions" ? "suppression" : resource.slice(0,-1)}</button>}</header>
    {message && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{message}</p>}{failure && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{failure}</p>}
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
        <label className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
          <input aria-label={`Search ${names[resource]}`} placeholder={`Search ${names[resource].toLowerCase()}...`} className="h-9 w-full rounded-xl border bg-background/60 pl-9 pr-3 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {resource !== "suppressions" && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border bg-background/60 px-2.5 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <select aria-label="Filter status" className="h-8 bg-transparent pr-1 text-xs font-medium text-foreground focus:outline-none" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
                <option value="">All statuses</option>
                {commonStatus[resource].map(s => <option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}
              </select>
            </div>
          )}
          <button className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-background/60 px-3 text-xs font-medium text-foreground hover:bg-muted" title="Refresh" aria-label="Refresh" onClick={() => list.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {list.isLoading ? (
        <p className="p-8 text-center text-sm text-muted-foreground">Loading {names[resource].toLowerCase()}…</p>
      ) : list.error ? (
        <p role="alert" className="p-8 text-center text-sm text-destructive">{list.error.message}</p>
      ) : (
        <>
          <div className={`nv-data-grid ag-theme-quartz${dark ? "-dark" : ""} w-full overflow-hidden`} style={{ height: "calc(100dvh - 340px)", minHeight: 420 }}>
            <AgGridReact<Row>
              theme="legacy"
              rowData={gridRows}
              columnDefs={columns}
              getRowHeight={p => (p.data?.__isDetail ? 360 : 68)}
              isFullWidthRow={p => Boolean(p.rowNode.data?.__isDetail)}
              fullWidthCellRenderer={(p: ICellRendererParams<Row>) =>
                p.data?.__campaignId ? <CampaignAudienceDetailPanel campaignId={String(p.data.__campaignId)} /> : null
              }
              headerHeight={46}
              rowSelection={{
                mode: "multiRow",
                checkboxes: (p) => !p.data?.__isDetail,
                headerCheckbox: true,
                selectAll: "currentPage"
              }}
              defaultColDef={{ sortable: true, filter: true, resizable: true }}
              overlayNoRowsTemplate={`<span class="nv-empty-grid">No ${names[resource].toLowerCase()} to show</span>`}
              getRowId={p => p.data.id}
              onRowClicked={event => {
                if (event.data?.__isDetail) return;
                const t = event.event?.target;
                if (t instanceof Element && t.closest("button, a, input, .ag-selection-checkbox")) return;
                setSelected(event.data ?? null);
                setDraft(null);
                setSegmentIds(null);
              }}
            />
          </div>
          <GridPagination
            page={page}
            pageSize={pageSize}
            total={list.data?.total ?? 0}
            onPageChange={setPage}
            onPageSizeChange={nextSize => { setPageSize(nextSize); setPage(1); }}
          />
        </>
      )}
    </div>
    {(selected || draft) && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
        onMouseDown={e => {
          if (e.target === e.currentTarget) {
            setSelected(null);
            setDraft(null);
          }
        }}
      >
        <aside
          className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl ${!draft && resource === "campaigns" ? "max-w-5xl" : "max-w-3xl"}`}
          role="dialog"
          aria-modal="true"
          aria-label={`${names[resource]} detail`}
        >
          <div className="relative flex shrink-0 flex-col items-center border-b px-14 py-5 text-center sm:py-6">
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {draft ? (selected ? "Edit record" : `New ${resource.slice(0, -1)}`) : String(selected?.[cfg.name] ?? names[resource])}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {draft ? `Complete the ${names[resource].toLowerCase()} details below` : `${names[resource]} record details`}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setDraft(null);
              }}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:right-5 sm:top-5"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-6 sm:p-8">
            {draft ? (
              <form id="outreach-record-form" onSubmit={e => { e.preventDefault(); save(); }} className="space-y-6">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {fields[resource].map(f => (
                    <label key={f.key} className={`block space-y-2 ${f.type === "textarea" ? "sm:col-span-2" : ""}`}>
                      <span className="text-sm font-semibold text-foreground">
                        {f.label}{f.required && " *"}
                      </span>
                      {f.type === "textarea" ? (
                        <textarea
                          rows={f.key === "html_content" ? 10 : 3}
                          value={draft[f.key] ?? ""}
                          onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}
                          className="w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed transition-colors focus:border-primary focus:outline-none"
                        />
                      ) : f.type === "relation" ? (
                        <select
                          value={draft[f.key] ?? ""}
                          onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-sm transition-colors focus:border-primary focus:outline-none"
                        >
                          <option value="">None</option>
                          {(f.key === "business_id"
                            ? (businesses.data ?? []).map(b => ({ id: b.id, name: b.business_name }))
                            : (templates.data?.items ?? []).map(t => ({ id: t.id, name: String(t.template_name) }))
                          ).map(option => (
                            <option key={option.id} value={option.id}>{option.name}</option>
                          ))}
                        </select>
                      ) : f.type === "select" ? (
                        <select
                          value={draft[f.key] ?? ""}
                          onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-sm transition-colors focus:border-primary focus:outline-none"
                        >
                          <option value="">Default</option>
                          {f.options?.map(o => <option key={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input
                          required={f.required}
                          type={f.type ?? "text"}
                          value={draft[f.key] ?? ""}
                          onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-sm transition-colors focus:border-primary focus:outline-none"
                        />
                      )}
                    </label>
                  ))}
                </div>
                {resource === "templates" && (
                  <EmailLivePreview
                    subject={draft.email_subject ?? ""}
                    previewText={draft.preview_text ?? ""}
                    htmlContent={draft.html_content ?? ""}
                    plainTextContent={draft.plain_text_content ?? ""}
                  />
                )}
              </form>
            ) : selected && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {fields[resource]
                    .filter(f => f.key !== "html_content" && f.key !== "plain_text_content")
                    .map(f => (
                      <div key={f.key} className="min-w-0 rounded-2xl border bg-muted/20 p-4">
                        <p className="text-xs font-medium text-muted-foreground">{f.label}</p>
                        <p className="mt-1.5 break-words text-sm font-medium text-foreground">{String(selected[f.key] ?? "—")}</p>
                      </div>
                    ))}
                </div>
                {resource === "segments" && (
                  <p className="text-sm font-medium">
                    {String(summary.data?.items.find(s => s.id === selected.id)?.lead_count ?? 0)} leads · {String(summary.data?.items.find(s => s.id === selected.id)?.contact_count ?? 0)} contacts
                  </p>
                )}
                {(resource === "leads" || resource === "contacts" || resource === "campaigns") && (
                  <section className="rounded-2xl border bg-muted/20 p-5">
                    <h3 className="text-sm font-semibold">Segments</h3>
                    <p className="mb-3 text-xs text-muted-foreground">One record can belong to multiple audience groups.</p>
                    <div className="space-y-1.5">
                      {segments.data?.items.map(s => {
                        const id = s.id;
                        const checked = (segmentIds ?? memberships.data ?? []).includes(id);
                        return (
                          <label key={id} className="flex items-center gap-2.5 py-1 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canEditSegments}
                              onChange={() =>
                                setSegmentIds(current => {
                                  const source = current ?? memberships.data ?? [];
                                  return source.includes(id) ? source.filter(x => x !== id) : [...source, id];
                                })
                              }
                            />
                            <span>{String(s.segment_name)}</span>
                          </label>
                        );
                      })}
                    </div>
                    {canEditSegments && (
                      <button
                        onClick={saveSegments}
                        disabled={busy || memberships.isLoading}
                        className="mt-4 h-10 rounded-xl border bg-card px-4 text-sm font-medium hover:bg-muted disabled:opacity-50"
                      >
                        Save segments
                      </button>
                    )}
                  </section>
                )}
                {resource === "templates" && (
                  <EmailLivePreview
                    subject={String(selected.email_subject ?? "")}
                    previewText={String(selected.preview_text ?? "")}
                    htmlContent={String(selected.html_content ?? "")}
                    plainTextContent={String(selected.plain_text_content ?? "")}
                  />
                )}
                {resource === "campaigns" && (() => {
                  const linkedTemplate = (templates.data?.items ?? []).find(t => t.id === selected.email_template_id);
                  return (
                    <section className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold">Campaign Audience</h3>
                          <p className="text-xs text-muted-foreground">
                            {audience.isLoading
                              ? "Resolving audience…"
                              : audience.error
                                ? audience.error.message
                                : `${audience.data?.counts?.eligible ?? 0} eligible to send · ${audience.data?.total ?? 0} total matched`}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {selected.email_campaign_status === "draft" && (
                            <button onClick={markReady} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground">
                              <Check className="h-4 w-4" /> Mark ready
                            </button>
                          )}
                          {(nextCampaignStatuses[String(selected.email_campaign_status)] ?? []).map(next => (
                            <button key={next} onClick={() => changeCampaignStatus(next)} disabled={busy} className="h-10 rounded-xl border bg-card px-4 text-xs font-medium capitalize hover:bg-muted">
                              {next.replaceAll("_", " ")}
                            </button>
                          ))}
                        </div>
                      </div>

                      {selected.email_campaign_status === "draft" && (
                        <p className="text-xs text-muted-foreground">Marking ready makes the content and audience available to Muse. This application sends no email.</p>
                      )}

                      {audience.data && (
                        <CampaignAudienceGrid
                          recipients={audience.data.recipients}
                          counts={audience.data.counts}
                          total={audience.data.total}
                        />
                      )}

                      {linkedTemplate && (
                        <EmailLivePreview
                          title={`Template Preview: ${String(linkedTemplate.template_name ?? "")}`}
                          subject={String(linkedTemplate.email_subject ?? "")}
                          previewText={String(linkedTemplate.preview_text ?? "")}
                          htmlContent={String(linkedTemplate.html_content ?? "")}
                          plainTextContent={String(linkedTemplate.plain_text_content ?? "")}
                          defaultOpen={false}
                        />
                      )}
                    </section>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t bg-card px-6 py-4 sm:px-8">
            {draft ? (
              <>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="h-11 rounded-xl border bg-card px-6 text-sm font-semibold transition-colors hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  disabled={busy}
                  type="submit"
                  form="outreach-record-form"
                  className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? "Saving…" : "Save"}
                </button>
              </>
            ) : selected && (
              <>
                {canWrite && (resource !== "campaigns" || selected.email_campaign_status === "draft") && resource !== "suppressions" && (
                  <button onClick={() => openEditor(selected)} className="h-11 rounded-xl border bg-card px-6 text-sm font-semibold hover:bg-muted">
                    Edit
                  </button>
                )}
                {canWrite && resource === "suppressions" && !selected.revoked_at && (
                  <button onClick={revokeSuppression} disabled={busy} className="h-11 rounded-xl border px-6 text-sm font-semibold text-destructive hover:bg-destructive/10">
                    Revoke suppression
                  </button>
                )}
                {canWrite && resource !== "suppressions" && (resource !== "campaigns" || selected.email_campaign_status === "draft") && (
                  <button onClick={archive} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-xl border px-6 text-sm font-semibold text-destructive hover:bg-destructive/10">
                    <Archive className="h-4 w-4" /> Archive
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    )}
  </div>;
}
