"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Bot, Building2, Calendar, CheckCircle2, Globe, Tag } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

interface DashboardData {
  summary: {
    events: { total: number; submitted: number; approved: number; changes_requested: number };
    businesses: { total: number; submitted: number; approved: number; changes_requested: number };
    offers: { total: number; submitted: number; approved: number; changes_requested: number };
    pending_reviews: number;
    eligible_publication_jobs: number;
    blocked_publication_jobs: number;
    published_records: number;
    failed_publication_jobs: number;
  };
  recent_submissions: Array<{
    item: { id: string; content_type: string; review_status: string; updated_at: string };
    title: string;
  }>;
  recent_publications: Array<{
    job: { id: string; status: string; operation_type: string; blocked_reason: string | null };
    title: string;
    content_type: string;
  }>;
  agents: Array<{
    id: string;
    agent_code: string;
    name: string;
    workflow_code: string;
    status: string;
    last_activity_at: string | null;
  }>;
  expiring_offers: Array<{ item: { id: string }; title: string }>;
  upcoming_events: Array<{ item: { id: string }; title: string }>;
}

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery<DashboardData>({
    queryKey: ["ops-dashboard"],
    queryFn: async () => {
      const res = await fetch("/api/ops/dashboard");
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to load dashboard");
      return json.data;
    }
  });

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading operational metrics...</div>;
  }

  if (error || !data) {
    return <div className="p-6 text-sm text-rose-600">Failed to load dashboard data.</div>;
  }

  const { summary } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Operations Overview</h1>
          <p className="text-sm text-muted-foreground">
            Centralized visibility across W01 research submissions and W04B website publishing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/reviews"
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
          >
            <span>Open Review Queue ({summary.pending_reviews})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pending Human Reviews</span>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-semibold">{summary.pending_reviews}</p>
          <p className="mt-1 text-xs text-muted-foreground">Submitted &amp; under review</p>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Eligible Publication Jobs</span>
            <Globe className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold">{summary.eligible_publication_jobs}</p>
          <p className="mt-1 text-xs text-muted-foreground">Ready for MUSE-W04B claim</p>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Published Records</span>
            <Globe className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold">{summary.published_records}</p>
          <p className="mt-1 text-xs text-muted-foreground">Active external mappings</p>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Failed / Blocked</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold">
            {summary.failed_publication_jobs} / {summary.blocked_publication_jobs}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Failed jobs / Dependency-blocked</p>
        </div>
      </div>

      {/* Content Type Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Events", icon: Calendar, stats: summary.events, href: "/events" },
          { label: "Business Profiles", icon: Building2, stats: summary.businesses, href: "/businesses" },
          { label: "Business Offers", icon: Tag, stats: summary.offers, href: "/offers" }
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="rounded-lg border bg-card p-4 hover:border-primary/50 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{card.label}</span>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-2 text-2xl font-semibold">{card.stats.total}</p>
              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                <span>{card.stats.submitted} pending</span>
                <span>{card.stats.approved} approved</span>
                <span>{card.stats.changes_requested} revisions</span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Agent Activity & Recent Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Registered Muse Agents</h2>
            <Link href="/agents" className="text-xs text-primary hover:underline">
              Manage agents
            </Link>
          </div>
          <div className="divide-y">
            {data.agents.map((agent) => (
              <div key={agent.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Bot className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <Link href={`/agents/${agent.id}`} className="text-sm font-medium hover:underline">
                      {agent.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {agent.agent_code} • Workflow {agent.workflow_code}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <StatusBadge status={agent.status} />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Last activity: {agent.last_activity_at ? new Date(agent.last_activity_at).toLocaleString() : "Never"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Submissions</h2>
            <Link href="/reviews" className="text-xs text-primary hover:underline">
              Review queue
            </Link>
          </div>
          <div className="divide-y">
            {data.recent_submissions.map((entry) => {
              const base = entry.item.content_type === "business" ? "businesses" : `${entry.item.content_type}s`;
              return (
                <div key={entry.item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/${base}/${entry.item.id}`} className="text-sm font-medium hover:underline truncate block">
                      {entry.title}
                    </Link>
                    <p className="text-xs text-muted-foreground capitalize">{entry.item.content_type}</p>
                  </div>
                  <StatusBadge status={entry.item.review_status} />
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Publications & Expiring/Upcoming */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Publication Tasks</h2>
            <Link href="/publishing" className="text-xs text-primary hover:underline">
              Open publishing
            </Link>
          </div>
          <div className="divide-y">
            {data.recent_publications.map((pub) => (
              <div key={pub.job.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/publishing/${pub.job.id}`} className="text-sm font-medium hover:underline truncate block">
                    {pub.title}
                  </Link>
                  <p className="text-xs text-muted-foreground capitalize">
                    {pub.content_type} • {pub.job.operation_type}
                    {pub.job.blocked_reason ? ` • Blocked` : ""}
                  </p>
                </div>
                <StatusBadge status={pub.job.status} />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border bg-card p-4 space-y-3">
          <h2 className="text-sm font-semibold">Upcoming Events &amp; Expiring Offers</h2>
          <div className="space-y-2 text-xs">
            {data.upcoming_events.map((e) => (
              <div key={e.item.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                <span className="font-medium truncate">{e.title}</span>
                <Link href={`/events/${e.item.id}`} className="text-primary hover:underline shrink-0 ml-2">
                  View event
                </Link>
              </div>
            ))}
            {data.expiring_offers.map((o) => (
              <div key={o.item.id} className="flex items-center justify-between rounded-md border border-amber-200 dark:border-amber-900 px-3 py-2">
                <span className="font-medium truncate">{o.title} (Expiring soon)</span>
                <Link href={`/offers/${o.item.id}`} className="text-primary hover:underline shrink-0 ml-2">
                  View offer
                </Link>
              </div>
            ))}
            {data.upcoming_events.length === 0 && data.expiring_offers.length === 0 && (
              <p className="text-muted-foreground">No upcoming events or expiring offers.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
