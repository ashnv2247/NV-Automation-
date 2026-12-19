"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ICellRendererParams, ModuleRegistry } from "ag-grid-community";
import { AlertTriangle, CheckCircle2, ChevronRight, Filter, FolderArchive, RefreshCw, Search, Trash2, X } from "lucide-react";
import { GridPagination } from "@/components/shared/grid-pagination";
import { useThemeStore } from "@/components/providers/app-providers";
import {
  CHANNEL_STATUS_LABELS,
  ChannelStatus,
  PREPARATION_STATUS_LABELS,
  PreparationStatus,
  PublishingChannel
} from "@/modules/canonical/workflow";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";
import { ImageUploader } from "./image-uploader";

ModuleRegistry.registerModules([AllCommunityModule]);

interface Stage2Row {
  id: string;
  content_type: Stage2ContentType;
  title?: string;
  business_name?: string;
  short_description: string | null;
  description: string | null;
  category?: string | null;
  event_type?: string | null;
  business_category?: string | null;
  subcategory?: string | null;
  suburb: string | null;
  address?: string | null;
  venue?: string | null;
  event_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  expires_at?: string | null;
  timezone?: string | null;
  organizer?: string | null;
  contact_information?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  website_url?: string | null;
  ticket_url?: string | null;
  is_free?: boolean | null;
  ticket_price?: number | null;
  booking_info?: string | null;
  operating_hours?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  linkedin_url?: string | null;
  discount_info?: string | null;
  offer_terms?: string | null;
  redemption_instructions?: string | null;
  tags?: string[] | null;
  source_url?: string | null;
  batch_id: string | null;
  batch_name: string | null;
  status: string;
  preparation_status: PreparationStatus;
  preparation_version: number;
  preparation_draft: Record<string, unknown> | null;
  original_snapshot: Record<string, unknown> | null;
  preparation_notes: string | null;
  image_url: string | null;
  image_path: string | null;
  permanent_image_url: string | null;
  image_storage_provider: string | null;
  website_status: ChannelStatus;
  facebook_status: ChannelStatus;
  instagram_status: ChannelStatus;
  email_status: ChannelStatus;
  committed_at: string | null;
  committed_by: string | null;
  readiness: {
    completeness: "complete" | "incomplete";
    text_status: string;
    image_status: string;
    has_permanent_image: boolean;
    issues: string[];
    warnings?: string[];
    commit_eligible: boolean;
  };
}

interface DraftFormState {
  title: string;
  short_description: string;
  description: string;
  category: string;
  event_type: string;
  subcategory: string;
  suburb: string;
  address: string;
  venue: string;
  event_date: string;
  start_time: string;
  end_time: string;
  starts_at: string;
  ends_at: string;
  expires_at: string;
  timezone: string;
  organizer: string;
  contact_information: string;
  contact_name: string;
  phone: string;
  email: string;
  website_url: string;
  ticket_url: string;
  is_free: boolean;
  ticket_price: string;
  booking_info: string;
  operating_hours: string;
  facebook_url: string;
  instagram_url: string;
  linkedin_url: string;
  business_name: string;
  discount_info: string;
  offer_terms: string;
  redemption_instructions: string;
  tags: string;
  source_url: string;
  image_alt_text: string;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
}

const INPUT_CLASS =
  "h-11 w-full rounded-xl border bg-background px-4 text-sm transition-colors focus:border-primary focus:outline-none";
const TEXTAREA_CLASS =
  "w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed transition-colors focus:border-primary focus:outline-none";

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function strField(draft: Record<string, unknown> | null, key: string, fallback: unknown): string {
  const val = draft && key in draft ? draft[key] : fallback;
  return typeof val === "string" ? val : val == null ? "" : String(val);
}

function buildDraftFormState(row: Stage2Row, type: Stage2ContentType): DraftFormState {
  const d = row.preparation_draft;
  const rawTags = d && Array.isArray(d.tags) ? d.tags : row.tags ?? [];
  const rawIsFree = d && typeof d.is_free === "boolean" ? d.is_free : row.is_free ?? true;
  const rawPrice = d && "ticket_price" in d ? d.ticket_price : row.ticket_price;

  return {
    title: type === "business" ? strField(d, "business_name", row.business_name) : strField(d, "title", row.title),
    short_description: strField(d, "short_description", row.short_description),
    description: strField(d, "description", row.description),
    category:
      type === "business"
        ? strField(d, "business_category", row.business_category)
        : strField(d, "category", row.category),
    event_type: strField(d, "event_type", row.event_type),
    subcategory: strField(d, "subcategory", row.subcategory),
    suburb: strField(d, "suburb", row.suburb),
    address: strField(d, "address", row.address),
    venue: strField(d, "venue", row.venue),
    event_date: strField(d, "event_date", row.event_date),
    start_time: strField(d, "start_time", row.start_time),
    end_time: strField(d, "end_time", row.end_time),
    starts_at: toDatetimeLocalValue(strField(d, "starts_at", row.starts_at) || null),
    ends_at: toDatetimeLocalValue(strField(d, "ends_at", row.ends_at) || null),
    expires_at: toDatetimeLocalValue(strField(d, "expires_at", row.expires_at) || null),
    timezone: strField(d, "timezone", row.timezone || "Australia/Sydney"),
    organizer: strField(d, "organizer", row.organizer),
    contact_information: strField(d, "contact_information", row.contact_information),
    contact_name: strField(d, "contact_name", row.contact_name),
    phone: strField(d, "phone", row.phone),
    email: strField(d, "email", row.email),
    website_url: strField(d, "website_url", row.website_url),
    ticket_url: strField(d, "ticket_url", row.ticket_url),
    is_free: Boolean(rawIsFree),
    ticket_price: rawPrice != null && rawPrice !== "" ? String(rawPrice) : "",
    booking_info: strField(d, "booking_info", row.booking_info),
    operating_hours: strField(d, "operating_hours", row.operating_hours),
    facebook_url: strField(d, "facebook_url", row.facebook_url),
    instagram_url: strField(d, "instagram_url", row.instagram_url),
    linkedin_url: strField(d, "linkedin_url", row.linkedin_url),
    business_name: strField(d, "business_name", row.business_name),
    discount_info: strField(d, "discount_info", row.discount_info),
    offer_terms: strField(d, "offer_terms", row.offer_terms),
    redemption_instructions: strField(d, "redemption_instructions", row.redemption_instructions),
    tags: rawTags.map((t) => String(t)).join(", "),
    source_url: strField(d, "source_url", row.source_url),
    image_alt_text: strField(d, "image_alt_text", null),
    seo_title: strField(d, "seo_title", null),
    seo_description: strField(d, "seo_description", null),
    seo_keywords: strField(d, "seo_keywords", null)
  };
}

function nullable(val: string): string | null {
  const t = val.trim();
  return t ? t : null;
}

function buildDraftPayload(form: DraftFormState, type: Stage2ContentType): Record<string, unknown> {
  const tags = form.tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const common: Record<string, unknown> = {
    short_description: nullable(form.short_description),
    description: form.description,
    suburb: nullable(form.suburb),
    source_url: nullable(form.source_url),
    tags,
    image_alt_text: nullable(form.image_alt_text),
    seo_title: nullable(form.seo_title),
    seo_description: nullable(form.seo_description),
    seo_keywords: nullable(form.seo_keywords)
  };

  if (type === "event") {
    const parsedPrice = form.ticket_price.trim() ? Number(form.ticket_price) : null;
    return {
      ...common,
      title: form.title,
      category: form.category.trim() || "community",
      event_type: form.event_type.trim() || "community-event",
      venue: nullable(form.venue),
      address: nullable(form.address),
      event_date: nullable(form.event_date),
      start_time: nullable(form.start_time),
      end_time: nullable(form.end_time),
      starts_at: fromDatetimeLocalValue(form.starts_at),
      ends_at: fromDatetimeLocalValue(form.ends_at),
      timezone: form.timezone.trim() || "Australia/Sydney",
      organizer: nullable(form.organizer),
      contact_information: nullable(form.contact_information),
      is_free: form.is_free,
      ticket_price: form.is_free ? null : Number.isFinite(parsedPrice) ? parsedPrice : null,
      ticket_url: nullable(form.ticket_url),
      booking_info: nullable(form.booking_info)
    };
  }

  if (type === "business") {
    return {
      ...common,
      business_name: form.title,
      business_category: form.category.trim() || "eats",
      subcategory: nullable(form.subcategory),
      address: nullable(form.address),
      contact_name: nullable(form.contact_name),
      phone: nullable(form.phone),
      email: nullable(form.email),
      website_url: nullable(form.website_url),
      operating_hours: nullable(form.operating_hours),
      facebook_url: nullable(form.facebook_url),
      instagram_url: nullable(form.instagram_url),
      linkedin_url: nullable(form.linkedin_url)
    };
  }

  return {
    ...common,
    title: form.title,
    category: form.category.trim() || "general",
    business_name: nullable(form.business_name),
    discount_info: nullable(form.discount_info),
    offer_terms: nullable(form.offer_terms),
    redemption_instructions: nullable(form.redemption_instructions),
    starts_at: fromDatetimeLocalValue(form.starts_at),
    expires_at: fromDatetimeLocalValue(form.expires_at)
  };
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {children}
    </label>
  );
}

const PREP_BADGE: Record<PreparationStatus, string> = {
  pending: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700",
  in_progress: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  needs_revision: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  ready: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60"
};

export function Stage2PreparationWorkspace() {
  const dark = useThemeStore((s) => s.dark);
  const queryClient = useQueryClient();
  const gridRef = useRef<AgGridReact<Stage2Row>>(null);

  const [type, setType] = useState<Stage2ContentType | "all">("all");
  const [prepFilter, setPrepFilter] = useState<string>("");
  const [batchFilter, setBatchFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [selectedRows, setSelectedRows] = useState<Stage2Row[]>([]);
  const [bulkWebsiteStatus, setBulkWebsiteStatus] = useState<ChannelStatus>("ready");
  const [activeRow, setActiveRow] = useState<Stage2Row | null>(null);
  const [draftForm, setDraftForm] = useState<DraftFormState | null>(null);
  const [draftNotes, setDraftNotes] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [channels, setChannels] = useState<Record<PublishingChannel, ChannelStatus>>({
    website: "pending",
    facebook: "not_selected",
    instagram: "not_selected",
    email: "not_selected"
  });
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);

  const { data, isLoading, error } = useQuery<{ items: Stage2Row[]; total: number }>({
    queryKey: ["stage2-list", type, prepFilter, batchFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams({ type, page_size: "100" });
      if (prepFilter) params.set("preparation_status", prepFilter);
      if (batchFilter) params.set("batch_id", batchFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/ops/stage2?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load Stage 2 records.");
      }
      return json.data ?? { items: [], total: 0 };
    }
  });

  const { data: batchData } = useQuery<{
    batches: Array<{
      batch_id: string;
      batch_name: string | null;
      content_type: string;
      total_approved: number;
      pending_preparation: number;
      in_progress: number;
      ready: number;
      needs_revision: number;
    }>;
  }>({
    queryKey: ["stage2-batches"],
    queryFn: async () => {
      const res = await fetch("/api/ops/stage2?mode=batches");
      const json = await res.json();
      return json.data ?? { batches: [] };
    }
  });

  const { data: cleanupData, refetch: refetchCleanup } = useQuery<{
    candidate_count: number;
    recoverable_bytes: number;
    protected_count: number;
    candidates: Array<{ id: string; pathname: string; permanent_url: string; file_size: number; lifecycle_status: string }>;
  }>({
    queryKey: ["stage2-cleanup"],
    enabled: cleanupOpen,
    queryFn: async () => {
      const res = await fetch("/api/ops/stage2/assets");
      const json = await res.json();
      return json.data ?? { candidate_count: 0, recoverable_bytes: 0, protected_count: 0, candidates: [] };
    }
  });

  const stats = useMemo(() => {
    const items = data?.items ?? [];
    return {
      total: items.length,
      pending: items.filter((i) => i.preparation_status === "pending").length,
      in_progress: items.filter((i) => i.preparation_status === "in_progress").length,
      needs_revision: items.filter((i) => i.preparation_status === "needs_revision").length,
      ready: items.filter((i) => i.preparation_status === "ready").length,
      missing_image: items.filter((i) => !i.readiness.has_permanent_image).length
    };
  }, [data]);

  function openInspector(row: Stage2Row) {
    setModalError(null);
    setActiveRow(row);
    setDraftForm(buildDraftFormState(row, row.content_type));
    setDraftNotes(row.preparation_notes ?? "");
    setChannels({
      website: row.website_status,
      facebook: row.facebook_status,
      instagram: row.instagram_status,
      email: row.email_status
    });
  }

  function updateField<K extends keyof DraftFormState>(key: K, value: DraftFormState[K]) {
    setDraftForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["stage2-list"] }),
      queryClient.invalidateQueries({ queryKey: ["stage2-batches"] }),
      queryClient.invalidateQueries({ queryKey: ["canonical"] }),
      queryClient.invalidateQueries({ queryKey: ["ops-review-queue"] }),
      queryClient.invalidateQueries({ queryKey: ["ops-dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["ops-audit"] })
    ]);
  }

  async function runStage2Action(payload: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setBanner(null);
    setModalError(null);
    try {
      const res = await fetch("/api/ops/stage2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = `Error: ${json.error?.message || "Operation failed."}`;
        setModalError(msg);
        setBanner(msg);
        return;
      }
      setBanner(successMsg);
      await refreshAll();
      if (activeRow) setActiveRow(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkCommit() {
    if (selectedRows.length === 0) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ops/stage2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "commit_selected",
          items: selectedRows.map((r) => ({ type: r.content_type, id: r.id })),
          channels: { website: bulkWebsiteStatus }
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner(`Error: ${json.error?.message || "Bulk commit failed."}`);
        return;
      }
      const r = json.data as {
        committed_count: number;
        failed_count: number;
        failed: Array<{ title: string; reasons: string[] }>;
      };
      const failMsg =
        r.failed_count > 0
          ? ` (${r.failed_count} failed: ${r.failed.map((f) => `${f.title}: ${f.reasons.join(", ")}`).join("; ")})`
          : "";
      if (r.committed_count === 0) {
        setBanner(`Error: No records were committed.${failMsg}`);
        return;
      }
      setBanner(`Committed ${r.committed_count} record(s) as Ready.${failMsg}`);
      setSelectedRows([]);
      gridRef.current?.api?.deselectAll();
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const colDefs = useMemo<ColDef<Stage2Row>[]>(() => {
    return [
      {
        headerName: type === "business" ? "Business" : "Record",
        minWidth: 250,
        flex: 1.8,
        valueGetter: (p) => (p.data?.content_type === "business" ? p.data?.business_name : p.data?.title),
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const r = p.data;
          if (!r) return null;
          const label = (r.content_type === "business" ? r.business_name : r.title) ?? "Untitled";
          const sub = [r.suburb, r.batch_name].filter(Boolean).join(" • ");
          const src = r.permanent_image_url || r.image_url || "";
          const initial = label.slice(0, 1).toUpperCase();
          return (
            <button type="button" onClick={() => openInspector(r)} className="group flex w-full items-center gap-3 py-1 text-left">
              {src ? (
                <img
                  src={src}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-full object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                  loading="lazy"
                />
              ) : (
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brandSoft text-xs font-bold text-brandSoft-foreground">
                  {initial}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-foreground transition-colors group-hover:text-primary">
                  {label}
                </div>
                {sub && <div className="truncate text-[11px] text-muted-foreground">{sub}</div>}
              </div>
            </button>
          );
        }
      },
      {
        headerName: "Readiness",
        width: 170,
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const r = p.data;
          if (!r) return null;
          const issues = r.readiness.issues.length;
          const pct = issues === 0 ? 100 : Math.max(20, 100 - issues * 20);
          const barColor = issues === 0 ? "bg-emerald-500" : issues <= 2 ? "bg-amber-500" : "bg-rose-600";
          return (
            <div className="w-full py-1">
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">{pct}%</span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {issues === 0 ? "Ready for commit" : `${issues} ${issues === 1 ? "issue" : "issues"} remaining`}
              </div>
            </div>
          );
        }
      },
      {
        headerName: "Prep Status",
        width: 145,
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const st = p.data?.preparation_status ?? "pending";
          return (
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${PREP_BADGE[st]}`}>
              {PREPARATION_STATUS_LABELS[st]}
            </span>
          );
        }
      },
      {
        headerName: "Image",
        width: 135,
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const r = p.data;
          if (!r) return null;
          if (r.readiness.has_permanent_image) {
            return (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{r.image_storage_provider === "cloudinary" ? "Cloudinary" : "Stored"}</span>
              </span>
            );
          }
          return (
            <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{r.readiness.image_status === "missing" ? "Missing" : "External URL"}</span>
            </span>
          );
        }
      },
      {
        headerName: "Website",
        width: 120,
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const st = p.data?.website_status ?? "pending";
          return (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${st === "ready" || st === "published"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                : st === "pending"
                  ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-muted text-muted-foreground border-transparent"
                }`}
            >
              {CHANNEL_STATUS_LABELS[st]}
            </span>
          );
        }
      },
      {
        headerName: "Issues",
        width: 105,
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const count = p.data?.readiness.issues.length ?? 0;
          return count === 0 ? (
            <span className="inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
              Healthy
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 tabular-nums dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300">
              {count} {count === 1 ? "issue" : "issues"}
            </span>
          );
        }
      },
      {
        headerName: "Action",
        width: 122,
        pinned: "right",
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => (
          <button
            type="button"
            onClick={() => p.data && openInspector(p.data)}
            className="inline-flex items-center gap-1 rounded-xl border border-primary/40 bg-card px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
          >
            <span>Prepare</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )
      }
    ];
  }, [type]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Stage 2: Content Preparation</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Review approved content, prepare drafts &amp; permanent Cloudinary images, commit final versions, and set website readiness.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCleanupOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium hover:bg-muted self-start sm:self-auto"
        >
          <FolderArchive className="h-3.5 w-3.5" />
          <span>Asset Cleanup Preview</span>
        </button>
      </div>

      {/* Content Type Switcher & Summary Counts */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-muted/70 p-1 border">
          {(
            [
              { key: "all", label: "All Approved" },
              { key: "event", label: "Events" },
              { key: "business", label: "Business Profiles" },
              { key: "offer", label: "Offers" }
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setType(t.key);
                setActiveRow(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${type === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
          <span>Approved: <strong className="text-foreground">{stats.total}</strong></span>
          <span>Pending: <strong className="text-foreground">{stats.pending}</strong></span>
          <span>In Progress: <strong className="text-amber-600">{stats.in_progress}</strong></span>
          <span>Needs Revision: <strong className="text-rose-600">{stats.needs_revision}</strong></span>
          <span>Ready: <strong className="text-emerald-600">{stats.ready}</strong></span>
          <span>Unstored Images: <strong className="text-amber-600">{stats.missing_image}</strong></span>
        </div>
      </div>

      {selectedRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs shadow-sm">
          <span className="font-semibold tabular-nums">{selectedRows.length} record(s) selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk website readiness"
              value={bulkWebsiteStatus}
              onChange={(e) => setBulkWebsiteStatus(e.target.value as ChannelStatus)}
              className="h-8 rounded-lg border bg-card px-2.5 text-xs font-medium"
            >
              <option value="ready">Website: Ready</option>
              <option value="pending">Website: Pending</option>
              <option value="not_selected">Website: Not Selected</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={handleBulkCommit}
              className="rounded-lg bg-primary px-3.5 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Committing..." : "Bulk Commit Ready"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedRows([]);
                gridRef.current?.api?.deselectAll();
              }}
              className="ml-1 text-muted-foreground underline hover:text-foreground"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {banner && (
        <div className="rounded-xl border bg-card px-4 py-2.5 text-xs flex items-center justify-between shadow-sm">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Unified Card: Toolbar + AG Grid + Numbered Pagination */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search approved ${type}s...`}
              className="h-9 w-full rounded-xl border bg-background/60 pl-9 pr-3 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border bg-background/60 px-2.5 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <select
                value={prepFilter}
                onChange={(e) => {
                  setPrepFilter(e.target.value);
                  setPage(1);
                }}
                className="h-8 bg-transparent pr-1 text-xs font-medium text-foreground focus:outline-none"
                aria-label="Filter by preparation status"
              >
                <option value="">All preparation statuses</option>
                {Object.entries(PREPARATION_STATUS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>
            <select
              value={batchFilter}
              onChange={(e) => {
                setBatchFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border bg-background/60 px-3 text-xs font-medium text-foreground focus:outline-none"
              aria-label="Filter by batch"
            >
              <option value="">All batches</option>
              {(batchData?.batches ?? []).map((b) => (
                <option key={`${b.batch_id}-${b.content_type}`} value={b.batch_id}>
                  {b.batch_name || b.batch_id.slice(0, 8)} ({b.ready}/{b.total_approved} ready)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className={`${dark ? "ag-theme-quartz-dark" : "ag-theme-quartz"} nv-data-grid w-full overflow-hidden`}
          style={{ height: "calc(100dvh - 380px)", minHeight: 400 }}
        >
          {isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading approved records...</div>
          ) : error ? (
            <div role="alert" className="p-8 text-center text-sm text-rose-600">
              {error instanceof Error ? error.message : "Failed to load approved records."}
            </div>
          ) : (
            <AgGridReact<Stage2Row>
              ref={gridRef}
              theme="legacy"
              rowData={(data?.items ?? []).slice((page - 1) * pageSize, page * pageSize)}
              columnDefs={colDefs}
              rowHeight={68}
              headerHeight={46}
              rowSelection={{ mode: "multiRow", checkboxes: true, headerCheckbox: true, selectAll: "currentPage" }}
              onSelectionChanged={(e) => setSelectedRows(e.api.getSelectedRows())}
              defaultColDef={{ sortable: true, resizable: true }}
              getRowId={(p) => `${p.data.content_type}:${p.data.id}`}
              overlayNoRowsTemplate="<span>No approved records awaiting preparation.</span>"
            />
          )}
        </div>

        <GridPagination
          page={page}
          pageSize={pageSize}
          total={(data?.items ?? []).length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </div>

      {/* Stage 2 Preparation Modal */}
      {activeRow && draftForm && (() => {
        const activeType = activeRow.content_type;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
            onClick={(e) => e.target === e.currentTarget && setActiveRow(null)}
          >
            <div className="relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl">
              <div className="relative flex shrink-0 flex-col items-center border-b px-14 py-5 text-center sm:py-6">
                <h2 className="break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {activeType === "business" ? activeRow.business_name : activeRow.title}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeType.toUpperCase()} • Version v{activeRow.preparation_version} • {PREPARATION_STATUS_LABELS[activeRow.preparation_status]}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveRow(null)}
                  aria-label="Close modal"
                  className="absolute right-4 top-4 rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:right-5 sm:top-5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-6 sm:p-8">
                {modalError && (
                  <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50/80 px-4 py-3 text-xs font-medium text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                    {modalError}
                  </div>
                )}
                {activeRow.readiness.issues.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/70 p-4 text-sm dark:bg-amber-950/30">
                    <p className="font-semibold text-amber-900 dark:text-amber-300">Readiness Checks</p>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-amber-800 dark:text-amber-200">
                      {activeRow.readiness.issues.map((iss) => (
                        <li key={iss}>{iss}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <section className="space-y-4">
                  {activeType !== "offer" && (
                    <ImageUploader
                      type={activeType}
                      recordId={activeRow.id}
                      imagePath={activeRow.image_path}
                      storedImageUrl={activeRow.permanent_image_url}
                      externalImageUrl={activeRow.image_url}
                      onUpdated={() => {
                        refreshAll();
                      }}
                    />
                  )}
                  <Field label="Image Alt Text">
                    <input
                      value={draftForm.image_alt_text}
                      onChange={(e) => updateField("image_alt_text", e.target.value)}
                      placeholder="Descriptive alt text for accessibility and SEO"
                      className={INPUT_CLASS}
                    />
                  </Field>
                </section>

                <section className="space-y-4 border-t border-border/60 pt-6">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Content Draft
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label={`Draft ${activeType === "business" ? "Business Name" : "Title"}`} className="sm:col-span-2">
                      <input
                        value={draftForm.title}
                        onChange={(e) => updateField("title", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>

                    <Field label={activeType === "business" ? "Business Category" : "Category"}>
                      <input
                        value={draftForm.category}
                        onChange={(e) => updateField("category", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>

                    {activeType === "event" && (
                      <Field label="Event Type">
                        <input
                          value={draftForm.event_type}
                          onChange={(e) => updateField("event_type", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                    )}

                    {activeType === "business" && (
                      <Field label="Subcategory">
                        <input
                          value={draftForm.subcategory}
                          onChange={(e) => updateField("subcategory", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                    )}

                    {activeType === "offer" && (
                      <Field label="Business Name">
                        <input
                          value={draftForm.business_name}
                          onChange={(e) => updateField("business_name", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                    )}

                    <Field label="Tags (comma-separated)" className="sm:col-span-2">
                      <input
                        value={draftForm.tags}
                        onChange={(e) => updateField("tags", e.target.value)}
                        placeholder="e.g. family-friendly, bondi, weekend"
                        className={INPUT_CLASS}
                      />
                    </Field>

                    <Field label="Short Description" className="sm:col-span-2">
                      <textarea
                        rows={2}
                        value={draftForm.short_description}
                        onChange={(e) => updateField("short_description", e.target.value)}
                        className={TEXTAREA_CLASS}
                      />
                    </Field>

                    <Field label="Draft Description" className="sm:col-span-2">
                      <textarea
                        rows={4}
                        value={draftForm.description}
                        onChange={(e) => updateField("description", e.target.value)}
                        className={TEXTAREA_CLASS}
                      />
                    </Field>
                  </div>

                  {activeRow.original_snapshot && (
                    <div className="space-y-1.5 rounded-xl border bg-background/70 p-4 text-xs">
                      <span className="font-semibold text-muted-foreground">Original Approved Description</span>
                      <p className="whitespace-pre-wrap leading-relaxed text-foreground/85">
                        {(activeRow.original_snapshot.description as string | undefined) || "—"}
                      </p>
                    </div>
                  )}
                </section>

                {activeType === "event" && (
                  <section className="space-y-4 border-t border-border/60 pt-6">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Dates, Times & Pricing
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Starts At">
                        <input
                          type="datetime-local"
                          value={draftForm.starts_at}
                          onChange={(e) => updateField("starts_at", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Ends At">
                        <input
                          type="datetime-local"
                          value={draftForm.ends_at}
                          onChange={(e) => updateField("ends_at", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Event Date">
                        <input
                          type="date"
                          value={draftForm.event_date}
                          onChange={(e) => updateField("event_date", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Timezone">
                        <input
                          value={draftForm.timezone}
                          onChange={(e) => updateField("timezone", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Start Time">
                        <input
                          value={draftForm.start_time}
                          onChange={(e) => updateField("start_time", e.target.value)}
                          placeholder="e.g. 10:00 AM"
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="End Time">
                        <input
                          value={draftForm.end_time}
                          onChange={(e) => updateField("end_time", e.target.value)}
                          placeholder="e.g. 4:00 PM"
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <div className="flex items-center gap-3 pt-2 sm:col-span-2">
                        <input
                          id="stage2-is-free"
                          type="checkbox"
                          checked={draftForm.is_free}
                          onChange={(e) => updateField("is_free", e.target.checked)}
                          className="h-4 w-4 rounded border"
                        />
                        <label htmlFor="stage2-is-free" className="text-sm font-semibold text-foreground">
                          Free Event
                        </label>
                      </div>
                      {!draftForm.is_free && (
                        <Field label="Ticket Price (AUD)">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draftForm.ticket_price}
                            onChange={(e) => updateField("ticket_price", e.target.value)}
                            placeholder="0.00"
                            className={INPUT_CLASS}
                          />
                        </Field>
                      )}
                      <Field label="Ticket URL">
                        <input
                          type="url"
                          value={draftForm.ticket_url}
                          onChange={(e) => updateField("ticket_url", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Booking Info" className="sm:col-span-2">
                        <input
                          value={draftForm.booking_info}
                          onChange={(e) => updateField("booking_info", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                    </div>
                  </section>
                )}

                {activeType === "offer" && (
                  <section className="space-y-4 border-t border-border/60 pt-6">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Offer Details & Validity
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Starts At">
                        <input
                          type="datetime-local"
                          value={draftForm.starts_at}
                          onChange={(e) => updateField("starts_at", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Expires At">
                        <input
                          type="datetime-local"
                          value={draftForm.expires_at}
                          onChange={(e) => updateField("expires_at", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Discount Info" className="sm:col-span-2">
                        <input
                          value={draftForm.discount_info}
                          onChange={(e) => updateField("discount_info", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Offer Terms" className="sm:col-span-2">
                        <textarea
                          rows={2}
                          value={draftForm.offer_terms}
                          onChange={(e) => updateField("offer_terms", e.target.value)}
                          className={TEXTAREA_CLASS}
                        />
                      </Field>
                      <Field label="Redemption Instructions" className="sm:col-span-2">
                        <textarea
                          rows={2}
                          value={draftForm.redemption_instructions}
                          onChange={(e) => updateField("redemption_instructions", e.target.value)}
                          className={TEXTAREA_CLASS}
                        />
                      </Field>
                    </div>
                  </section>
                )}

                <section className="space-y-4 border-t border-border/60 pt-6">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Location & Contact
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Suburb">
                      <input
                        value={draftForm.suburb}
                        onChange={(e) => updateField("suburb", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    {activeType !== "offer" && (
                      <Field label="Address">
                        <input
                          value={draftForm.address}
                          onChange={(e) => updateField("address", e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                    )}
                    {activeType === "event" && (
                      <>
                        <Field label="Venue">
                          <input
                            value={draftForm.venue}
                            onChange={(e) => updateField("venue", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Organizer">
                          <input
                            value={draftForm.organizer}
                            onChange={(e) => updateField("organizer", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Contact Information" className="sm:col-span-2">
                          <input
                            value={draftForm.contact_information}
                            onChange={(e) => updateField("contact_information", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                      </>
                    )}
                    {activeType === "business" && (
                      <>
                        <Field label="Contact Name">
                          <input
                            value={draftForm.contact_name}
                            onChange={(e) => updateField("contact_name", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Phone">
                          <input
                            value={draftForm.phone}
                            onChange={(e) => updateField("phone", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Email">
                          <input
                            type="email"
                            value={draftForm.email}
                            onChange={(e) => updateField("email", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Website URL">
                          <input
                            type="url"
                            value={draftForm.website_url}
                            onChange={(e) => updateField("website_url", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Operating Hours" className="sm:col-span-2">
                          <input
                            value={draftForm.operating_hours}
                            onChange={(e) => updateField("operating_hours", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Facebook URL">
                          <input
                            type="url"
                            value={draftForm.facebook_url}
                            onChange={(e) => updateField("facebook_url", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="Instagram URL">
                          <input
                            type="url"
                            value={draftForm.instagram_url}
                            onChange={(e) => updateField("instagram_url", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                        <Field label="LinkedIn URL" className="sm:col-span-2">
                          <input
                            type="url"
                            value={draftForm.linkedin_url}
                            onChange={(e) => updateField("linkedin_url", e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </Field>
                      </>
                    )}
                  </div>
                </section>

                <section className="space-y-4 border-t border-border/60 pt-6">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Source & SEO Metadata
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Source URL" className="sm:col-span-2">
                      <input
                        type="url"
                        value={draftForm.source_url}
                        onChange={(e) => updateField("source_url", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    <Field label="SEO Title">
                      <input
                        value={draftForm.seo_title}
                        onChange={(e) => updateField("seo_title", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    <Field label="SEO Keywords">
                      <input
                        value={draftForm.seo_keywords}
                        onChange={(e) => updateField("seo_keywords", e.target.value)}
                        placeholder="comma-separated keywords"
                        className={INPUT_CLASS}
                      />
                    </Field>
                    <Field label="SEO Description" className="sm:col-span-2">
                      <textarea
                        rows={2}
                        value={draftForm.seo_description}
                        onChange={(e) => updateField("seo_description", e.target.value)}
                        className={TEXTAREA_CLASS}
                      />
                    </Field>
                  </div>
                </section>

                <section className="space-y-4 border-t border-border/60 pt-6">
                  <Field label="Preparation Notes">
                    <textarea
                      rows={3}
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      className={TEXTAREA_CLASS}
                    />
                  </Field>
                </section>

                <section className="space-y-3 border-t border-border/60 pt-6">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Channel Readiness (Stage 2 Never Auto-Publishes)
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(["website", "facebook", "instagram", "email"] as const).map((ch) => (
                      <Field key={ch} label={ch.charAt(0).toUpperCase() + ch.slice(1)}>
                        <select
                          value={channels[ch]}
                          onChange={(e) => setChannels({ ...channels, [ch]: e.target.value as ChannelStatus })}
                          className={INPUT_CLASS}
                        >
                          <option value="not_selected">Not Selected</option>
                          <option value="pending">Pending</option>
                          <option value="ready">Ready</option>
                        </select>
                      </Field>
                    ))}
                  </div>
                </section>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-card px-6 py-4 sm:px-8">
                <span className="text-xs text-muted-foreground">
                  Save Draft keeps status In Progress (for QA review). Commit Ready marks Ready to Publish.
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runStage2Action(
                        {
                          action: "update_draft",
                          type: activeType,
                          id: activeRow.id,
                          expected_version: activeRow.preparation_version,
                          notes: draftNotes,
                          draft: buildDraftPayload(draftForm, activeType)
                        },
                        "Saved Stage 2 draft (In Progress)."
                      )
                    }
                    className="h-11 rounded-xl border bg-card px-6 text-sm font-semibold transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    Save Draft
                  </button>

                  {activeRow.preparation_status === "ready" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runStage2Action(
                          { action: "reopen", type: activeType, id: activeRow.id, reason: "Reopened for revision" },
                          "Reopened for revision."
                        )
                      }
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border px-5 text-sm font-semibold transition-colors hover:bg-muted disabled:opacity-50"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>Reopen</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runStage2Action(
                        {
                          action: "commit",
                          type: activeType,
                          id: activeRow.id,
                          expected_version: activeRow.preparation_version,
                          channels,
                          notes: draftNotes
                        },
                        "Committed final prepared content."
                      )
                    }
                    className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    Commit Ready
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Asset Cleanup Preview Modal */}
      {cleanupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => e.target === e.currentTarget && setCleanupOpen(false)}
        >
          <div className="w-full max-w-lg rounded-lg border bg-card p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-sm font-semibold">Asset Cleanup Preview</h2>
              <button type="button" onClick={() => setCleanupOpen(false)} aria-label="Close cleanup modal">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-muted-foreground">
              Safe candidates: <strong>{cleanupData?.candidate_count ?? 0}</strong> • Recoverable:{" "}
              <strong>{((cleanupData?.recoverable_bytes ?? 0) / 1024).toFixed(1)} KB</strong> • Protected (in use):{" "}
              <strong>{cleanupData?.protected_count ?? 0}</strong>
            </p>
            <div className="max-h-64 overflow-y-auto space-y-2">
              {(cleanupData?.candidates ?? []).length === 0 ? (
                <p className="text-muted-foreground py-4 text-center">No unused replaced or orphaned assets found.</p>
              ) : (
                cleanupData!.candidates.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 rounded border p-2">
                    <span className="truncate font-mono">{c.pathname}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/ops/stage2/assets", {
                          method: "DELETE",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ asset_id: c.id, confirm: true })
                        });
                        refetchCleanup();
                      }}
                      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
