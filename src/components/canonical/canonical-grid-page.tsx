"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ICellRendererParams, ModuleRegistry } from "ag-grid-community";
import { CheckCircle2, ExternalLink, Globe, Plus, Search, X, XCircle } from "lucide-react";
import { useThemeStore } from "@/components/providers/app-providers";
import {
  CanonicalContentType,
  isValidTransition,
  WORKFLOW_STATUS_LABELS,
  WorkflowStage,
  WorkflowStatus
} from "@/modules/canonical/workflow";
import { ImageUploader } from "./image-uploader";

ModuleRegistry.registerModules([AllCommunityModule]);

const NV_SUBURBS = [
  "Maroubra",
  "Malabar",
  "Little Bay",
  "Chifley",
  "Phillip Bay",
  "La Perouse",
  "Matraville",
  "Coogee",
  "Randwick",
  "Clovelly",
  "Kingsford",
  "Kensington"
];

const EVENT_CATEGORIES = [
  { slug: "family", label: "Family" },
  { slug: "food-and-drink", label: "Food & Drink" },
  { slug: "kids-and-family", label: "Kids & Family" },
  { slug: "market", label: "Market" },
  { slug: "music", label: "Music" },
  { slug: "trivia", label: "Trivia" },
  { slug: "arts-and-culture", label: "Arts & Culture" },
  { slug: "community", label: "Community" },
  { slug: "sports-fitness", label: "Sports & Fitness" },
  { slug: "workshops", label: "Workshops" }
];

const BIZ_CATEGORIES = [
  { slug: "eats", label: "Food & Hospitality" },
  { slug: "tradies", label: "Trades & Services" },
  { slug: "wellness", label: "Health & Wellness" },
  { slug: "classes", label: "Education & Kids" },
  { slug: "property", label: "Property & Real Estate" },
  { slug: "charities", label: "Community & Non-Profit" },
  { slug: "retail", label: "Local Retail" },
  { slug: "professional-services", label: "Professional Services" }
];

const CATEGORY_LABEL_MAP = Object.fromEntries(
  [...EVENT_CATEGORIES, ...BIZ_CATEGORIES].map((c) => [c.slug, c.label])
);

const STATUS_STYLES: Record<WorkflowStatus, { pill: string; dot: string }> = {
  pending_screening: {
    pill: "bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/60",
    dot: "bg-sky-500"
  },
  rejected: {
    pill: "bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500"
  },
  accepted: {
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60",
    dot: "bg-emerald-500"
  },
  preparing: {
    pill: "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60",
    dot: "bg-amber-500"
  },
  ready_to_publish: {
    pill: "bg-indigo-50 text-indigo-800 border-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/60",
    dot: "bg-indigo-500"
  }
};

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

interface GenericRecord {
  id: string;
  title?: string;
  business_name?: string;
  description?: string | null;
  category?: string;
  business_category?: string;
  event_type?: string;
  subcategory?: string | null;
  starts_at?: string;
  ends_at?: string | null;
  venue?: string | null;
  address?: string | null;
  suburb?: string | null;
  organizer?: string | null;
  phone?: string | null;
  email?: string | null;
  website_url?: string | null;
  ticket_url?: string | null;
  is_free?: boolean;
  ticket_price?: number | null;
  booking_info?: string | null;
  operating_hours?: string | null;
  contact_name?: string | null;
  source_url?: string | null;
  image_url?: string | null;
  image_path: string | null;
  stored_image_url?: string | null;
  status: WorkflowStatus;
  review_notes?: string | null;
  is_published: boolean;
  published_url: string | null;
  published_at: string | null;
  last_publish_error?: string | null;
  updated_at: string;
}

export function CanonicalGridPage({
  type,
  heading,
  subheading,
  fixedStage = "all",
  onTypeChange
}: {
  type: CanonicalContentType;
  heading: string;
  subheading: string;
  fixedStage?: WorkflowStage;
  onTypeChange?: (nextType: CanonicalContentType) => void;
}) {
  const gridRef = useRef<AgGridReact<GenericRecord>>(null);
  const queryClient = useQueryClient();
  const dark = useThemeStore((s) => s.dark);

  const stage = fixedStage;
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [publishedFilter, setPublishedFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<GenericRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [cTitle, setCTitle] = useState("");
  const [cCategory, setCCategory] = useState(type === "event" ? "community" : "eats");
  const [cSuburb, setCSuburb] = useState("Maroubra");
  const [cVenue, setCVenue] = useState("");
  const [cAddress, setCAddress] = useState("");
  const [cStartsAt, setCStartsAt] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cWebsite, setCWebsite] = useState("");
  const [cSourceUrl, setCSourceUrl] = useState("https://www.randwick.nsw.gov.au");
  const [cImageUrl, setCImageUrl] = useState("");
  const [cDescription, setCDescription] = useState("");
  const [cFile, setCFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const categories = type === "event" ? EVENT_CATEGORIES : BIZ_CATEGORIES;

  useEffect(() => {
    setStatusFilter("");
    setPublishedFilter("");
    setCategoryFilter("");
    setSearch("");
    setPage(1);
    setSelectedIds([]);
    setActiveRecord(null);
  }, [type]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCreateOpen(false);
        setActiveRecord(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const { data, isLoading, error } = useQuery<{ items: GenericRecord[]; total: number; page: number; pageSize: number }>({
    queryKey: ["canonical", type, stage, statusFilter, publishedFilter, categoryFilter, search, page],
    queryFn: async () => {
      const params = new URLSearchParams({ type, stage, page: String(page), page_size: "50" });
      if (statusFilter) params.set("status", statusFilter);
      if (publishedFilter) params.set("is_published", publishedFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/ops/canonical?${params.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to load records");
      return json.data;
    }
  });

  async function refreshGrid() {
    await queryClient.invalidateQueries({ queryKey: ["canonical", type] });
  }

  async function handleBulkAction(targetStatus: WorkflowStatus) {
    if (selectedIds.length === 0) return;
    const label = WORKFLOW_STATUS_LABELS[targetStatus];
    if (!window.confirm(`Move ${selectedIds.length} selected ${type}(s) to "${label}"?`)) return;

    setFeedbackBanner(null);
    const res = await fetch("/api/ops/canonical", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "bulk_transition",
        type,
        ids: selectedIds,
        target_status: targetStatus
      })
    });
    const json = await res.json();
    if (!json.success) {
      setFeedbackBanner(json.error?.message || "Bulk update failed.");
      return;
    }

    const r = json.data as {
      updated_count: number;
      skipped_count: number;
      skipped: Array<{ title: string; reason: string }>;
    };
    const skipMsg =
      r.skipped_count > 0
        ? ` (${r.skipped_count} skipped: ${r.skipped.map((s) => `${s.title}: ${s.reason}`).join("; ")})`
        : "";
    setFeedbackBanner(`Updated ${r.updated_count} record(s) to "${label}".${skipMsg}`);
    setSelectedIds([]);
    gridRef.current?.api?.deselectAll();
    await refreshGrid();
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedbackBanner(null);
    try {
      const payload =
        type === "event"
          ? {
              title: cTitle,
              category: cCategory,
              suburb: cSuburb,
              venue: cVenue || null,
              address: cAddress || null,
              starts_at: cStartsAt ? new Date(cStartsAt).toISOString() : new Date(Date.now() + 7 * 86_400_000).toISOString(),
              ticket_url: cWebsite || null,
              source_url: cSourceUrl || null,
              image_url: cImageUrl || null,
              description: cDescription || null
            }
          : {
              business_name: cTitle,
              business_category: cCategory,
              suburb: cSuburb,
              address: cAddress || null,
              phone: cPhone || null,
              website_url: cWebsite || null,
              source_url: cSourceUrl || null,
              image_url: cImageUrl || null,
              description: cDescription || null
            };

      const res = await fetch("/api/ops/canonical", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, data: payload })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(json.error?.message || "Failed to create record.");
        return;
      }

      const created = json.data as GenericRecord;
      if (cFile) {
        const fd = new FormData();
        fd.append("type", type);
        fd.append("id", created.id);
        fd.append("file", cFile);
        await fetch("/api/ops/canonical/upload", { method: "POST", body: fd });
      }

      setCreateOpen(false);
      setCTitle("");
      setCVenue("");
      setCAddress("");
      setCDescription("");
      setCImageUrl("");
      setCFile(null);
      setFeedbackBanner(`Created "${cTitle}" in Pending Screening.`);
      await refreshGrid();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDrawer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRecord) return;
    setSaving(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/canonical", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          type,
          id: activeRecord.id,
          patch: activeRecord
        })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(json.error?.message || "Save failed.");
        return;
      }
      setActiveRecord(json.data);
      setFeedbackBanner("Saved changes.");
      await refreshGrid();
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishToNV(recordId: string) {
    setFeedbackBanner(null);
    const res = await fetch("/api/ops/canonical", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "publish_nv", type, id: recordId })
    });
    const json = await res.json();
    if (!json.success) {
      setFeedbackBanner(`Publish failed: ${json.error?.message}`);
      await refreshGrid();
      return;
    }
    if (activeRecord?.id === recordId) setActiveRecord(json.data);
    setFeedbackBanner(`Published to Neighbourhood Voice: ${json.data.published_url}`);
    await refreshGrid();
  }

  const colDefs = useMemo<ColDef<GenericRecord>[]>(() => {
    const thumbCol: ColDef<GenericRecord> = {
      headerName: "",
      width: 54,
      sortable: false,
      filter: false,
      resizable: false,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const src = p.data?.stored_image_url || p.data?.image_url;
        return src ? (
          <img
            src={src}
            alt=""
            className="h-8 w-8 rounded-md object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
            loading="lazy"
          />
        ) : (
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-muted/60 text-[10px] text-muted-foreground">
            —
          </span>
        );
      }
    };

    const nameCol: ColDef<GenericRecord> = {
      headerName: type === "event" ? "Event Title" : "Business Name",
      field: type === "event" ? "title" : "business_name",
      minWidth: 200,
      flex: 2,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const label = type === "event" ? p.data?.title : p.data?.business_name;
        return (
          <button
            type="button"
            onClick={() => p.data && setActiveRecord(p.data)}
            className="text-left font-medium text-foreground hover:text-primary hover:underline truncate w-full py-1"
            title={label}
          >
            {label}
          </button>
        );
      }
    };

    const domainCol: ColDef<GenericRecord> =
      type === "event"
        ? {
            headerName: "Date",
            field: "starts_at",
            width: 112,
            cellClass: "tabular-nums text-muted-foreground text-xs",
            valueFormatter: (p) => formatShortDate(p.value)
          }
        : {
            headerName: "Phone",
            field: "phone",
            width: 128,
            cellClass: "tabular-nums text-muted-foreground text-xs",
            valueGetter: (p) => p.data?.phone || "—"
          };

    const locationCol: ColDef<GenericRecord> = {
      headerName: type === "event" ? "Venue / Suburb" : "Suburb / Address",
      minWidth: 145,
      flex: 1.2,
      cellClass: "text-xs text-muted-foreground",
      valueGetter: (p) => {
        if (!p.data) return "—";
        if (type === "event") return [p.data.venue, p.data.suburb].filter(Boolean).join(" • ") || "—";
        return [p.data.suburb, p.data.address].filter(Boolean).join(" • ") || "—";
      }
    };

    const categoryCol: ColDef<GenericRecord> = {
      headerName: "Category",
      field: type === "event" ? "category" : "business_category",
      width: 126,
      cellClass: "text-xs text-muted-foreground",
      valueFormatter: (p) => (p.value ? CATEGORY_LABEL_MAP[String(p.value)] ?? String(p.value) : "—")
    };

    const statusCol: ColDef<GenericRecord> = {
      headerName: "Status",
      field: "status",
      width: 150,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const s = p.data?.status;
        if (!s) return null;
        const st = STATUS_STYLES[s];
        return (
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${st.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${st.dot}`} aria-hidden="true" />
            <span>{WORKFLOW_STATUS_LABELS[s]}</span>
          </span>
        );
      }
    };

    const publishedCol: ColDef<GenericRecord> = {
      headerName: "Published",
      field: "is_published",
      width: 100,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        if (!p.data?.is_published) {
          return (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <XCircle className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              <span>No</span>
            </span>
          );
        }
        return (
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Yes</span>
            {p.data.published_url && (
              <a
                href={p.data.published_url}
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:opacity-80"
                title={p.data.published_url}
                aria-label="Open published URL"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        );
      }
    };

    const sourceCol: ColDef<GenericRecord> = {
      headerName: "Source",
      field: "source_url",
      width: 72,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) =>
        p.data?.source_url ? (
          <a href={p.data.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
            <span>Link</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )
    };

    const actionsCol: ColDef<GenericRecord> = {
      headerName: "Actions",
      width: 108,
      pinned: "right",
      sortable: false,
      filter: false,
      resizable: false,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const rec = p.data;
        if (!rec) return null;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveRecord(rec)}
              className="rounded-md border bg-card px-2.5 py-1 text-xs font-medium hover:bg-muted transition-colors"
            >
              Edit
            </button>
            {rec.status === "ready_to_publish" && !rec.is_published && (
              <button
                type="button"
                onClick={() => handlePublishToNV(rec.id)}
                className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
                title="Publish to Neighbourhood Voice"
              >
                <Globe className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      }
    };

    return [thumbCol, nameCol, domainCol, locationCol, categoryCol, statusCol, publishedCol, sourceCol, actionsCol];
  }, [type]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight leading-tight">{heading}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{subheading}</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New {type === "event" ? "Event" : "Business"}</span>
        </button>
      </div>

      {/* Optional Content Type Switcher (on Operations Stage screens) & Record Count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {onTypeChange ? (
          <div className="inline-flex rounded-lg bg-muted/70 p-1 border">
            {(
              [
                { key: "event", label: "Events" },
                { key: "business", label: "Business Profiles" }
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onTypeChange(opt.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  type === opt.key
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        <span className="text-xs text-muted-foreground tabular-nums">
          {data ? `${data.total} total records` : ""}
        </span>
      </div>

      {/* Unified Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={`Search ${heading.toLowerCase()}...`}
            className="h-9 w-full rounded-md border bg-card pl-8 pr-3 text-xs placeholder:text-muted-foreground"
          />
        </div>

        <select
          aria-label="Filter by workflow status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border bg-card px-3 text-xs"
        >
          <option value="">All statuses</option>
          {Object.entries(WORKFLOW_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>

        <select
          aria-label="Filter by published state"
          value={publishedFilter}
          onChange={(e) => {
            setPublishedFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border bg-card px-3 text-xs"
        >
          <option value="">Published: All</option>
          <option value="true">Published: Yes</option>
          <option value="false">Published: No</option>
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border bg-card px-3 text-xs"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>{c.label}</option>
          ))}
        </select>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (() => {
        const selectedRows = (data?.items ?? []).filter((r) => selectedIds.includes(r.id));
        const canMoveTo = (target: WorkflowStatus) =>
          selectedRows.some((r) => isValidTransition(r.status, target));
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs shadow-sm">
            <span className="font-semibold tabular-nums">{selectedIds.length} records selected</span>
            <div className="flex flex-wrap items-center gap-2">
              {canMoveTo("accepted") && (
                <button type="button" onClick={() => handleBulkAction("accepted")} className="rounded-md bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700 transition-colors">
                  Approve (Accept)
                </button>
              )}
              {canMoveTo("rejected") && (
                <button type="button" onClick={() => handleBulkAction("rejected")} className="rounded-md bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-700 transition-colors">
                  Reject
                </button>
              )}
              {canMoveTo("preparing") && (
                <button type="button" onClick={() => handleBulkAction("preparing")} className="rounded-md border bg-card px-3 py-1.5 font-medium hover:bg-muted transition-colors">
                  Move to Preparing
                </button>
              )}
              {canMoveTo("ready_to_publish") && (
                <button type="button" onClick={() => handleBulkAction("ready_to_publish")} className="rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700 transition-colors">
                  Mark Ready to Publish
                </button>
              )}
              {canMoveTo("pending_screening") && (
                <button type="button" onClick={() => handleBulkAction("pending_screening")} className="rounded-md border bg-card px-3 py-1.5 font-medium hover:bg-muted transition-colors">
                  Reconsider
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  gridRef.current?.api?.deselectAll();
                }}
                className="text-muted-foreground hover:text-foreground underline ml-1"
              >
                Clear Selection
              </button>
            </div>
          </div>
        );
      })()}

      {feedbackBanner && (
        <div className="rounded-lg border bg-card px-4 py-2.5 text-xs flex items-center justify-between shadow-sm">
          <span>{feedbackBanner}</span>
          <button type="button" onClick={() => setFeedbackBanner(null)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* AG Grid Table */}
      <div
        className={`${dark ? "ag-theme-quartz-dark" : "ag-theme-quartz"} w-full rounded-lg border shadow-sm overflow-hidden`}
        style={{ height: "calc(100vh - 300px)", minHeight: 460 }}
      >
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading {heading.toLowerCase()}...</div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-600">Failed to load records.</div>
        ) : (
          <AgGridReact<GenericRecord>
            ref={gridRef}
            theme="legacy"
            rowData={data?.items ?? []}
            columnDefs={colDefs}
            rowHeight={48}
            headerHeight={42}
            rowSelection={{ mode: "multiRow", checkboxes: true, headerCheckbox: true, selectAll: "currentPage" }}
            onSelectionChanged={(e) => {
              const rows = e.api.getSelectedRows();
              setSelectedIds(rows.map((r) => r.id));
            }}
            defaultColDef={{ sortable: true, resizable: true }}
            getRowId={(params) => params.data.id}
            overlayNoRowsTemplate="<span>No matching records found.</span>"
          />
        )}
      </div>

      {/* Pagination */}
      {data && (
        <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
          <span>
            Page {data.page} • Showing {data.items.length} of {data.total} records
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-md border bg-card px-3 py-1.5 font-medium hover:bg-muted disabled:opacity-40 transition-colors"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * data.pageSize >= data.total}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border bg-card px-3 py-1.5 font-medium hover:bg-muted disabled:opacity-40 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Create Drawer */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-lg bg-card h-full overflow-y-auto overscroll-contain p-6 space-y-5 border-l shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-3.5">
              <div>
                <h2 className="text-base font-semibold">New {type === "event" ? "Event" : "Business Profile"}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Enters Stage 1 (Pending Screening)</p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label="Close create drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">{type === "event" ? "Event Title *" : "Business Name *"}</span>
                <input required value={cTitle} onChange={(e) => setCTitle(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="font-medium text-foreground">Category</span>
                  <select value={cCategory} onChange={(e) => setCCategory(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm">
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="font-medium text-foreground">Suburb</span>
                  <select value={cSuburb} onChange={(e) => setCSuburb(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm">
                    {NV_SUBURBS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>

              {type === "event" ? (
                <>
                  <label className="block space-y-1.5">
                    <span className="font-medium text-foreground">Start Date &amp; Time *</span>
                    <input required type="datetime-local" value={cStartsAt} onChange={(e) => setCStartsAt(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-medium text-foreground">Venue</span>
                    <input value={cVenue} onChange={(e) => setCVenue(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
                  </label>
                </>
              ) : (
                <label className="block space-y-1.5">
                  <span className="font-medium text-foreground">Phone</span>
                  <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Address</span>
                <input value={cAddress} onChange={(e) => setCAddress(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">{type === "event" ? "Ticket / Registration URL" : "Website URL"}</span>
                <input type="url" value={cWebsite} onChange={(e) => setCWebsite(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Source URL</span>
                <input type="url" value={cSourceUrl} onChange={(e) => setCSourceUrl(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">External Image URL (Optional)</span>
                <input type="url" value={cImageUrl} onChange={(e) => setCImageUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Upload Stored Image (JPEG/PNG/WebP)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setCFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-xs file:mr-3 file:rounded file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-medium"
                  data-testid="create-image-file"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Description</span>
                <textarea rows={3} value={cDescription} onChange={(e) => setCDescription(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm leading-relaxed" />
              </label>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t">
              <button type="submit" disabled={saving} className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-sm hover:opacity-90">
                {saving ? "Saving..." : "Save Record"}
              </button>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border px-4 py-2 text-xs font-medium hover:bg-muted">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit / Detail Drawer */}
      {activeRecord && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveRecord(null);
          }}
        >
          <form
            onSubmit={handleSaveDrawer}
            className="w-full max-w-lg bg-card h-full overflow-y-auto overscroll-contain p-6 space-y-5 border-l shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b pb-3.5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold leading-snug break-words">
                  {type === "event" ? activeRecord.title : activeRecord.business_name}
                </h2>
                <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[activeRecord.status].pill}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLES[activeRecord.status].dot}`} aria-hidden="true" />
                    <span>{WORKFLOW_STATUS_LABELS[activeRecord.status]}</span>
                  </span>
                  <span>Published: {activeRecord.is_published ? "Yes" : "No"}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveRecord(null)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
                aria-label="Close detail drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ImageUploader
              type={type}
              recordId={activeRecord.id}
              imagePath={activeRecord.image_path}
              storedImageUrl={activeRecord.stored_image_url}
              externalImageUrl={activeRecord.image_url ?? null}
              onUpdated={(upd) => {
                setActiveRecord({ ...activeRecord, image_path: upd.image_path, stored_image_url: upd.stored_image_url });
                refreshGrid();
              }}
            />

            <div className="space-y-3.5 text-xs">
              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">{type === "event" ? "Title" : "Business Name"}</span>
                <input
                  value={(type === "event" ? activeRecord.title : activeRecord.business_name) ?? ""}
                  onChange={(e) =>
                    setActiveRecord(
                      type === "event"
                        ? { ...activeRecord, title: e.target.value }
                        : { ...activeRecord, business_name: e.target.value }
                    )
                  }
                  className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="font-medium text-foreground">Workflow Status</span>
                  <select
                    value={activeRecord.status}
                    onChange={(e) => setActiveRecord({ ...activeRecord, status: e.target.value as WorkflowStatus })}
                    className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                  >
                    {Object.entries(WORKFLOW_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-medium text-foreground">Category</span>
                  <select
                    value={(type === "event" ? activeRecord.category : activeRecord.business_category) ?? ""}
                    onChange={(e) =>
                      setActiveRecord(
                        type === "event"
                          ? { ...activeRecord, category: e.target.value }
                          : { ...activeRecord, business_category: e.target.value }
                      )
                    }
                    className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="font-medium text-foreground">Suburb</span>
                  <input
                    value={activeRecord.suburb ?? ""}
                    onChange={(e) => setActiveRecord({ ...activeRecord, suburb: e.target.value })}
                    className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                  />
                </label>

                {type === "event" ? (
                  <label className="block space-y-1.5">
                    <span className="font-medium text-foreground">Venue</span>
                    <input
                      value={activeRecord.venue ?? ""}
                      onChange={(e) => setActiveRecord({ ...activeRecord, venue: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1.5">
                    <span className="font-medium text-foreground">Phone</span>
                    <input
                      value={activeRecord.phone ?? ""}
                      onChange={(e) => setActiveRecord({ ...activeRecord, phone: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                    />
                  </label>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Source URL</span>
                <input
                  value={activeRecord.source_url ?? ""}
                  onChange={(e) => setActiveRecord({ ...activeRecord, source_url: e.target.value })}
                  className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">External Image URL</span>
                <input
                  value={activeRecord.image_url ?? ""}
                  onChange={(e) => setActiveRecord({ ...activeRecord, image_url: e.target.value })}
                  className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Description</span>
                <textarea
                  rows={3}
                  value={activeRecord.description ?? ""}
                  onChange={(e) => setActiveRecord({ ...activeRecord, description: e.target.value })}
                  className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm leading-relaxed"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-foreground">Review Notes</span>
                <textarea
                  rows={2}
                  value={activeRecord.review_notes ?? ""}
                  onChange={(e) => setActiveRecord({ ...activeRecord, review_notes: e.target.value })}
                  className="w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm leading-relaxed"
                />
              </label>

              {activeRecord.is_published && activeRecord.published_url && (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 p-3">
                  <p className="font-medium text-emerald-800 dark:text-emerald-300">Published to Neighbourhood Voice</p>
                  <a href={activeRecord.published_url} target="_blank" rel="noreferrer" className="text-primary hover:underline break-all mt-0.5 block">
                    {activeRecord.published_url}
                  </a>
                </div>
              )}
              {activeRecord.last_publish_error && (
                <p className="text-rose-600 dark:text-rose-400">Last publish error: {activeRecord.last_publish_error}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t">
              <button type="submit" disabled={saving} className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-sm hover:opacity-90">
                {saving ? "Saving..." : "Save Changes"}
              </button>
              {activeRecord.status === "ready_to_publish" && !activeRecord.is_published && (
                <button
                  type="button"
                  onClick={() => handlePublishToNV(activeRecord.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Publish to NV</span>
                </button>
              )}
              <button type="button" onClick={() => setActiveRecord(null)} className="rounded-md border px-4 py-2 text-xs font-medium hover:bg-muted">
                Close
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
