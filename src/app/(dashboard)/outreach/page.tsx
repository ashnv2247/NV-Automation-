"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, Mail, Plus, UserRoundSearch } from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  DispatchEmptyState,
  DispatchErrorState
} from "@/components/dispatch/shared/DispatchStates";
import { hiveHeaders } from "@/lib/hive/assets";
import { formatDispatchTime } from "@/lib/hive/status-mapping";

interface LeadRow {
  id: string;
  business_name: string;
  category?: string | null;
  suburb?: string | null;
  lead_status: string;
  updated_at: string;
}

const PIPELINE_COLS = [
  {
    key: "new",
    label: "New contacts",
    headerCls: "bg-[#C7D0BB] text-[#223326]",
    statuses: ["new", "researching"]
  },
  {
    key: "in_touch",
    label: "Getting in touch",
    headerCls: "bg-[var(--hive-amber)]/80 text-[#1D170E]",
    statuses: ["qualified", "contacted"]
  },
  {
    key: "conversation",
    label: "Conversation",
    headerCls: "bg-[#C7D0BB] text-[#223326]",
    statuses: ["interested"]
  },
  {
    key: "follow_up",
    label: "Converted / Closed",
    headerCls: "bg-[var(--hive-olive)] text-[#F6F0E5]",
    statuses: ["converted", "not_interested"]
  }
] as const;

export default function OutreachHubPage() {
  const { data: leadsData, isLoading, error, refetch } = useQuery<{ items: LeadRow[]; total: number }>({
    queryKey: ["outreach-hub-leads"],
    queryFn: async () => {
      const res = await fetch("/api/ops/outreach/leads?page_size=100", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Could not load outreach leads.");
      }
      return json.data;
    }
  });

  const leads = leadsData?.items ?? [];

  const buckets = PIPELINE_COLS.map((col) => ({
    ...col,
    rows: leads.filter((l) => (col.statuses as readonly string[]).includes(l.lead_status))
  }));

  return (
    <div className="min-h-full">
      <DispatchHeader variant="compact" image={hiveHeaders.outreach} backgroundPosition="center right" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        {/* Heading Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hive-rule)] pb-5">
          <div>
            <p className="hive-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--hive-muted)]">
              Outreach · Division C
            </p>
            <h1 className="hive-serif mt-1 text-[30px] font-bold leading-tight tracking-[-0.02em]">
              Build and nurture local relationships.
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="hive-mono flex items-center gap-4 text-[11px] text-[var(--hive-muted)]">
              {buckets.map((b, i) => (
                <div key={b.key} className={i > 0 ? "border-l border-[var(--hive-rule-soft)] pl-4" : ""}>
                  <strong className="block text-xl font-bold text-[var(--hive-text)]">
                    {leadsData ? b.rows.length : "—"}
                  </strong>
                  <span>{b.label.split(" ")[0]}</span>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Link href="/contacts" className="hive-btn-paper !min-h-[38px] !px-3.5 !text-xs">
                <Plus className="h-3.5 w-3.5" /> Contacts
              </Link>
              <Link href="/leads" className="hive-btn-olive !min-h-[38px] !px-3.5 !text-xs">
                <UserRoundSearch className="h-3.5 w-3.5" /> Manage leads
              </Link>
            </div>
          </div>
        </div>

        {/* Division C Submodules Bar */}
        <nav aria-label="Outreach tools" className="flex flex-wrap gap-2">
          {[
            { href: "/leads", label: "Leads" },
            { href: "/contacts", label: "Contacts" },
            { href: "/outreach/segments", label: "Segments" },
            { href: "/outreach/templates", label: "Templates" },
            { href: "/outreach/campaigns", label: "Campaigns" },
            { href: "/outreach/suppressions", label: "Suppressions" }
          ].map((item) => (
            <Link key={item.href} href={item.href} className="hive-btn-paper !min-h-[34px] !px-3 !text-xs">
              {item.label}
            </Link>
          ))}
        </nav>

        {error && (
          <DispatchErrorState
            message={error instanceof Error ? error.message : "Could not load outreach pipeline."}
            onRetry={() => void refetch()}
          />
        )}

        {/* 4-Column Pipeline */}
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="hive-card h-56 animate-pulse" />
            ))}
          </div>
        ) : leads.length === 0 ? (
          <DispatchEmptyState
            showTray
            title="No outreach leads recorded yet"
            description="Open Leads to add local businesses you want Theo and Ollie to follow up with."
            action={
              <Link href="/leads" className="hive-btn-olive">
                Open Leads <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {buckets.map((col) => (
              <div key={col.key} className="hive-card overflow-hidden">
                <div className={`flex items-center justify-between px-3 py-2 text-[11px] font-bold uppercase tracking-wider ${col.headerCls}`}>
                  <span>{col.label}</span>
                  <span className="hive-mono">{col.rows.length}</span>
                </div>
                <div className="divide-y divide-[var(--hive-rule-soft)]">
                  {col.rows.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-[var(--hive-muted)]">None in stage</p>
                  ) : (
                    col.rows.slice(0, 6).map((lead) => (
                      <Link
                        key={lead.id}
                        href="/leads"
                        className="flex items-center gap-3 px-3 py-3 transition hover:bg-[#EDE6D8]"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-paper-deep)] text-[var(--hive-muted)]">
                          <Building2 className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[var(--hive-text)]">
                            {lead.business_name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--hive-muted)]">
                            {[lead.category, lead.suburb].filter(Boolean).join(" · ") || "Local lead"}
                          </p>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Split: Follow-ups & Team Attribution */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="hive-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--hive-rule-soft)] pb-2">
              <p className="hive-mono text-[11px] font-bold uppercase tracking-wider text-[var(--hive-muted)]">
                Recent lead updates
              </p>
              <Link href="/leads" className="text-xs font-semibold text-[var(--hive-olive)] hover:underline">
                View all
              </Link>
            </div>
            {leads.slice(0, 4).map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-semibold">{l.business_name}</span>
                <span className="hive-mono text-[var(--hive-muted)]">
                  {l.lead_status.replaceAll("_", " ")} · {formatDispatchTime(l.updated_at)}
                </span>
              </div>
            ))}
            {leads.length === 0 && (
              <p className="text-xs text-[var(--hive-muted)]">No follow-ups recorded yet.</p>
            )}
          </section>

          <section className="hive-card p-5 space-y-3">
            <p className="hive-mono border-b border-[var(--hive-rule-soft)] pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--hive-muted)]">
              Outreach team (Division C)
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-start gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-olive)] font-bold text-[#F6F0E5]">
                  T
                </span>
                <div>
                  <p className="font-bold text-[var(--hive-text)]">Theo</p>
                  <p className="text-[var(--hive-muted)]">Lead generation &amp; initial outreach</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-olive)] font-bold text-[#F6F0E5]">
                  O
                </span>
                <div>
                  <p className="font-bold text-[var(--hive-text)]">Ollie</p>
                  <p className="text-[var(--hive-muted)]">Relationship management &amp; follow-ups</p>
                </div>
              </div>
            </div>
            <p className="flex items-center gap-1.5 border-t border-[var(--hive-rule-soft)] pt-2.5 text-[11px] text-[var(--hive-muted)]">
              <Mail className="h-3.5 w-3.5" /> External email sending stays isolated from UI testing.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
