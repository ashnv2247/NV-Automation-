"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ICellRendererParams, ModuleRegistry } from "ag-grid-community";
import { ChevronRight, ExternalLink, Filter, Globe, Plus, Search, X } from "lucide-react";
import { GridPagination } from "@/components/shared/grid-pagination";
import { useThemeStore } from "@/components/providers/app-providers";
import { WorkflowStatusBadge } from "@/components/ui/workflow-status-badge";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import {
  CanonicalContentType,
  isUnifiedWorkflowStatus,
  isValidTransition,
  resolveWorkflowStatus,
  UNIFIED_WORKFLOW_STATES,
  UnifiedWorkflowStatus,
  WORKFLOW_STATES,
  WORKFLOW_STATUS_LABELS,
  WorkflowStatus
} from "@/modules/canonical/workflow";
import { deriveMediaStatus } from "@/modules/media/media-status";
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

const OFFER_CATEGORIES = [
  { slug: "general", label: "General" },
  { slug: "discount", label: "Discount" },
  { slug: "offer", label: "Special Offer" },
  { slug: "coupon", label: "Coupon" },
  { slug: "voucher", label: "Voucher" },
  { slug: "bundle", label: "Bundle" },
  { slug: "freebie", label: "Freebie" },
  { slug: "happy-hour", label: "Happy Hour" }
];

const CATEGORY_PILL_COLORS: Record<string, string> = {
  family: "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
  "food-and-drink": "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  eats: "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  "kids-and-family": "bg-cyan-50 text-cyan-800 border-cyan-200/80 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
  "kids-family": "bg-cyan-50 text-cyan-800 border-cyan-200/80 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
  classes: "bg-cyan-50 text-cyan-800 border-cyan-200/80 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
  market: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  music: "bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60",
  trivia: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/80 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800/60",
  "arts-and-culture": "bg-pink-50 text-pink-700 border-pink-200/80 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800/60",
  community: "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  charities: "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  "sports-fitness": "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60",
  wellness: "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60",
  workshops: "bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60",
  tradies: "bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60",
  property: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700",
  retail: "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  "professional-services": "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60"
};

const CATEGORY_LABEL_MAP = Object.fromEntries(
  [...EVENT_CATEGORIES, ...BIZ_CATEGORIES, ...OFFER_CATEGORIES].map((c) => [c.slug, c.label])
);

const STATUS_STYLES: Record<WorkflowStatus, { pill: string; dot: string }> = {
  pending: {
    pill: "bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/60",
    dot: "bg-sky-500"
  },
  preparing: {
    pill: "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60",
    dot: "bg-amber-500"
  },
  approved: {
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60",
    dot: "bg-emerald-500"
  },
  rejected: {
    pill: "bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500"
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
  discount_info?: string | null;
  offer_terms?: string | null;
  expires_at?: string | null;
  source_url?: string | null;
  image_url?: string | null;
  permanent_image_url?: string | null;
  image_path: string | null;
  stored_image_url?: string | null;
  status: WorkflowStatus;
  workflow_status?: UnifiedWorkflowStatus;
  responsible_agent?: string;
  preparation_status?: string;
  preparation_version?: number;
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
  onTypeChange
}: {
  type: CanonicalContentType;
  heading: string;
  subheading: string;
  onTypeChange?: (nextType: CanonicalContentType) => void;
}) {
  const gridRef = useRef<AgGridReact<GenericRecord>>(null);
  const queryClient = useQueryClient();
  const dark = useThemeStore((s) => s.dark);

  const realtimeKeys = useMemo(() => [["canonical"], ["workflow-summary"]], []);
  useWorkflowRealtime(realtimeKeys, 30_000);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [workflowFilter, setWorkflowFilter] = useState<string>("");
  const [publishedFilter, setPublishedFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    try {
      const wf = new URLSearchParams(window.location.search).get("workflow_status");
      if (wf && isUnifiedWorkflowStatus(wf)) setWorkflowFilter(wf);
    } catch {
      // Ignore query read errors
    }
  }, []);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<GenericRecord | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [cTitle, setCTitle] = useState("");
  const [cCategory, setCCategory] = useState(
    type === "event" ? "community" : type === "business" ? "eats" : "general"
  );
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

  const categories =
    type === "event" ? EVENT_CATEGORIES : type === "business" ? BIZ_CATEGORIES : OFFER_CATEGORIES;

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
    queryKey: ["canonical", type, statusFilter, workflowFilter, publishedFilter, categoryFilter, search, page, pageSize],
    queryFn: async () => {
      const params = new URLSearchParams({ type, page: String(page), page_size: String(pageSize) });
      if (statusFilter) params.set("status", statusFilter);
      if (workflowFilter) params.set("workflow_status", workflowFilter);
      if (publishedFilter) params.set("is_published", publishedFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/ops/canonical?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Failed to load records");
      return json.data;
    }
  });

  async function refreshGrid() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["canonical"] }),
      queryClient.invalidateQueries({ queryKey: ["ops-dashboard"] })
    ]);
  }

  async function handleBulkAction(targetStatus: WorkflowStatus) {
    if (selectedIds.length === 0) return;
    const label = WORKFLOW_STATUS_LABELS[targetStatus];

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
    if (!res.ok || !json.success) {
      setFeedbackBanner(`Error: ${json.error?.message || "Bulk update failed."}`);
      return;
    }

    const r = json.data as {
      updated_count: number;
      skipped_count: number;
      failed_count?: number;
      skipped: Array<{ title: string; reason: string }>;
      failed?: Array<{ title: string; reason: string }>;
    };
    const skipMsg =
      r.skipped_count > 0
        ? ` (${r.skipped_count} skipped: ${r.skipped.map((s) => `${s.title}: ${s.reason}`).join("; ")})`
        : "";
    const failMsg =
      (r.failed_count ?? 0) > 0
        ? ` (${r.failed_count} failed: ${(r.failed ?? []).map((f) => `${f.title}: ${f.reason}`).join("; ")})`
        : "";

    if (r.updated_count === 0) {
      setFeedbackBanner(`Error: No records were updated to "${label}".${skipMsg}${failMsg}`);
      return;
    }

    setFeedbackBanner(`Updated ${r.updated_count} record(s) to "${label}".${skipMsg}${failMsg}`);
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
          : type === "business"
            ? {
                business_name: cTitle,
                business_category: cCategory,
                suburb: cSuburb,
                address: cAddress || null,
                phone: cPhone || null,
                website_url: cWebsite || null,
                source_url: cSourceUrl || null,
                image_url: cImageUrl || null,
                description: cDescription || null
              }
            : {
                title: cTitle,
                category: cCategory,
                suburb: cSuburb,
                discount_info: cVenue || null,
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
    setModalError(null);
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
      if (!res.ok || !json.success) {
        const msg = json.error?.message || "Save failed.";
        setModalError(msg);
        setFeedbackBanner(`Error: ${msg}`);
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
    setModalError(null);
    const res = await fetch("/api/ops/canonical", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "publish_nv", type, id: recordId })
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      const msg = `Publish failed: ${json.error?.message || "Unknown error"}`;
      setModalError(msg);
      setFeedbackBanner(msg);
      await refreshGrid();
      return;
    }
    if (activeRecord?.id === recordId) setActiveRecord(json.data);
    setFeedbackBanner(`Published to Neighbourhood Voice: ${json.data.published_url}`);
    await refreshGrid();
  }

  async function handleBulkPublish() {
    const selectedRows = (data?.items ?? []).filter((r) => selectedIds.includes(r.id));
    const eligibleIds = selectedRows
      .filter((r) => r.status === "approved" && !r.is_published)
      .map((r) => r.id);
    if (eligibleIds.length === 0) return;

    setSaving(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/canonical", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bulk_publish_nv", type, ids: eligibleIds })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedbackBanner(`Error: ${json.error?.message || "Bulk publish failed."}`);
        return;
      }
      const r = json.data as {
        published_count: number;
        failed_count: number;
        failed: Array<{ title: string; reason: string }>;
      };
      const failMsg =
        r.failed_count > 0
          ? ` (${r.failed_count} failed: ${r.failed.map((f) => `${f.title}: ${f.reason}`).join("; ")})`
          : "";
      if (r.published_count === 0) {
        setFeedbackBanner(`Error: No records were published.${failMsg}`);
        await refreshGrid();
        return;
      }
      setFeedbackBanner(`Published ${r.published_count} record(s) to Neighbourhood Voice.${failMsg}`);
      setSelectedIds([]);
      gridRef.current?.api?.deselectAll();
      await refreshGrid();
    } finally {
      setSaving(false);
    }
  }

  const colDefs = useMemo<ColDef<GenericRecord>[]>(() => {

    const nameCol: ColDef<GenericRecord> = {
      headerName: type === "event" ? "Event" : type === "business" ? "Business" : "Offer",
      field: type === "business" ? "business_name" : "title",
      minWidth: 240,
      flex: 2,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const label = (type === "business" ? p.data?.business_name : p.data?.title) ?? "";
        const sub = p.data?.updated_at ? `Updated ${formatShortDate(p.data.updated_at)}` : "";
        const src = p.data?.stored_image_url || p.data?.image_url || "";
        const initial = String(label || "?").slice(0, 1).toUpperCase();
        return (
          <button
            type="button"
            onClick={() => {
              if (p.data) {
                setModalError(null);
                setActiveRecord(p.data);
              }
            }}
            className="group flex w-full items-center gap-3 py-1 text-left"
            title={label}
          >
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
    };

    const domainCol: ColDef<GenericRecord> =
      type === "event"
        ? {
            headerName: "Date",
            field: "starts_at",
            width: 120,
            cellRenderer: (p: ICellRendererParams<GenericRecord>) => (
              <div className="min-w-0 py-1">
                <div className="truncate text-[13px] font-medium text-foreground tabular-nums">
                  {formatShortDate(p.data?.starts_at)}
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {p.data?.is_free ? "Free entry" : p.data?.ticket_price || "Schedule"}
                </div>
              </div>
            )
          }
        : type === "business"
          ? {
              headerName: "Contact",
              field: "phone",
              width: 148,
              cellRenderer: (p: ICellRendererParams<GenericRecord>) => (
                <div className="min-w-0 py-1">
                  <div className="truncate text-[13px] font-medium text-foreground tabular-nums">
                    {p.data?.phone || "No phone"}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {p.data?.email || "No email"}
                  </div>
                </div>
              )
            }
          : {
              headerName: "Expires",
              field: "expires_at",
              width: 148,
              cellRenderer: (p: ICellRendererParams<GenericRecord>) => (
                <div className="min-w-0 py-1">
                  <div className="truncate text-[13px] font-medium text-foreground tabular-nums">
                    {formatShortDate(p.data?.expires_at)}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {p.data?.discount_info || "Offer"}
                  </div>
                </div>
              )
            };

    const locationCol: ColDef<GenericRecord> = {
      headerName: type === "event" ? "Venue" : type === "business" ? "Location" : "Business / Suburb",
      minWidth: 155,
      flex: 1.2,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        if (!p.data) return null;
        const line1 =
          type === "event"
            ? p.data.venue || "No venue"
            : type === "business"
              ? p.data.suburb || "No suburb"
              : p.data.business_name || "No business";
        const line2 =
          type === "event"
            ? p.data.suburb || "Suburb pending"
            : type === "business"
              ? p.data.address || "Address pending"
              : p.data.suburb || "Suburb pending";
        return (
          <div className="min-w-0 py-1">
            <div className="truncate text-[13px] font-medium text-foreground">{line1}</div>
            <div className="truncate text-[11px] text-muted-foreground">{line2}</div>
          </div>
        );
      }
    };

    const completenessCol: ColDef<GenericRecord> = {
      headerName: "Completeness",
      width: 156,
      sortable: false,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const rec = p.data;
        if (!rec) return null;
        const checks =
          type === "event"
            ? [rec.title, rec.description, rec.category, rec.starts_at, rec.venue, rec.suburb, rec.stored_image_url || rec.image_url]
            : type === "business"
              ? [rec.business_name, rec.description, rec.business_category, rec.suburb, rec.address, rec.phone || rec.email, rec.stored_image_url || rec.image_url]
              : [rec.title, rec.description, rec.category, rec.discount_info, rec.suburb, rec.stored_image_url || rec.image_url];
        const filled = checks.filter(Boolean).length;
        const pct = Math.round((filled / checks.length) * 100);
        const barColor = pct >= 85 ? "bg-emerald-500" : pct >= 55 ? "bg-blue-600" : "bg-amber-500";
        return (
          <div className="w-full py-1">
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
              </div>
              <span className="text-[11px] font-medium text-muted-foreground tabular-nums">{pct}%</span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {filled} of {checks.length} fields
            </div>
          </div>
        );
      }
    };

    const categoryCol: ColDef<GenericRecord> = {
      headerName: "Category",
      field: type === "business" ? "business_category" : "category",
      width: 145,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const slug = String(p.value ?? "").trim();
        if (!slug) return <span className="text-xs text-muted-foreground">—</span>;
        const label = CATEGORY_LABEL_MAP[slug] ?? slug;
        const cls =
          CATEGORY_PILL_COLORS[slug] ??
          "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300";
        return (
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}>
            {label}
          </span>
        );
      }
    };

    const workflowCol: ColDef<GenericRecord> = {
      headerName: "Workflow Stage",
      field: "workflow_status",
      width: 195,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        if (!p.data) return null;
        const wf = resolveWorkflowStatus({
          workflow_status: p.data.workflow_status,
          status: p.data.status,
          preparation_status: p.data.preparation_status,
          is_published: p.data.is_published,
          last_publish_error: p.data.last_publish_error
        }).workflow_status;
        return (
          <div className="min-w-0 py-1">
            <WorkflowStatusBadge status={wf} />
            {p.data.published_url && wf === "published" && (
              <a
                href={p.data.published_url}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-medium text-emerald-700 hover:underline dark:text-emerald-300"
              >
                <span className="truncate">Live on NV</span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
        );
      }
    };

    const responsibleCol: ColDef<GenericRecord> = {
      headerName: "Responsible",
      field: "responsible_agent",
      width: 175,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        if (!p.data) return null;
        const wf = resolveWorkflowStatus({
          workflow_status: p.data.workflow_status,
          status: p.data.status,
          preparation_status: p.data.preparation_status,
          is_published: p.data.is_published,
          last_publish_error: p.data.last_publish_error
        }).workflow_status;
        const media = deriveMediaStatus({
          image_url: p.data.image_url,
          permanent_image_url: p.data.permanent_image_url,
          signed_image_url: p.data.stored_image_url
        });
        return (
          <div className="min-w-0 py-1">
            <div className="truncate text-[12px] font-medium text-foreground">
              {p.data.responsible_agent || WORKFLOW_STATES[wf].responsibleLabel}
            </div>
            <div className="truncate text-[10px] text-muted-foreground">
              v{p.data.preparation_version ?? 0} · {media.label}
              {media.isCloudinary ? " (Cloudinary)" : ""}
            </div>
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
      headerName: "Action",
      width: 205,
      pinned: "right",
      sortable: false,
      filter: false,
      resizable: false,
      cellRenderer: (p: ICellRendererParams<GenericRecord>) => {
        const rec = p.data;
        if (!rec) return null;
        const canApproveOrRetry =
          rec.status === "pending" ||
          rec.status === "preparing" ||
          (rec.status === "approved" && !rec.is_published);
        return (
          <div className="flex items-center gap-1.5">
            {canApproveOrRetry && (
              <button
                type="button"
                onClick={async () => {
                  setFeedbackBanner(null);
                  const res = await fetch("/api/ops/canonical", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "approve_publish", type, id: rec.id })
                  });
                  const json = await res.json();
                  if (!json.success) {
                    setFeedbackBanner(`Publish failed: ${json.error?.message}`);
                    await refreshGrid();
                    return;
                  }
                  if (activeRecord?.id === rec.id) setActiveRecord(json.data);
                  setFeedbackBanner(`Approved & posted to Neighbourhood Voice: ${json.data.published_url}`);
                  await refreshGrid();
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{rec.status === "approved" ? "Retry Post" : "Approve & Post"}</span>
              </button>
            )}
            <Link
              href={`/${type === "event" ? "events" : type === "business" ? "businesses" : "offers"}/${rec.id}`}
              className="inline-flex items-center gap-1 rounded-xl border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span>Timeline</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setActiveRecord(rec);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-primary/40 bg-card px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
            >
              <span>Edit</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      }
    };

    return [nameCol, domainCol, locationCol, categoryCol, workflowCol, responsibleCol, completenessCol, sourceCol, actionsCol];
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
          <span>New {type === "event" ? "Event" : type === "business" ? "Business" : "Offer"}</span>
        </button>
      </div>

      {/* Optional Content Type Switcher (on Operations Stage screens) & Record Count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {onTypeChange ? (
          <div className="inline-flex rounded-lg bg-muted/70 p-1 border">
            {(
              [
                { key: "event", label: "Events" },
                { key: "business", label: "Business Profiles" },
                { key: "offer", label: "Offers" }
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

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (() => {
        const selectedRows = (data?.items ?? []).filter((r) => selectedIds.includes(r.id));
        const canMoveTo = (target: WorkflowStatus) =>
          selectedRows.some((r) => isValidTransition(r.status, target));
        const canBulkPublish = selectedRows.some((r) => r.status === "approved" && !r.is_published);
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs shadow-sm">
            <span className="font-semibold tabular-nums">{selectedIds.length} records selected</span>
            <div className="flex flex-wrap items-center gap-2">
              {canMoveTo("approved") && (
                <button type="button" onClick={() => handleBulkAction("approved")} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700 transition-colors">
                  Approve &amp; Post to NV
                </button>
              )}
              {canBulkPublish && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleBulkPublish}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{saving ? "Publishing..." : "Retry Post to NV"}</span>
                </button>
              )}
              {canMoveTo("preparing") && (
                <button type="button" onClick={() => handleBulkAction("preparing")} className="rounded-lg border bg-card px-3 py-1.5 font-medium hover:bg-muted transition-colors">
                  Move to Preparing
                </button>
              )}
              {canMoveTo("rejected") && (
                <button type="button" onClick={() => handleBulkAction("rejected")} className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-700 transition-colors">
                  Reject
                </button>
              )}
              {canMoveTo("pending") && (
                <button type="button" onClick={() => handleBulkAction("pending")} className="rounded-lg border bg-card px-3 py-1.5 font-medium hover:bg-muted transition-colors">
                  Reopen as Pending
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
        <div className="rounded-xl border bg-card px-4 py-2.5 text-xs flex items-center justify-between gap-3 shadow-sm">
          <span className="flex flex-wrap items-center gap-1.5">
            {feedbackBanner.split(/(https?:\/\/[^\s]+)/g).map((part, idx) =>
              /^https?:\/\//.test(part) ? (
                <a
                  key={idx}
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2 hover:opacity-80"
                >
                  <span>{part}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <span key={idx}>{part}</span>
              )
            )}
          </span>
          <button type="button" onClick={() => setFeedbackBanner(null)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Unified Card: Integrated Toolbar + AG Grid + Numbered Pagination */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${heading.toLowerCase()}...`}
              className="h-9 w-full rounded-xl border bg-background/60 pl-9 pr-3 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border bg-background/60 px-2.5 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <select
                aria-label="Filter by workflow stage"
                value={workflowFilter}
                onChange={(e) => {
                  setWorkflowFilter(e.target.value);
                  setPage(1);
                }}
                className="h-8 bg-transparent pr-1 text-xs font-medium text-foreground focus:outline-none"
              >
                <option value="">All workflow stages</option>
                {UNIFIED_WORKFLOW_STATES.map((st) => (
                  <option key={st} value={st}>{WORKFLOW_STATES[st].label}</option>
                ))}
              </select>
            </div>

            <select
              aria-label="Filter by published state"
              value={publishedFilter}
              onChange={(e) => {
                setPublishedFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border bg-background/60 px-3 text-xs font-medium text-foreground focus:outline-none"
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
              className="h-9 rounded-xl border bg-background/60 px-3 text-xs font-medium text-foreground focus:outline-none"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div
          className={`${dark ? "ag-theme-quartz-dark" : "ag-theme-quartz"} nv-data-grid w-full overflow-hidden`}
          style={{ height: "calc(100dvh - 350px)", minHeight: 420 }}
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
              rowHeight={68}
              headerHeight={46}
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

        {data && (
          <GridPagination
            page={data.page}
            pageSize={pageSize}
            total={data.total}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        )}
      </div>

      {/* Create Modal (PropertyLedge-style spacious centered modal) */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateSubmit}
            className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="absolute right-5 top-5 rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Close create drawer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="shrink-0 border-b px-6 pb-5 pt-7 text-center sm:px-8">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                New {type === "event" ? "Event" : "Business Profile"}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Add a new record as Pending.
              </p>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-6 sm:p-8">
              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Basic Information
                </h3>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">{type === "event" ? "Event Title *" : "Business Name *"}</span>
                  <input required value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder={type === "event" ? "e.g. Maroubra Beach Community Market" : "e.g. Coastal Plumbing Co"} className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                </label>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Category</span>
                    <select value={cCategory} onChange={(e) => setCCategory(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm">
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>{c.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Suburb</span>
                    <select value={cSuburb} onChange={(e) => setCSuburb(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm">
                      {NV_SUBURBS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {type === "event" ? "Schedule & Location" : "Contact & Location"}
                </h3>
                {type === "event" ? (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-foreground">Start Date &amp; Time *</span>
                      <input required type="datetime-local" value={cStartsAt} onChange={(e) => setCStartsAt(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                    </label>
                    <label className="block space-y-2">
                      <span className="text-sm font-semibold text-foreground">Venue</span>
                      <input value={cVenue} onChange={(e) => setCVenue(e.target.value)} placeholder="e.g. Lionel Bowen Library" className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                    </label>
                  </div>
                ) : (
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Phone</span>
                    <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="e.g. 0412 345 678" className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                  </label>
                )}

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Address</span>
                  <input value={cAddress} onChange={(e) => setCAddress(e.target.value)} placeholder="Street address" className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                </label>
              </section>

              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Links &amp; Media
                </h3>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">{type === "event" ? "Ticket / Registration URL" : "Website URL"}</span>
                    <input type="url" value={cWebsite} onChange={(e) => setCWebsite(e.target.value)} placeholder="https://..." className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Source URL</span>
                    <input type="url" value={cSourceUrl} onChange={(e) => setCSourceUrl(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                  </label>
                </div>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">External Image URL (Optional)</span>
                  <input type="url" value={cImageUrl} onChange={(e) => setCImageUrl(e.target.value)} placeholder="https://..." className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm" />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Upload Stored Image (JPEG/PNG/WebP)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setCFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-xl border bg-background px-4 py-2.5 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium"
                    data-testid="create-image-file"
                  />
                </label>
              </section>

              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Description
                </h3>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Details</span>
                  <textarea rows={4} value={cDescription} onChange={(e) => setCDescription(e.target.value)} placeholder="Describe the event or business clearly..." className="w-full rounded-xl border bg-background px-4 py-3 text-base leading-relaxed sm:text-sm" />
                </label>
              </section>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-3 border-t bg-card px-6 py-4 sm:px-8">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-11 rounded-xl border px-6 text-sm font-medium transition-colors hover:bg-muted">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50">
                {saving ? "Saving..." : "Save Record"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit / Detail Modal (PropertyLedge-style spacious centered modal) */}
      {activeRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveRecord(null);
          }}
        >
          <form
            onSubmit={handleSaveDrawer}
            className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setActiveRecord(null)}
              className="absolute right-5 top-5 rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Close detail drawer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="shrink-0 border-b px-6 pb-5 pt-7 text-center sm:px-8">
              <h2 className="break-words px-8 text-xl font-bold leading-snug tracking-tight sm:text-2xl">
                {type === "business" ? activeRecord.business_name : activeRecord.title}
              </h2>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2.5 text-xs text-muted-foreground">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-medium ${STATUS_STYLES[activeRecord.status].pill}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLES[activeRecord.status].dot}`} aria-hidden="true" />
                  <span>{WORKFLOW_STATUS_LABELS[activeRecord.status]}</span>
                </span>
                <span>Published: {activeRecord.is_published ? "Yes" : "No"}</span>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-6 sm:p-8">
              {modalError && (
                <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50/80 px-4 py-3 text-xs font-medium text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  {modalError}
                </div>
              )}
              <ImageUploader
                type={type}
                recordId={activeRecord.id}
                imagePath={activeRecord.image_path}
                storedImageUrl={activeRecord.stored_image_url}
                externalImageUrl={activeRecord.image_url ?? null}
                permanentImageUrl={activeRecord.permanent_image_url ?? null}
                onUpdated={(upd) => {
                  setActiveRecord({
                    ...activeRecord,
                    image_path: upd.image_path,
                    ...(upd.image_url !== undefined ? { image_url: upd.image_url } : {}),
                    ...(upd.permanent_image_url !== undefined ? { permanent_image_url: upd.permanent_image_url } : {}),
                    stored_image_url: upd.stored_image_url
                  });
                  refreshGrid();
                }}
              />

              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Core Details
                </h3>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">{type === "business" ? "Business Name" : "Title"}</span>
                  <input
                    value={(type === "business" ? activeRecord.business_name : activeRecord.title) ?? ""}
                    onChange={(e) =>
                      setActiveRecord(
                        type === "business"
                          ? { ...activeRecord, business_name: e.target.value }
                          : { ...activeRecord, title: e.target.value }
                      )
                    }
                    className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Workflow Status</span>
                    <select
                      value={activeRecord.status}
                      onChange={(e) => setActiveRecord({ ...activeRecord, status: e.target.value as WorkflowStatus })}
                      className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                    >
                      {Object.entries(WORKFLOW_STATUS_LABELS)
                        .filter(([k]) => k === activeRecord.status || isValidTransition(activeRecord.status, k as WorkflowStatus))
                        .map(([k, label]) => (
                          <option key={k} value={k}>{label}</option>
                        ))}
                    </select>
                  </label>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Category</span>
                    <select
                      value={(type === "business" ? activeRecord.business_category : activeRecord.category) ?? ""}
                      onChange={(e) =>
                        setActiveRecord(
                          type === "business"
                            ? { ...activeRecord, business_category: e.target.value }
                            : { ...activeRecord, category: e.target.value }
                        )
                      }
                      className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                    >
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>{c.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Location &amp; Links
                </h3>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Suburb</span>
                    <input
                      value={activeRecord.suburb ?? ""}
                      onChange={(e) => setActiveRecord({ ...activeRecord, suburb: e.target.value })}
                      className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                    />
                  </label>

                  {type === "event" ? (
                    <>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Venue</span>
                        <input
                          value={activeRecord.venue ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, venue: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Address</span>
                        <input
                          value={activeRecord.address ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, address: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Ticket / Registration URL</span>
                        <input
                          value={activeRecord.ticket_url ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, ticket_url: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Organizer</span>
                        <input
                          value={activeRecord.organizer ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, organizer: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Phone</span>
                        <input
                          value={activeRecord.phone ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, phone: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Address</span>
                        <input
                          value={activeRecord.address ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, address: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Email</span>
                        <input
                          type="email"
                          value={activeRecord.email ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, email: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-sm font-semibold text-foreground">Website URL</span>
                        <input
                          value={activeRecord.website_url ?? ""}
                          onChange={(e) => setActiveRecord({ ...activeRecord, website_url: e.target.value })}
                          className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                        />
                      </label>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">Source URL</span>
                    <input
                      value={activeRecord.source_url ?? ""}
                      onChange={(e) => setActiveRecord({ ...activeRecord, source_url: e.target.value })}
                      className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                    />
                  </label>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold text-foreground">External Image URL</span>
                    <input
                      value={activeRecord.image_url ?? ""}
                      onChange={(e) => setActiveRecord({ ...activeRecord, image_url: e.target.value })}
                      className="h-11 w-full rounded-xl border bg-background px-4 text-base sm:text-sm"
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Copy &amp; Review Notes
                </h3>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Description</span>
                  <textarea
                    rows={4}
                    value={activeRecord.description ?? ""}
                    onChange={(e) => setActiveRecord({ ...activeRecord, description: e.target.value })}
                    className="w-full rounded-xl border bg-background px-4 py-3 text-base leading-relaxed sm:text-sm"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Review Notes</span>
                  <textarea
                    rows={3}
                    value={activeRecord.review_notes ?? ""}
                    onChange={(e) => setActiveRecord({ ...activeRecord, review_notes: e.target.value })}
                    className="w-full rounded-xl border bg-background px-4 py-3 text-base leading-relaxed sm:text-sm"
                  />
                </label>
              </section>

              {activeRecord.is_published && activeRecord.published_url && (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50/50 p-4 text-xs dark:bg-emerald-950/30">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">Published to Neighbourhood Voice</p>
                  <a href={activeRecord.published_url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-primary hover:underline">
                    {activeRecord.published_url}
                  </a>
                </div>
              )}
              {activeRecord.last_publish_error && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">Last publish error: {activeRecord.last_publish_error}</p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t bg-card px-6 py-4 sm:px-8">
              <button type="button" onClick={() => setActiveRecord(null)} className="h-11 rounded-xl border px-6 text-sm font-medium transition-colors hover:bg-muted">
                Close
              </button>
              {activeRecord.status === "approved" && !activeRecord.is_published && (
                <button
                  type="button"
                  onClick={() => handlePublishToNV(activeRecord.id)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border bg-card px-5 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                >
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  <span>Retry Post to NV</span>
                </button>
              )}
              <button type="submit" disabled={saving} className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50">
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
