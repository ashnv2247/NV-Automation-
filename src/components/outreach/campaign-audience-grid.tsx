"use client";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ColDef, ICellRendererParams, ModuleRegistry } from "ag-grid-community";
import { CheckCircle2, Search } from "lucide-react";
import { useThemeStore } from "@/components/providers/app-providers";

ModuleRegistry.registerModules([AllCommunityModule]);

export interface CampaignAudienceRecipient {
  recipient_id: string;
  recipient_type: "lead" | "contact" | string;
  business_id?: string | null;
  business_name?: string | null;
  contact_name?: string | null;
  email?: string | null;
  normalized_email?: string | null;
  exclusion_reason?: string | null;
}

interface CampaignAudienceGridProps {
  recipients: CampaignAudienceRecipient[];
  counts: Record<string, number>;
  total: number;
}

const EXCLUSION_STYLES: Record<string, { label: string; pill: string; dot: string }> = {
  eligible: {
    label: "Eligible",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    dot: "bg-emerald-500"
  },
  duplicate: {
    label: "Duplicate",
    pill: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700",
    dot: "bg-slate-400"
  },
  inactive: {
    label: "Inactive",
    pill: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    dot: "bg-amber-500"
  },
  suppressed: {
    label: "Suppressed",
    pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500"
  },
  missing_email: {
    label: "Missing Email",
    pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500"
  },
  invalid_email: {
    label: "Invalid Email",
    pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500"
  },
  not_subscribed: {
    label: "Not Subscribed",
    pill: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60",
    dot: "bg-violet-500"
  }
};

export function CampaignAudienceGrid({ recipients, counts, total }: CampaignAudienceGridProps) {
  const dark = useThemeStore((s) => s.dark);
  const [statusTab, setStatusTab] = useState<string>("all");
  const [quickFilter, setQuickFilter] = useState("");

  const tabs = useMemo(() => {
    const list: Array<{ key: string; label: string; count: number }> = [
      { key: "all", label: "All", count: total },
      { key: "eligible", label: "Eligible", count: counts.eligible ?? 0 }
    ];
    for (const [key, count] of Object.entries(counts)) {
      if (key !== "eligible" && count > 0) {
        const meta = EXCLUSION_STYLES[key];
        list.push({
          key,
          label: meta?.label ?? key.replaceAll("_", " "),
          count
        });
      }
    }
    return list;
  }, [counts, total]);

  const filteredRows = useMemo(() => {
    if (statusTab === "all") return recipients;
    if (statusTab === "eligible") return recipients.filter((r) => !r.exclusion_reason);
    return recipients.filter((r) => r.exclusion_reason === statusTab);
  }, [recipients, statusTab]);

  const colDefs = useMemo<ColDef<CampaignAudienceRecipient>[]>(() => {
    return [
      {
        headerName: "Recipient",
        minWidth: 210,
        flex: 1.5,
        valueGetter: (p) => [p.data?.contact_name, p.data?.business_name].filter(Boolean).join(" "),
        cellRenderer: (p: ICellRendererParams<CampaignAudienceRecipient>) => {
          const r = p.data;
          if (!r) return null;
          const primary = r.contact_name || r.business_name || "Unnamed recipient";
          const secondary = r.contact_name && r.business_name ? r.business_name : r.recipient_type === "contact" ? "CRM Contact" : "Outreach Lead";
          const initial = primary.slice(0, 1).toUpperCase();
          return (
            <div className="flex items-center gap-2.5 py-1 min-w-0">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brandSoft text-[11px] font-bold text-brandSoft-foreground">
                {initial}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-foreground">{primary}</div>
                <div className="truncate text-[11px] text-muted-foreground">{secondary}</div>
              </div>
            </div>
          );
        }
      },
      {
        headerName: "Email",
        field: "email",
        minWidth: 220,
        flex: 1.6,
        cellRenderer: (p: ICellRendererParams<CampaignAudienceRecipient>) => {
          const r = p.data;
          if (!r) return null;
          const isEligible = !r.exclusion_reason;
          return (
            <div className="min-w-0 py-1">
              <div className="truncate text-[13px] font-medium text-foreground">
                {r.email || <span className="text-muted-foreground italic">No email address</span>}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                {isEligible ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    Will receive campaign email
                  </span>
                ) : (
                  <span>Skipped ({EXCLUSION_STYLES[r.exclusion_reason!]?.label ?? r.exclusion_reason})</span>
                )}
              </div>
            </div>
          );
        }
      },
      {
        headerName: "Source",
        field: "recipient_type",
        width: 112,
        cellRenderer: (p: ICellRendererParams<CampaignAudienceRecipient>) => {
          const isContact = p.data?.recipient_type === "contact";
          return (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                isContact
                  ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60"
                  : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60"
              }`}
            >
              {isContact ? "Contact" : "Lead"}
            </span>
          );
        }
      },
      {
        headerName: "Send Status",
        field: "exclusion_reason",
        width: 145,
        cellRenderer: (p: ICellRendererParams<CampaignAudienceRecipient>) => {
          const key = p.data?.exclusion_reason || "eligible";
          const st = EXCLUSION_STYLES[key] ?? {
            label: key.replaceAll("_", " "),
            pill: "bg-slate-100 text-slate-700 border-slate-200",
            dot: "bg-slate-400"
          };
          return (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${st.pill}`}>
              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${st.dot}`} aria-hidden="true" />
              <span>{st.label}</span>
            </span>
          );
        }
      }
    ];
  }, []);

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      {/* Inventory-Demo-style Tabs + Quick Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-muted/20 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                statusTab === tab.key
                  ? "bg-card text-foreground shadow-xs border border-border/80"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" aria-hidden="true" />
          <input
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            placeholder="Filter audience by name or email..."
            aria-label="Filter campaign audience"
            className="h-8 w-full rounded-xl border bg-background pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Free AG Grid Community Table */}
      <div
        className={`${dark ? "ag-theme-quartz-dark" : "ag-theme-quartz"} nv-data-grid w-full`}
        style={{ height: 260 }}
      >
        <AgGridReact<CampaignAudienceRecipient>
          theme="legacy"
          rowData={filteredRows}
          columnDefs={colDefs}
          quickFilterText={quickFilter}
          rowHeight={56}
          headerHeight={40}
          pagination={true}
          paginationPageSize={10}
          paginationPageSizeSelector={[10, 25, 50]}
          defaultColDef={{ sortable: true, filter: true, resizable: true }}
          getRowId={(p) => `${p.data.recipient_type}-${p.data.recipient_id}-${p.data.exclusion_reason ?? "ok"}`}
          overlayNoRowsTemplate="<span class='nv-empty-grid'>No recipients match this filter.</span>"
        />
      </div>
    </div>
  );
}

export function CampaignAudienceDetailPanel({ campaignId }: { campaignId: string }) {
  const { data, isLoading, error } = useQuery<{
    counts: Record<string, number>;
    total: number;
    recipients: CampaignAudienceRecipient[];
  }>({
    queryKey: ["outreach", "audience", campaignId],
    queryFn: async () => {
      const res = await fetch(`/api/ops/outreach/campaign-audience?id=${campaignId}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to load audience");
      return json.data;
    }
  });

  return (
    <div className="h-full w-full overflow-y-auto bg-muted/25 px-6 py-4">
      {isLoading ? (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          Loading campaign audience (leads &amp; contacts)…
        </div>
      ) : error ? (
        <div className="flex h-full items-center justify-center text-xs text-destructive">
          {error instanceof Error ? error.message : "Failed to load audience"}
        </div>
      ) : data ? (
        <CampaignAudienceGrid recipients={data.recipients} counts={data.counts} total={data.total} />
      ) : null}
    </div>
  );
}
