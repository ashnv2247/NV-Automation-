"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  FileText,
  ImageOff,
  Megaphone,
  RefreshCw,
  Share2
} from "lucide-react";
import { DispatchHomeHero } from "@/components/dispatch/layout/DispatchHomeHero";
import {
  DispatchEmptyState,
  DispatchErrorState,
  DispatchStatusLabel
} from "@/components/dispatch/shared/DispatchStates";
import {
  WorkflowPipeline,
  type WorkflowStageNode
} from "@/components/dispatch/workflow/WorkflowPipeline";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import {
  formatDispatchBannerDate,
  formatDispatchTime
} from "@/lib/hive/status-mapping";
import type {
  CanonicalContentType,
  UnifiedWorkflowStatus
} from "@/modules/canonical/workflow-contract";

interface TypeCounts {
  total: number;
  event: number;
  business: number;
  offer: number;
}

interface WorkflowSummaryPayload {
  operator: { name: string; role: string };
  schema_mode: "workflow_status" | "compatibility_adapter";
  total_records: number;
  by_type: Record<CanonicalContentType, number>;
  groups: Array<{
    key: string;
    label: string;
    totals: TypeCounts;
    states: Array<{
      value: UnifiedWorkflowStatus;
      label: string;
      counts: TypeCounts;
    }>;
  }>;
  recent_content: Array<{
    id: string;
    type: CanonicalContentType;
    title: string;
    suburb: string | null;
    workflow_status: UnifiedWorkflowStatus;
    responsible_agent: string;
    updated_at: string;
    href: string;
  }>;
  outreach_counts: {
    leads: number;
    contacts: number;
    campaigns: number;
    ready_campaigns: number;
  };
}

interface SocialSummaryPayload {
  counts?: {
    active_campaigns: number;
    plans_awaiting_review: number;
    posts_awaiting_review: number;
    newsletters_awaiting_review: number;
  };
}

function getGroupCount(data: WorkflowSummaryPayload | undefined, key: string): number | null {
  if (!data) return null;
  const g = data.groups.find((gr) => gr.key === key);
  return g ? g.totals.total : 0;
}

function getStateCount(data: WorkflowSummaryPayload | undefined, state: UnifiedWorkflowStatus): number | null {
  if (!data) return null;
  for (const g of data.groups) {
    const found = g.states.find((s) => s.value === state);
    if (found) return found.counts.total;
  }
  return 0;
}

export default function DashboardPage() {
  const queryKeys = useMemo(() => [["workflow-summary"]], []);
  const syncState = useWorkflowRealtime(queryKeys, 30_000);

  const { data, isLoading, error, refetch, isFetching } = useQuery<WorkflowSummaryPayload>({
    queryKey: ["workflow-summary"],
    queryFn: async () => {
      const res = await fetch("/api/ops/workflow/summary", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load workflow overview.");
      }
      return json.data;
    }
  });

  const { data: socialData } = useQuery<SocialSummaryPayload>({
    queryKey: ["divb-overview-home"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/overview", { cache: "no-store" });
      if (!res.ok) return {};
      const json = await res.json();
      return json.success ? json.data : {};
    },
    retry: false,
    staleTime: 60_000
  });

  const researchCount = data ? getStateCount(data, "pending_screening") : null;
  const screeningCount = data ? getStateCount(data, "screening") : null;
  const preparationCount = data ? getGroupCount(data, "preparation") : null;
  const qaCount = data ? getGroupCount(data, "quality_assurance") : null;
  const humanReviewCount = data ? getStateCount(data, "pending_human_review") : null;
  const publishedCount = data ? getStateCount(data, "published") : null;

  const pipelineStages: WorkflowStageNode[] = [
    {
      key: "research",
      label: "Research",
      count: researchCount,
      href: "/website-content?stage=research",
      tooltip: "Newly researched records awaiting screening."
    },
    {
      key: "screening",
      label: "Screening",
      count: screeningCount,
      href: "/website-content?stage=screening",
      tooltip: "Records being screened for local relevance and duplicates."
    },
    {
      key: "preparation",
      label: "Preparation",
      count: preparationCount,
      href: "/website-content?stage=preparation",
      tooltip: "Records being drafted, formatted, or revised."
    },
    {
      key: "qa",
      label: "Quality check",
      count: qaCount,
      href: "/website-content?stage=qa",
      tooltip: "Independent automated QA verification."
    },
    {
      key: "human_review",
      label: "Human review",
      count: humanReviewCount,
      href: "/human-review",
      active: (humanReviewCount ?? 0) > 0,
      tooltip: "QA-passed items awaiting your approval."
    },
    {
      key: "published",
      label: "Published",
      count: publishedCount,
      href: "/website-content?stage=published",
      tooltip: "Confirmed live on Neighbourhood Voice."
    }
  ];

  const socialPending =
    socialData?.counts
      ? socialData.counts.plans_awaiting_review +
        socialData.counts.posts_awaiting_review +
        socialData.counts.newsletters_awaiting_review
      : null;

  const { data: latestMedia } = useQuery<Array<{
    id: string;
    type: CanonicalContentType;
    title: string;
    summary: string;
    imageUrl: string | null;
    workflow_status: UnifiedWorkflowStatus;
    updated_at: string;
    href: string;
  }>>({
    queryKey: ["home-latest-dispatches"],
    queryFn: async () => {
      const [evRes, bizRes] = await Promise.all([
        fetch("/api/ops/canonical?type=event&page_size=4", { cache: "no-store" }),
        fetch("/api/ops/canonical?type=business&page_size=4", { cache: "no-store" })
      ]);
      const [ev, biz] = await Promise.all([evRes.json(), bizRes.json()]);
      const rows = [
        ...((ev.success ? ev.data.items : []) as Array<Record<string, unknown>>).map((r) => ({
          id: String(r.id),
          type: "event" as const,
          title: String(r.title ?? "Untitled"),
          summary: String(r.short_description ?? r.description ?? r.suburb ?? "Community event update."),
          imageUrl: (r.stored_image_url as string | null) || (r.image_url as string | null) || null,
          workflow_status: String(r.workflow_status ?? r.status) as UnifiedWorkflowStatus,
          updated_at: String(r.updated_at),
          href: `/events/${String(r.id)}`
        })),
        ...((biz.success ? biz.data.items : []) as Array<Record<string, unknown>>).map((r) => ({
          id: String(r.id),
          type: "business" as const,
          title: String(r.business_name ?? "Untitled"),
          summary: String(r.short_description ?? r.description ?? r.suburb ?? "Local business listing."),
          imageUrl: (r.stored_image_url as string | null) || (r.image_url as string | null) || null,
          workflow_status: String(r.workflow_status ?? r.status) as UnifiedWorkflowStatus,
          updated_at: String(r.updated_at),
          href: `/businesses/${String(r.id)}`
        }))
      ];
      return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 3);
    },
    staleTime: 30_000
  });

  const dispatches = latestMedia && latestMedia.length > 0
    ? latestMedia
    : (data?.recent_content ?? []).slice(0, 3).map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        summary: [item.type, item.suburb].filter(Boolean).join(" · "),
        imageUrl: null as string | null,
        workflow_status: item.workflow_status,
        updated_at: item.updated_at,
        href: item.href
      }));

  const { data: reviewBatchSummary } = useQuery<{
    metrics?: { items_awaiting_review?: number };
  }>({
    queryKey: ["human-review-batches"],
    queryFn: async () => {
      const res = await fetch("/api/ops/human-review/batches", { cache: "no-store" });
      const json = await res.json();
      return json.success ? json.data : {};
    },
    staleTime: 30_000
  });

  const inboxBatchCount = reviewBatchSummary?.metrics?.items_awaiting_review ?? null;

  const heroSubtitle = isLoading
    ? "Checking the latest editorial queue..."
    : error
      ? "Workflow counts are temporarily unavailable."
      : humanReviewCount === 0
        ? "All clear — no website items are waiting for your review."
        : `${humanReviewCount} ${humanReviewCount === 1 ? "item is" : "items are"} waiting for your review.`;

  const heroScopeNote =
    !isLoading && !error
      ? socialPending && socialPending > 0
        ? `Plus ${socialPending} Social Media ${socialPending === 1 ? "item" : "items"} in Review inbox`
        : inboxBatchCount !== null && humanReviewCount !== null && inboxBatchCount > humanReviewCount
          ? `${inboxBatchCount} total open in Review inbox batches`
          : null
      : null;

  return (
    <div className="min-h-full">
      <DispatchHomeHero
        eyebrow={formatDispatchBannerDate()}
        title="The dispatch room."
        description={heroSubtitle}
        actions={
          <Link href="/human-review" className="hive-btn-amber !min-h-[42px] !px-5 !text-[14px] shadow-[0_2px_6px_rgba(0,0,0,0.28)] active:translate-y-px">
            <span>Review content</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
        meta={
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#C8C2B2]/80">
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              title="Refresh live counts"
              className="hive-mono inline-flex items-center gap-1.5 uppercase tracking-[0.12em] transition hover:text-[#F5F0E5] disabled:opacity-60"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  syncState === "live" ? "bg-[#8BA870]" : "bg-[#E9B347]"
                }`}
                aria-hidden="true"
              />
              <span>{syncState === "live" ? "Live" : "Sync"}</span>
              <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
            </button>
            {heroScopeNote && (
              <>
                <span aria-hidden="true" className="text-white/25">|</span>
                <span className="hive-mono uppercase tracking-[0.06em] text-[#E6DEC9]/75">
                  {heroScopeNote}
                </span>
              </>
            )}
          </div>
        }
      />

      {error && (
        <div className="px-6 pt-5 sm:px-8">
          <DispatchErrorState
            message={error instanceof Error ? error.message : "Could not load workflow summary."}
            onRetry={() => void refetch()}
          />
        </div>
      )}

      {/* Website Publishing Workflow */}
      <section className="border-b border-[var(--hive-rule)] px-6 py-4 sm:px-8">
        <div className="mb-3 flex items-center gap-4">
          <h2 className="hive-serif shrink-0 text-[clamp(19px,1.45vw,22.5px)] font-bold tracking-[-0.02em] text-[var(--hive-text)]">
            Website publishing workflow
          </h2>
          <span className="h-px flex-1 bg-[var(--hive-rule)]" aria-hidden="true" />
        </div>
        <WorkflowPipeline stages={pipelineStages} variant="plates" loading={isLoading} />
      </section>

      {/* Workspaces & Latest Dispatches */}
      <div className="grid gap-0 lg:grid-cols-[48%_52%]">
        {/* Workspaces */}
        <section className="border-b border-[var(--hive-rule)] px-6 py-5 sm:px-8 lg:border-b-0 lg:border-r">
          <div className="mb-2 flex items-center gap-4">
            <h2 className="hive-serif shrink-0 text-[clamp(19px,1.4vw,22px)] font-bold tracking-[-0.02em] text-[var(--hive-text)]">
              Workspaces
            </h2>
            <span className="h-px flex-1 bg-[var(--hive-rule)]" aria-hidden="true" />
          </div>

          <div className="divide-y divide-[var(--hive-rule-soft)]">
            <Link
              href="/website-content"
              className="group flex items-center gap-4 px-1 py-3.5 transition hover:bg-[var(--hive-paper-light)]/60"
            >
              <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[5px] border border-[#3B4732] bg-[var(--hive-olive)] text-[#F5F0E5] transition group-hover:bg-[var(--hive-olive-hover)]">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold leading-snug text-[var(--hive-text)]">
                  Website &amp; Content
                </p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--hive-muted)]">
                  Plan, create and publish neighbourhood stories to your website.
                </p>
                <p className="hive-mono mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--hive-muted)]">
                  <span>{preparationCount ?? "—"} in production</span>
                  <span className="text-[var(--hive-rule)]" aria-hidden="true">|</span>
                  <span>{humanReviewCount ?? "—"} in review</span>
                  <span className="text-[var(--hive-rule)]" aria-hidden="true">|</span>
                  <span>{publishedCount ?? "—"} published</span>
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--hive-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--hive-text)]" aria-hidden="true" />
            </Link>

            <Link
              href="/social-media"
              className="group flex items-center gap-4 px-1 py-3.5 transition hover:bg-[var(--hive-paper-light)]/60"
            >
              <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[5px] border border-[#3B4732] bg-[var(--hive-olive)] text-[#F5F0E5] transition group-hover:bg-[var(--hive-olive-hover)]">
                <Share2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold leading-snug text-[var(--hive-text)]">
                  Social Media
                </p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--hive-muted)]">
                  Turn local stories into platform-ready posts for your community.
                </p>
                <p className="hive-mono mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--hive-muted)]">
                  {socialData?.counts ? (
                    <>
                      <span>{socialData.counts.active_campaigns} active campaigns</span>
                      <span className="text-[var(--hive-rule)]" aria-hidden="true">|</span>
                      <span>{socialPending ?? 0} awaiting review</span>
                    </>
                  ) : (
                    <span>Division B workspace ready</span>
                  )}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--hive-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--hive-text)]" aria-hidden="true" />
            </Link>

            <Link
              href="/outreach"
              className="group flex items-center gap-4 px-1 py-3.5 transition hover:bg-[var(--hive-paper-light)]/60"
            >
              <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[5px] border border-[#3B4732] bg-[var(--hive-olive)] text-[#F5F0E5] transition group-hover:bg-[var(--hive-olive-hover)]">
                <Megaphone className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold leading-snug text-[var(--hive-text)]">
                  Outreach
                </p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--hive-muted)]">
                  Find sources, pitch stories and build local partnerships.
                </p>
                <p className="hive-mono mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--hive-muted)]">
                  {data ? (
                    <>
                      <span>{data.outreach_counts.leads} leads</span>
                      <span className="text-[var(--hive-rule)]" aria-hidden="true">|</span>
                      <span>{data.outreach_counts.contacts} contacts</span>
                      <span className="text-[var(--hive-rule)]" aria-hidden="true">|</span>
                      <span>{data.outreach_counts.campaigns} campaigns</span>
                    </>
                  ) : (
                    <span>—</span>
                  )}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--hive-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--hive-text)]" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Latest Dispatches */}
        <section className="px-6 py-5 sm:px-8">
          <div className="mb-2 flex items-center gap-4">
            <h2 className="hive-serif shrink-0 text-[clamp(19px,1.4vw,22px)] font-bold tracking-[-0.02em] text-[var(--hive-text)]">
              Latest dispatches
            </h2>
            <span className="h-px flex-1 bg-[var(--hive-rule)]" aria-hidden="true" />
          </div>

          {isLoading ? (
            <div className="space-y-4 pt-1" aria-busy="true" aria-label="Loading latest dispatches">
              {[0, 1].map((i) => (
                <div key={i} className="flex items-start gap-4 py-2">
                  <div className="aspect-[1.8] w-[clamp(132px,12vw,184px)] shrink-0 animate-pulse rounded-[3px] bg-[var(--hive-paper-deep)]" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--hive-paper-deep)]" />
                    <div className="h-3 w-full animate-pulse rounded bg-[var(--hive-paper-deep)]" />
                    <div className="h-5 w-36 animate-pulse rounded bg-[var(--hive-paper-deep)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : dispatches.length === 0 ? (
            <DispatchEmptyState
              showTray
              title="No recent dispatches yet."
              description="Once events, businesses, or offers are updated, the latest activity appears here."
            />
          ) : (
            <div className="divide-y divide-[var(--hive-rule-soft)]">
              {dispatches.slice(0, 2).map((item) => (
                <Link
                  key={`${item.type}-${item.id}`}
                  href={item.href}
                  className="group flex items-start gap-4 px-1 py-4 transition hover:bg-[var(--hive-paper-light)]/60"
                >
                  <div className="grid aspect-[1.8] w-[clamp(128px,11.5vw,188px)] shrink-0 place-items-center overflow-hidden rounded-[3px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-deep)] text-[var(--hive-muted)]">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="h-full w-full object-cover transition duration-200 group-hover:brightness-105"
                        loading="lazy"
                      />
                    ) : (
                      <ImageOff className="h-5 w-5 opacity-45" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="hive-serif line-clamp-2 text-[clamp(15.5px,1.2vw,18px)] font-bold leading-[1.25] text-[var(--hive-text)] group-hover:underline">
                      {item.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.4] text-[var(--hive-muted)]">
                      {item.summary}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                      <DispatchStatusLabel status={item.workflow_status} />
                      <span className="text-[var(--hive-rule)]" aria-hidden="true">|</span>
                      <span className="hive-mono text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--hive-muted)]">
                        {formatDispatchTime(item.updated_at)}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="mt-4 h-4 w-4 shrink-0 text-[var(--hive-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--hive-text)]" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
