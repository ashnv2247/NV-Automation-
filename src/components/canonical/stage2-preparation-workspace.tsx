"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { useMemo, useState } from "react";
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
  description: string | null;
  short_description: string | null;
  suburb: string | null;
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
    commit_eligible: boolean;
  };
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

  const [type, setType] = useState<Stage2ContentType>("event");
  const [prepFilter, setPrepFilter] = useState<string>("");
  const [batchFilter, setBatchFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [activeRow, setActiveRow] = useState<Stage2Row | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [channels, setChannels] = useState<Record<PublishingChannel, ChannelStatus>>({
    website: "pending",
    facebook: "not_selected",
    instagram: "not_selected",
    email: "not_selected"
  });
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);

  const { data, isLoading } = useQuery<{ items: Stage2Row[]; total: number }>({
    queryKey: ["stage2-list", type, prepFilter, batchFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams({ type, page_size: "100" });
      if (prepFilter) params.set("preparation_status", prepFilter);
      if (batchFilter) params.set("batch_id", batchFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/ops/stage2?${params.toString()}`);
      const json = await res.json();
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
    setActiveRow(row);
    const effTitle =
      type === "business"
        ? (row.preparation_draft?.business_name as string | undefined) ?? row.business_name ?? ""
        : (row.preparation_draft?.title as string | undefined) ?? row.title ?? "";
    const effDesc = (row.preparation_draft?.description as string | undefined) ?? row.description ?? "";
    setDraftTitle(effTitle);
    setDraftDesc(effDesc);
    setDraftNotes(row.preparation_notes ?? "");
    setChannels({
      website: row.website_status,
      facebook: row.facebook_status,
      instagram: row.instagram_status,
      email: row.email_status
    });
  }

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ["stage2-list"] });
    await queryClient.invalidateQueries({ queryKey: ["stage2-batches"] });
  }

  async function runStage2Action(payload: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ops/stage2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!json.success) {
        setBanner(`Error: ${json.error?.message || "Operation failed."}`);
        return;
      }
      setBanner(successMsg);
      await refreshAll();
      if (activeRow) setActiveRow(null);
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
        valueGetter: (p) => (type === "business" ? p.data?.business_name : p.data?.title),
        cellRenderer: (p: ICellRendererParams<Stage2Row>) => {
          const r = p.data;
          if (!r) return null;
          const label = (type === "business" ? r.business_name : r.title) ?? "Untitled";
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
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                st === "ready" || st === "published"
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
              { key: "event", label: "Events" },
              { key: "business", label: "Business Profiles" },
              { key: "offer", label: "Offers" }
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setType(t.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                type === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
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
          ) : (
            <AgGridReact<Stage2Row>
              theme="legacy"
              rowData={(data?.items ?? []).slice((page - 1) * pageSize, page * pageSize)}
              columnDefs={colDefs}
              rowHeight={68}
              headerHeight={46}
              defaultColDef={{ sortable: true, resizable: true }}
              getRowId={(p) => p.data.id}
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
      {activeRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
          onClick={(e) => e.target === e.currentTarget && setActiveRow(null)}
        >
          <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl">
            <div className="relative flex shrink-0 flex-col items-center border-b px-14 py-5 text-center sm:py-6">
              <h2 className="break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {type === "business" ? activeRow.business_name : activeRow.title}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Version v{activeRow.preparation_version} • {PREPARATION_STATUS_LABELS[activeRow.preparation_status]}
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

              {type !== "offer" && (
                <ImageUploader
                  type={type}
                  recordId={activeRow.id}
                  imagePath={activeRow.image_path}
                  storedImageUrl={activeRow.permanent_image_url}
                  externalImageUrl={activeRow.image_url}
                  onUpdated={() => {
                    refreshAll();
                  }}
                />
              )}

              <section className="space-y-5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Content Draft
                </h3>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">
                    Draft {type === "business" ? "Business Name" : "Title"}
                  </span>
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm transition-colors focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Draft Description</span>
                  <textarea
                    rows={4}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    className="w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed transition-colors focus:border-primary focus:outline-none"
                  />
                </label>

                {activeRow.original_snapshot && (
                  <div className="space-y-1.5 rounded-xl border bg-background/70 p-4 text-xs">
                    <span className="font-semibold text-muted-foreground">Original Approved Description</span>
                    <p className="whitespace-pre-wrap leading-relaxed text-foreground/85">
                      {(activeRow.original_snapshot.description as string | undefined) || "—"}
                    </p>
                  </div>
                )}

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Preparation Notes</span>
                  <textarea
                    rows={3}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    className="w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed transition-colors focus:border-primary focus:outline-none"
                  />
                </label>
              </section>

              <section className="space-y-3 border-t border-border/60 pt-6">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Website Readiness (Stage 2 Never Auto-Publishes)
                </h3>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Website</span>
                  <select
                    value={channels.website}
                    onChange={(e) => setChannels({ ...channels, website: e.target.value as ChannelStatus })}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm transition-colors focus:border-primary focus:outline-none"
                  >
                    <option value="not_selected">Not Selected</option>
                    <option value="pending">Pending</option>
                    <option value="ready">Ready</option>
                  </select>
                </label>
              </section>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t bg-card px-6 py-4 sm:px-8">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runStage2Action(
                    {
                      action: "update_draft",
                      type,
                      id: activeRow.id,
                      expected_version: activeRow.preparation_version,
                      notes: draftNotes,
                      draft: {
                        [type === "business" ? "business_name" : "title"]: draftTitle,
                        description: draftDesc
                      }
                    },
                    "Saved Stage 2 draft."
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
                      { action: "reopen", type, id: activeRow.id, reason: "Reopened for revision" },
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
                      type,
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
      )}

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
