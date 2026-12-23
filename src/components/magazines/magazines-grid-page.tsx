"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ICellRendererParams, ModuleRegistry } from "ag-grid-community";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  Plus,
  Search,
  X,
  XCircle
} from "lucide-react";
import { useThemeStore } from "@/components/providers/app-providers";
import { GridPagination } from "@/components/shared/grid-pagination";
import type { MagazineRow, MagazineWorkflowStatus } from "@/modules/magazines/magazines.service";

ModuleRegistry.registerModules([AllCommunityModule]);

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

const STATUS_BADGE: Record<MagazineWorkflowStatus, { label: string; pill: string; dot: string }> = {
  pending: {
    label: "Pending",
    pill: "bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/60",
    dot: "bg-sky-500"
  },
  approved: {
    label: "Approved",
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60",
    dot: "bg-emerald-500"
  },
  rejected: {
    label: "Rejected",
    pill: "bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500"
  }
};

export function MagazinesGridPage() {
  const gridRef = useRef<AgGridReact<MagazineRow>>(null);
  const queryClient = useQueryClient();
  const dark = useThemeStore((s) => s.dark);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [publishedFilter, setPublishedFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cEdition, setCEdition] = useState("");
  const [cMonth, setCMonth] = useState(MONTHS[new Date().getMonth()] ?? "December");
  const [cYear, setCYear] = useState(String(new Date().getFullYear()));
  const [cFeature, setCFeature] = useState("");
  const [cDescription, setCDescription] = useState("");
  const [cCoverUrl, setCCoverUrl] = useState("");
  const [cPdfUrl, setCPdfUrl] = useState("");
  const [cSourceUrl, setCSourceUrl] = useState("");
  const [saving, setSaving] = useState(false);

  // Edit modal
  const [activeRecord, setActiveRecord] = useState<MagazineRow | null>(null);
  const [eTitle, setETitle] = useState("");
  const [eEdition, setEEdition] = useState("");
  const [eMonth, setEMonth] = useState("December");
  const [eYear, setEYear] = useState("2026");
  const [eFeature, setEFeature] = useState("");
  const [eDescription, setEDescription] = useState("");
  const [eCoverUrl, setECoverUrl] = useState("");
  const [ePdfUrl, setEPdfUrl] = useState("");
  const [eSourceUrl, setESourceUrl] = useState("");
  const [eNotes, setENotes] = useState("");

  useEffect(() => {
    if (!activeRecord) return;
    setETitle(activeRecord.title ?? "");
    setEEdition(activeRecord.edition_number != null ? String(activeRecord.edition_number) : "");
    setEMonth(activeRecord.month ?? "December");
    setEYear(String(activeRecord.year ?? new Date().getFullYear()));
    setEFeature(activeRecord.feature ?? "");
    setEDescription(activeRecord.description ?? "");
    setECoverUrl(activeRecord.cover_image_url ?? "");
    setEPdfUrl(activeRecord.pdf_url ?? "");
    setESourceUrl(activeRecord.source_url ?? "");
    setENotes(activeRecord.review_notes ?? "");
  }, [activeRecord]);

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

  const { data, isLoading, error } = useQuery<{
    items: MagazineRow[];
    total: number;
    page: number;
    pageSize: number;
  }>({
    queryKey: ["magazines", statusFilter, publishedFilter, search, page, pageSize],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
      if (statusFilter) params.set("status", statusFilter);
      if (publishedFilter) params.set("is_published", publishedFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/ops/magazines?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to load magazines");
      return json.data;
    }
  });

  async function refreshGrid() {
    await queryClient.invalidateQueries({ queryKey: ["magazines"] });
  }

  async function handleApproveAndPost(id: string) {
    setBusyId(id);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/magazines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve_publish", id })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(`Publish failed: ${json.error?.message || "Unknown error"}`);
        await refreshGrid();
        return;
      }
      if (activeRecord?.id === id) setActiveRecord(json.data);
      setFeedbackBanner(`Approved & posted to Neighbourhood Voice: ${json.data.published_url}`);
      await refreshGrid();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(id: string) {
    setBusyId(id);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/magazines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", id, review_notes: activeRecord?.id === id ? eNotes : undefined })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(json.error?.message || "Failed to reject magazine.");
        return;
      }
      if (activeRecord?.id === id) setActiveRecord(json.data);
      setFeedbackBanner("Magazine marked as rejected.");
      await refreshGrid();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReopen(id: string) {
    setBusyId(id);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/magazines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reopen", id })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(json.error?.message || "Failed to reopen magazine.");
        return;
      }
      if (activeRecord?.id === id) setActiveRecord(json.data);
      setFeedbackBanner("Magazine moved back to pending.");
      await refreshGrid();
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkApproveAndPost() {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Approve and post ${selectedIds.length} selected magazine(s) to Neighbourhood Voice?`)) return;
    setFeedbackBanner(null);
    const res = await fetch("/api/ops/magazines", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bulk_approve_publish", ids: selectedIds })
    });
    const json = await res.json();
    if (!json.success) {
      setFeedbackBanner(json.error?.message || "Bulk publish failed.");
      return;
    }
    const r = json.data as { published_count: number; failed_count: number };
    setFeedbackBanner(
      `Approved & posted ${r.published_count} magazine(s) to Neighbourhood Voice.${
        r.failed_count > 0 ? ` (${r.failed_count} failed)` : ""
      }`
    );
    setSelectedIds([]);
    gridRef.current?.api?.deselectAll();
    await refreshGrid();
  }

  async function handleBulkReject() {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Reject ${selectedIds.length} selected magazine(s)?`)) return;
    setFeedbackBanner(null);
    const res = await fetch("/api/ops/magazines", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bulk_reject", ids: selectedIds })
    });
    const json = await res.json();
    if (!json.success) {
      setFeedbackBanner(json.error?.message || "Bulk reject failed.");
      return;
    }
    setFeedbackBanner(`Rejected ${json.data.updated_count} magazine(s).`);
    setSelectedIds([]);
    gridRef.current?.api?.deselectAll();
    await refreshGrid();
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/magazines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cTitle,
          edition_number: cEdition ? Number(cEdition) : null,
          month: cMonth,
          year: Number(cYear),
          feature: cFeature || null,
          description: cDescription || null,
          cover_image_url: cCoverUrl || null,
          pdf_url: cPdfUrl,
          source_url: cSourceUrl || null
        })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(json.error?.message || "Failed to add magazine.");
        return;
      }
      setCreateOpen(false);
      setCTitle("");
      setCEdition("");
      setCFeature("");
      setCDescription("");
      setCCoverUrl("");
      setCPdfUrl("");
      setCSourceUrl("");
      setFeedbackBanner(`Added "${json.data.title}" as Pending.`);
      await refreshGrid();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRecord) return;
    setSaving(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/ops/magazines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          id: activeRecord.id,
          patch: {
            title: eTitle,
            edition_number: eEdition ? Number(eEdition) : null,
            month: eMonth,
            year: Number(eYear),
            feature: eFeature || null,
            description: eDescription || null,
            cover_image_url: eCoverUrl || null,
            pdf_url: ePdfUrl,
            source_url: eSourceUrl || null,
            review_notes: eNotes || null
          }
        })
      });
      const json = await res.json();
      if (!json.success) {
        setFeedbackBanner(json.error?.message || "Failed to update magazine.");
        return;
      }
      setActiveRecord(json.data);
      setFeedbackBanner("Saved magazine changes.");
      await refreshGrid();
    } finally {
      setSaving(false);
    }
  }

  const colDefs = useMemo<ColDef<MagazineRow>[]>(() => {
    const titleCol: ColDef<MagazineRow> = {
      headerName: "Magazine",
      field: "title",
      minWidth: 250,
      flex: 2,
      cellRenderer: (p: ICellRendererParams<MagazineRow>) => {
        const rec = p.data;
        if (!rec) return null;
        const sub = `${rec.month} ${rec.year}${rec.edition_number != null ? ` • Issue #${rec.edition_number}` : ""}`;
        return (
          <button
            type="button"
            onClick={() => setActiveRecord(rec)}
            className="group flex w-full items-center gap-3 py-1 text-left"
          >
            {rec.cover_image_url ? (
              <img
                src={rec.cover_image_url}
                alt=""
                className="h-10 w-8 shrink-0 rounded-md object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                loading="lazy"
              />
            ) : (
              <span className="inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-md bg-brandSoft text-brandSoft-foreground">
                <BookOpen className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold text-foreground transition-colors group-hover:text-primary">
                {rec.title}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">{sub}</div>
            </div>
          </button>
        );
      }
    };

    const featureCol: ColDef<MagazineRow> = {
      headerName: "Feature / Summary",
      minWidth: 200,
      flex: 1.5,
      cellRenderer: (p: ICellRendererParams<MagazineRow>) => {
        const rec = p.data;
        if (!rec) return null;
        return (
          <div className="min-w-0 py-1">
            <div className="truncate text-[13px] font-medium text-foreground">
              {rec.feature || "General Edition"}
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {rec.description || "No description"}
            </div>
          </div>
        );
      }
    };

    const pdfCol: ColDef<MagazineRow> = {
      headerName: "PDF",
      field: "pdf_url",
      width: 96,
      cellRenderer: (p: ICellRendererParams<MagazineRow>) =>
        p.data?.pdf_url ? (
          <a
            href={p.data.pdf_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1 text-xs font-medium text-primary hover:bg-muted"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>PDF</span>
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )
    };

    const statusCol: ColDef<MagazineRow> = {
      headerName: "Status",
      field: "status",
      width: 126,
      cellRenderer: (p: ICellRendererParams<MagazineRow>) => {
        const s = p.data?.status;
        if (!s) return null;
        const st = STATUS_BADGE[s];
        return (
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${st.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${st.dot}`} aria-hidden="true" />
            <span>{st.label}</span>
          </span>
        );
      }
    };

    const publishedCol: ColDef<MagazineRow> = {
      headerName: "Published",
      field: "is_published",
      width: 215,
      cellRenderer: (p: ICellRendererParams<MagazineRow>) => {
        const rec = p.data;
        if (!rec) return null;
        if (!rec.is_published) {
          return (
            <div className="min-w-0 py-1">
              <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                <XCircle className="h-3 w-3 opacity-70" aria-hidden="true" />
                <span>Not Posted</span>
              </span>
              {rec.last_publish_error && (
                <div className="mt-0.5 truncate text-[11px] text-rose-600" title={rec.last_publish_error}>
                  {rec.last_publish_error}
                </div>
              )}
            </div>
          );
        }
        const liveUrl = rec.published_url ?? "";
        const shortUrl = liveUrl.replace(/^https?:\/\/(www\.)?/, "");
        return (
          <div className="min-w-0 py-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Published</span>
            </span>
            {liveUrl && (
              <a
                href={liveUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-primary hover:underline"
                title={liveUrl}
              >
                <span className="truncate">{shortUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
        );
      }
    };

    const actionsCol: ColDef<MagazineRow> = {
      headerName: "Action",
      width: 205,
      pinned: "right",
      sortable: false,
      filter: false,
      resizable: false,
      cellRenderer: (p: ICellRendererParams<MagazineRow>) => {
        const rec = p.data;
        if (!rec) return null;
        const canApproveOrRetry = rec.status === "pending" || (rec.status === "approved" && !rec.is_published);
        return (
          <div className="flex items-center gap-1.5">
            {canApproveOrRetry && (
              <button
                type="button"
                disabled={busyId === rec.id}
                onClick={() => handleApproveAndPost(rec.id)}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{rec.status === "approved" ? "Retry Post" : "Approve & Post"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveRecord(rec)}
              className="inline-flex items-center gap-1 rounded-xl border border-primary/40 bg-card px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
            >
              <span>Edit</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      }
    };

    return [titleCol, featureCol, pdfCol, statusCol, publishedCol, actionsCol];
  }, [busyId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Magazines</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Incoming magazines enter as Pending. Approve to immediately post them to Neighbourhood Voice.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 transition-opacity self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Magazine
        </button>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs shadow-sm">
          <span className="font-semibold tabular-nums">{selectedIds.length} magazine(s) selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBulkApproveAndPost}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700 transition-colors"
            >
              Approve &amp; Post to NV
            </button>
            <button
              type="button"
              onClick={handleBulkReject}
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-700 transition-colors"
            >
              Reject
            </button>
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
      )}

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
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Unified Card: Toolbar + AG Grid + Pagination */}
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
              placeholder="Search magazines..."
              className="h-9 w-full rounded-xl border bg-background/60 pl-9 pr-3 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border bg-background/60 px-2.5 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <select
                aria-label="Filter by approval status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-8 bg-transparent pr-1 text-xs font-medium text-foreground focus:outline-none"
              >
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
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
          </div>
        </div>

        <div
          className={`${dark ? "ag-theme-quartz-dark" : "ag-theme-quartz"} nv-data-grid w-full overflow-hidden`}
          style={{ height: "calc(100dvh - 330px)", minHeight: 420 }}
        >
          {isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading magazines...</div>
          ) : error ? (
            <div className="p-8 text-center text-sm text-rose-600">Failed to load magazines.</div>
          ) : (
            <AgGridReact<MagazineRow>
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
              overlayNoRowsTemplate="<span class='nv-empty-grid'>No magazines submitted yet.</span>"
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

      {/* Create Magazine Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
          onClick={(e) => e.target === e.currentTarget && setCreateOpen(false)}
        >
          <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl">
            <div className="relative flex shrink-0 flex-col items-center border-b px-14 py-5 text-center sm:py-6">
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">New Magazine</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Add an incoming magazine issue for approval and Neighbourhood Voice publishing
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="absolute right-4 top-4 rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:right-5 sm:top-5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              id="create-magazine-form"
              onSubmit={handleCreateSubmit}
              className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-6 sm:p-8"
            >
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Magazine Title *</span>
                  <input
                    required
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="e.g. Neighbourhood Voice — December 2026"
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Month *</span>
                  <select
                    value={cMonth}
                    onChange={(e) => setCMonth(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Year *</span>
                  <input
                    required
                    type="number"
                    min={2020}
                    max={2100}
                    value={cYear}
                    onChange={(e) => setCYear(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Edition Number</span>
                  <input
                    type="number"
                    min={1}
                    value={cEdition}
                    onChange={(e) => setCEdition(e.target.value)}
                    placeholder="e.g. 12"
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Lead Feature</span>
                  <input
                    value={cFeature}
                    onChange={(e) => setCFeature(e.target.value)}
                    placeholder="e.g. Summer Coastline & Local Makers"
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">PDF URL *</span>
                  <input
                    required
                    type="url"
                    value={cPdfUrl}
                    onChange={(e) => setCPdfUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Cover Image URL</span>
                  <input
                    type="url"
                    value={cCoverUrl}
                    onChange={(e) => setCCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Description</span>
                  <textarea
                    rows={3}
                    value={cDescription}
                    onChange={(e) => setCDescription(e.target.value)}
                    placeholder="Brief overview of this issue..."
                    className="w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Source URL</span>
                  <input
                    type="url"
                    value={cSourceUrl}
                    onChange={(e) => setCSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>
              </div>
            </form>

            <div className="flex shrink-0 items-center justify-end gap-3 border-t bg-card px-6 py-4 sm:px-8">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-11 rounded-xl border bg-card px-6 text-sm font-semibold hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-magazine-form"
                disabled={saving}
                className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                {saving ? "Adding..." : "Add Magazine"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Approve Magazine Modal */}
      {activeRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6"
          onClick={(e) => e.target === e.currentTarget && setActiveRecord(null)}
        >
          <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl">
            <div className="relative flex shrink-0 flex-col items-center border-b px-14 py-5 text-center sm:py-6">
              <h2 className="break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {activeRecord.title}
              </h2>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_BADGE[activeRecord.status].pill}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_BADGE[activeRecord.status].dot}`} />
                  {STATUS_BADGE[activeRecord.status].label}
                </span>
                {activeRecord.is_published && activeRecord.published_url ? (
                  <a
                    href={activeRecord.published_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:underline"
                  >
                    <span>Live on Neighbourhood Voice</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-xs text-muted-foreground">Not posted yet</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveRecord(null)}
                aria-label="Close modal"
                className="absolute right-4 top-4 rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:right-5 sm:top-5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              id="edit-magazine-form"
              onSubmit={handleSaveEdit}
              className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-6 sm:p-8"
            >
              {activeRecord.last_publish_error && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <strong>Publish error:</strong> {activeRecord.last_publish_error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Magazine Title *</span>
                  <input
                    required
                    value={eTitle}
                    onChange={(e) => setETitle(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Month *</span>
                  <select
                    value={eMonth}
                    onChange={(e) => setEMonth(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Year *</span>
                  <input
                    required
                    type="number"
                    min={2020}
                    max={2100}
                    value={eYear}
                    onChange={(e) => setEYear(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Edition Number</span>
                  <input
                    type="number"
                    min={1}
                    value={eEdition}
                    onChange={(e) => setEEdition(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Lead Feature</span>
                  <input
                    value={eFeature}
                    onChange={(e) => setEFeature(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">PDF URL *</span>
                  <input
                    required
                    type="url"
                    value={ePdfUrl}
                    onChange={(e) => setEPdfUrl(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Cover Image URL</span>
                  <input
                    type="url"
                    value={eCoverUrl}
                    onChange={(e) => setECoverUrl(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Description</span>
                  <textarea
                    rows={3}
                    value={eDescription}
                    onChange={(e) => setEDescription(e.target.value)}
                    className="w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Source URL</span>
                  <input
                    type="url"
                    value={eSourceUrl}
                    onChange={(e) => setESourceUrl(e.target.value)}
                    className="h-11 w-full rounded-xl border bg-background px-4 text-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="block space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Review Notes</span>
                  <textarea
                    rows={2}
                    value={eNotes}
                    onChange={(e) => setENotes(e.target.value)}
                    className="w-full rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed focus:border-primary focus:outline-none"
                  />
                </label>
              </div>
            </form>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-card px-6 py-4 sm:px-8">
              <div className="flex flex-wrap items-center gap-2">
                {(activeRecord.status === "pending" || (activeRecord.status === "approved" && !activeRecord.is_published)) && (
                  <button
                    type="button"
                    disabled={busyId === activeRecord.id}
                    onClick={() => handleApproveAndPost(activeRecord.id)}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Globe className="h-4 w-4" />
                    <span>{activeRecord.status === "approved" ? "Retry Post to NV" : "Approve & Post to NV"}</span>
                  </button>
                )}

                {activeRecord.status === "pending" && (
                  <button
                    type="button"
                    disabled={busyId === activeRecord.id}
                    onClick={() => handleReject(activeRecord.id)}
                    className="h-11 rounded-xl border border-rose-300 px-5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    Reject
                  </button>
                )}

                {activeRecord.status === "rejected" && (
                  <button
                    type="button"
                    disabled={busyId === activeRecord.id}
                    onClick={() => handleReopen(activeRecord.id)}
                    className="h-11 rounded-xl border px-5 text-sm font-semibold hover:bg-muted disabled:opacity-50"
                  >
                    Reopen as Pending
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveRecord(null)}
                  className="h-11 rounded-xl border bg-card px-5 text-sm font-semibold hover:bg-muted"
                >
                  Close
                </button>
                <button
                  type="submit"
                  form="edit-magazine-form"
                  disabled={saving}
                  className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

