"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  FileEdit,
  ImageOff,
  Layers,
  Mail,
  Megaphone,
  PenLine,
  Sparkles
} from "lucide-react";
import {
  SocialBanner,
  SocialErrorState,
  SocialPageHeader,
  SocialPanelHeading,
  formatSocialRelative,
  humanizeActivityAction
} from "@/components/hive/social-media/shared/social-ui";
import { getSocialEmployeeAssets, socialAssets } from "@/lib/hive/social-media-assets";
import {
  isSafeHttpsUrl,
  type DivBActivityLogRecord,
  type DivBEmployeeRecord,
  type DivBPostRecord
} from "@/types/division-b";

interface OverviewPayload {
  counts: {
    active_campaigns: number;
    plans_awaiting_review: number;
    posts_awaiting_review: number;
    newsletters_awaiting_review: number;
    revisions_requested: number;
    failed_executions: number;
  };
  employees: DivBEmployeeRecord[];
  recent_activity: DivBActivityLogRecord[];
}

interface PendingPayload {
  runs: Array<{
    id: string;
    campaign_id: string;
    campaign_name?: string;
    plan_version: number;
    status: string;
    coverage_start: string;
    coverage_end: string;
  }>;
  posts: DivBPostRecord[];
  newsletters: Array<{ id: string; subject: string | null; status: string }>;
  total_pending: number;
}

export default function SocialMediaOverviewPage() {
  const { data: overview, isLoading, error, refetch } = useQuery<OverviewPayload>({
    queryKey: ["social-media-overview"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load Social Media overview.");
      }
      return json.data;
    }
  });

  const { data: pending } = useQuery<PendingPayload>({
    queryKey: ["social-media-pending-overview"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/pending-reviews", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { runs: [], posts: [], newsletters: [], total_pending: 0 };
      }
      return json.data;
    },
    staleTime: 30_000
  });

  const counts = overview?.counts;
  const planCount = counts?.plans_awaiting_review ?? 0;
  const postCount = counts?.posts_awaiting_review ?? 0;
  const firstRun = pending?.runs?.[0] ?? null;
  const firstPost = pending?.posts?.[0] ?? null;
  const firstPostImg =
    firstPost?.media?.[0]?.url && isSafeHttpsUrl(firstPost.media[0].url) ? firstPost.media[0].url : null;

  const employees = overview?.employees ?? [];
  const recentActivity = (overview?.recent_activity ?? []).slice(0, 3);

  const workflowSteps = [
    {
      label: "Plan campaign",
      href: "/social-media/campaigns",
      icon: PenLine,
      active: planCount > 0 || (counts?.active_campaigns ?? 0) === 0
    },
    {
      label: "Create content",
      href: "/social-media/content-studio",
      icon: Layers,
      active: false
    },
    {
      label: "Review",
      href: "/social-media/content-studio?status=pending_review",
      icon: CheckCircle2,
      active: postCount > 0 && planCount === 0
    },
    {
      label: "Ready",
      href: "/social-media/calendar",
      icon: Sparkles,
      active: false
    }
  ];

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.overview} />

      <div className="space-y-6 px-6 py-5 sm:px-8">
        <SocialPageHeader
          eyebrow="Social Media"
          title="Social Media"
          description="Keep neighbourhood stories moving — review campaigns and content, and get what's next ready."
          right={
            <Link href="/division-b/campaigns/new" className="hive-btn-amber !min-h-[42px] !px-5">
              <FileEdit className="h-4 w-4" aria-hidden="true" />
              <span>New campaign</span>
            </Link>
          }
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load Social Media overview."}
            onRetry={() => void refetch()}
          />
        )}

        {/* Section A: Where your attention is needed */}
        <section aria-labelledby="attention-heading">
          <h2 id="attention-heading" className="hive-serif mb-3 text-[21px] font-bold tracking-[-0.015em] text-[#22251F]">
            Where your attention is needed
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Campaign plans to review */}
            <div className="overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
              <SocialPanelHeading
                title="Campaign plans to review"
                count={isLoading ? undefined : planCount}
                tone="draft"
                icon={<Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              />
              <div className="flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <div className="grid h-[64px] w-[96px] shrink-0 place-items-center overflow-hidden rounded-[3px] border border-[#D4CEBD] bg-[#E5DFCE] text-[#66685E] sm:h-[68px] sm:w-[112px]">
                    <img
                      src={socialAssets.empty.campaigns}
                      alt=""
                      aria-hidden="true"
                      className="h-12 w-12 object-contain opacity-90"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    {isLoading ? (
                      <div className="space-y-2">
                        <div className="h-4 w-full max-w-[160px] animate-pulse rounded bg-[#DDD7C5]" />
                        <div className="h-3 w-full max-w-[120px] animate-pulse rounded bg-[#DDD7C5]" />
                      </div>
                    ) : firstRun ? (
                      <>
                        <p className="hive-serif truncate text-[16px] font-bold text-[#22251F]">
                          {firstRun.campaign_name ?? "Campaign run"}
                        </p>
                        <p className="mt-0.5 text-[12.5px] text-[#66685E]">
                          Plan v{firstRun.plan_version} ready for human review
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="hive-serif text-[16px] font-bold text-[#22251F]">All caught up</p>
                        <p className="mt-0.5 text-[12.5px] text-[#66685E]">
                          No campaign plans waiting for review right now.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <Link
                  href={firstRun ? `/division-b/campaigns/${firstRun.campaign_id}/runs/${firstRun.id}` : "/social-media/campaigns"}
                  className="hive-btn-olive !min-h-[38px] !px-4 !text-[13px] shrink-0"
                >
                  <span>{firstRun ? "Review plan" : "View campaigns"}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Posts awaiting approval */}
            <div className="overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
              <SocialPanelHeading
                title="Posts awaiting approval"
                count={isLoading ? undefined : postCount}
                tone="awaiting"
                icon={<Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              />
              <div className="flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <div className="grid h-[64px] w-[96px] shrink-0 place-items-center overflow-hidden rounded-[3px] border border-[#D4CEBD] bg-[#E5DFCE] text-[#66685E] sm:h-[68px] sm:w-[112px]">
                    {firstPostImg ? (
                      <img src={firstPostImg} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <img
                        src={socialAssets.empty.studio}
                        alt=""
                        aria-hidden="true"
                        className="h-12 w-12 object-contain opacity-90"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {isLoading ? (
                      <div className="space-y-2">
                        <div className="h-4 w-full max-w-[160px] animate-pulse rounded bg-[#DDD7C5]" />
                        <div className="h-3 w-full max-w-[120px] animate-pulse rounded bg-[#DDD7C5]" />
                      </div>
                    ) : firstPost ? (
                      <>
                        <p className="hive-serif truncate text-[16px] font-bold text-[#22251F]">
                          {firstPost.title ?? firstPost.deliverable_key}
                        </p>
                        <p className="mt-0.5 text-[12.5px] text-[#66685E]">
                          {postCount} {postCount === 1 ? "post" : "posts"} awaiting approval
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="hive-serif text-[16px] font-bold text-[#22251F]">No posts waiting</p>
                        <p className="mt-0.5 text-[12.5px] text-[#66685E]">
                          Prepared social posts will appear here for approval.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <Link
                  href="/social-media/content-studio"
                  className="hive-btn-olive !min-h-[38px] !px-4 !text-[13px] shrink-0"
                >
                  <span>{firstPost ? "Review posts" : "Open studio"}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Section B & C: Workflow + AI Team */}
        <div className="grid gap-6 border-t border-[#C9C3B4] pt-5 lg:grid-cols-12">
          <section className="lg:col-span-7">
            <h3 className="hive-mono mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#4C4E45]">
              Workflow
            </h3>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {workflowSteps.map((step, idx) => {
                const Icon = step.icon;
                const clip =
                  idx === 0
                    ? "hive-chevron-first pl-3 pr-4"
                    : idx === workflowSteps.length - 1
                      ? "hive-chevron-last pl-5 pr-3"
                      : "hive-chevron pl-5 pr-4";
                return (
                  <Link
                    key={step.label}
                    href={step.href}
                    className={`${clip} flex min-h-[48px] items-center justify-center gap-2 border text-[12.5px] font-semibold transition ${
                      step.active
                        ? "border-[#CFA040] bg-[#EFB64D] text-[#221A0D]"
                        : "border-[#C9C3B4] bg-[#EFE9DA] text-[#2B2D26] hover:bg-[#E4DCC9]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{step.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="lg:border-l lg:border-[#C9C3B4] lg:pl-6 lg:col-span-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="hive-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#4C4E45]">
                AI Team
              </h3>
              <Link href="/social-media/ai-team" className="text-[11.5px] font-semibold text-[#405747] hover:underline">
                View team →
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              {(employees.length > 0
                ? employees
                : [
                    { id: "harper", name: "Harper", role: "Planning" },
                    { id: "lisa", name: "Lisa", role: "Production" },
                    { id: "olivia", name: "Olivia", role: "Newsletters" }
                  ]
              ).map((emp) => {
                const assets = getSocialEmployeeAssets(emp.name);
                return (
                  <Link
                    key={emp.id}
                    href="/social-media/ai-team"
                    className="group flex items-center gap-2.5"
                  >
                    {assets ? (
                      <img
                        src={assets.avatar}
                        alt={emp.name}
                        className="h-10 w-10 rounded-full border border-[#B9B29E] object-cover"
                      />
                    ) : (
                      <span className="grid h-10 w-10 place-items-center rounded-full bg-[#405747] text-xs font-bold text-[#F5F1E5]">
                        {emp.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <p className="hive-serif text-[14px] font-bold leading-tight text-[#22251F] group-hover:underline">
                        {emp.name}
                      </p>
                      <p className="hive-mono text-[9.5px] uppercase tracking-[0.1em] text-[#66685E]">
                        {emp.role.replace("Manager", "").replace("Campaign", "").trim() || emp.role}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* Section D & E: Department Tools + Recent Activity */}
        <div className="grid gap-6 border-t border-[#C9C3B4] pt-5 lg:grid-cols-12">
          <section className="lg:col-span-7">
            <h3 className="hive-mono mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#4C4E45]">
              Department tools
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { href: "/social-media/campaigns", label: "Campaigns", icon: Megaphone },
                { href: "/social-media/content-studio", label: "Content Studio", icon: Layers },
                { href: "/social-media/calendar", label: "Calendar", icon: Calendar },
                { href: "/social-media/newsletters", label: "Newsletters", icon: Mail }
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    className="group flex flex-col justify-between rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] p-3.5 transition hover:border-[#405747] hover:bg-[#FAF7F0]"
                  >
                    <Icon className="h-5 w-5 text-[#22251F]" aria-hidden="true" />
                    <div className="mt-3 flex items-center justify-between gap-1">
                      <span className="text-[13px] font-semibold text-[#22251F]">{tool.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#66685E] transition group-hover:translate-x-0.5" aria-hidden="true" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="lg:border-l lg:border-[#C9C3B4] lg:pl-6 lg:col-span-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="hive-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#4C4E45]">
                Recent activity
              </h3>
              <Link href="/social-media/activity" className="text-[11.5px] font-semibold text-[#405747] hover:underline">
                View all →
              </Link>
            </div>
            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-8 animate-pulse rounded bg-[#E0DAC8]" />
                ))}
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="flex items-center gap-3 rounded-[4px] border border-dashed border-[#C9C3B4] bg-[#F5F1E5]/60 px-3.5 py-4 text-xs text-[#66685E]">
                <ImageOff className="h-4 w-4 opacity-60" aria-hidden="true" />
                <span>No Social Media activity recorded yet.</span>
              </div>
            ) : (
              <div className="divide-y divide-[#D6D0BF]">
                {recentActivity.map((log) => (
                  <div key={log.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[12.5px]">
                    <span className="min-w-0 truncate text-[#22251F]">
                      {humanizeActivityAction(log.action, log.job_code)}
                    </span>
                    <span className="hive-mono shrink-0 text-[11px] text-[#66685E]">
                      {formatSocialRelative(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
