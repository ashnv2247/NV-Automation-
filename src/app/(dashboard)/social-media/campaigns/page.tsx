"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, CheckSquare, FileEdit, Square, User } from "lucide-react";
import {
  PlatformIcon,
  SocialBanner,
  SocialEmptyState,
  SocialErrorState,
  SocialPageHeader,
  SocialPanelHeading,
  SocialStatusPill
} from "@/components/hive/social-media/shared/social-ui";
import { socialAssets } from "@/lib/hive/social-media-assets";
import { isSydneyToday } from "@/lib/hive/status-mapping";
import {
  countRequestedDeliverables,
  formatSydneyDate,
  type DivBCampaignRecord
} from "@/types/division-b";

export default function SocialMediaCampaignsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [todayOnly, setTodayOnly] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<{ campaigns: DivBCampaignRecord[] }>({
    queryKey: ["social-media-campaigns"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/campaigns", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load campaigns.");
      }
      return json.data;
    }
  });

  const campaigns = (data?.campaigns ?? []).filter((c) => !todayOnly || isSydneyToday(c.created_at) || isSydneyToday(c.updated_at));
  const draftGroup = campaigns.filter((c) => c.status === "draft");
  const pausedGroup = campaigns.filter((c) => c.status === "paused");
  const activeGroup = campaigns.filter((c) => c.status === "active");

  const selectedCampaign =
    campaigns.find((c) => c.id === selectedId) ?? campaigns[0] ?? null;

  const groups: Array<{
    key: string;
    title: string;
    tone: "draft" | "awaiting" | "approved";
    rows: DivBCampaignRecord[];
  }> = [
    { key: "draft", title: "Draft", tone: "draft", rows: draftGroup },
    { key: "paused", title: "Paused / Needs Attention", tone: "awaiting", rows: pausedGroup },
    { key: "active", title: "Active", tone: "approved", rows: activeGroup }
  ];

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.campaigns} />

      <div className="space-y-5 px-6 py-5 sm:px-8">
        <SocialPageHeader
          eyebrow="Social Media"
          title="Campaigns"
          right={
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-pressed={todayOnly}
                onClick={() => setTodayOnly((v) => !v)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-[4px] border px-3 text-[12.5px] font-semibold transition ${
                  todayOnly
                    ? "border-[#405747] bg-[#405747] text-[#F5F1E5]"
                    : "border-[#C9C3B4] bg-[#F5F1E5] text-[#22251F] hover:bg-[#EAE3D2]"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Today only</span>
              </button>
              <Link href="/division-b/campaigns/new" className="hive-btn-amber !min-h-[40px] !px-4">
                <FileEdit className="h-4 w-4" aria-hidden="true" />
                <span>New campaign</span>
              </Link>
            </div>
          }
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load campaigns."}
            onRetry={() => void refetch()}
          />
        )}

        {isLoading ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              {[0, 1].map((i) => (
                <div key={i} className="h-32 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]" />
              ))}
            </div>
            <div className="h-72 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] lg:col-span-4" />
          </div>
        ) : campaigns.length === 0 ? (
          <SocialEmptyState
            image={socialAssets.empty.campaigns}
            title="No campaigns yet"
            description="Create your first campaign to get started. Harper will prepare a content plan once a campaign run is initiated."
            action={
              <Link href="/division-b/campaigns/new" className="hive-btn-amber">
                <FileEdit className="h-4 w-4" aria-hidden="true" />
                <span>New campaign</span>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left 70%: Grouped Campaign List */}
            <div className="space-y-4 lg:col-span-8">
              {groups.map((group) => (
                <section
                  key={group.key}
                  className="overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]"
                >
                  <SocialPanelHeading title={group.title} count={group.rows.length} tone={group.tone} />
                  {group.rows.length === 0 ? (
                    <p className="px-4 py-4 text-[12.5px] text-[#66685E]">
                      No campaigns in this group.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#D6D0BF]">
                      {group.rows.map((camp) => {
                        const pieces = countRequestedDeliverables(camp.campaign_type, camp.requirements);
                        const owner = camp.campaign_type === "newsletter" ? "Olivia" : "Harper";
                        const isSelected = selectedCampaign?.id === camp.id;
                        return (
                          <div
                            key={camp.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedId(camp.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedId(camp.id);
                              }
                            }}
                            className={`flex flex-wrap items-center gap-4 px-4 py-3.5 transition ${
                              isSelected ? "bg-[#E6E0CE]" : "hover:bg-[#EFEADF]"
                            }`}
                          >
                            <div className="grid h-[70px] w-[112px] shrink-0 place-items-center overflow-hidden rounded-[3px] border border-[#D4CEBD] bg-[#E5DFCE]">
                              <img
                                src={socialAssets.empty.campaigns}
                                alt=""
                                aria-hidden="true"
                                className="h-12 w-12 object-contain opacity-90"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="hive-serif text-[17px] font-bold leading-snug text-[#22251F]">
                                {camp.name}
                              </p>
                              <p className="mt-0.5 line-clamp-2 text-[12.5px] text-[#66685E]">
                                {camp.description || "Campaign requirements configured for Neighbourhood Voice."}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#4F5148]">
                                <span className="inline-flex items-center gap-1.5">
                                  {camp.platforms.map((p) => (
                                    <PlatformIcon key={p} platform={p} className="h-3.5 w-3.5" />
                                  ))}
                                </span>
                                <span className="hive-mono">{pieces} pieces</span>
                                <span className="inline-flex items-center gap-1">
                                  <CalendarDays className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                                  {formatSydneyDate(camp.created_at)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <User className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                                  {owner}
                                </span>
                              </div>
                            </div>
                            <Link
                              href={`/division-b/campaigns/${camp.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="hive-btn-paper !min-h-[34px] !px-3.5 !text-[12.5px] shrink-0"
                            >
                              <span>View plan</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              ))}
            </div>

            {/* Right 30%: Selected Campaign Plan Detail */}
            <aside className="lg:col-span-4">
              <div className="sticky top-5 overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] p-5">
                {!selectedCampaign ? (
                  <div className="py-8 text-center">
                    <img
                      src={socialAssets.empty.campaigns}
                      alt=""
                      aria-hidden="true"
                      className="mx-auto mb-3 h-20 w-20 object-contain opacity-90"
                    />
                    <p className="text-sm text-[#66685E]">Select a campaign to inspect its plan details.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <p className="hive-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#66685E]">
                        Campaign plan
                      </p>
                      <h2 className="hive-serif mt-1 text-[22px] font-bold leading-tight text-[#22251F]">
                        {selectedCampaign.name}
                      </h2>
                      <div className="mt-2">
                        <SocialStatusPill status={selectedCampaign.status} />
                      </div>
                    </div>

                    <div className="border-t border-[#D6D0BF] pt-3">
                      <p className="hive-mono mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#4C4E45]">
                        Plan details
                      </p>
                      <ul className="space-y-2 text-[12.5px] text-[#22251F]">
                        {[
                          { label: "Objective & audience", done: Boolean(selectedCampaign.description || selectedCampaign.requirements.target_audience) },
                          { label: "Suburbs & targeting", done: Boolean(selectedCampaign.requirements.suburbs?.length) },
                          { label: `Content plan (${countRequestedDeliverables(selectedCampaign.campaign_type, selectedCampaign.requirements)} pieces)`, done: countRequestedDeliverables(selectedCampaign.campaign_type, selectedCampaign.requirements) > 0 },
                          { label: "Creative direction", done: Boolean(selectedCampaign.requirements.tone || selectedCampaign.instructions) },
                          { label: "AI team assignment", done: true }
                        ].map((item) => (
                          <li key={item.label} className="flex items-center gap-2">
                            {item.done ? (
                              <CheckSquare className="h-4 w-4 shrink-0 text-[#405747]" aria-hidden="true" />
                            ) : (
                              <Square className="h-4 w-4 shrink-0 text-[#9B9584]" aria-hidden="true" />
                            )}
                            <span>{item.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5 border-t border-[#D6D0BF] pt-3 text-[12.5px] text-[#4F5148]">
                      <p className="flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 opacity-75" aria-hidden="true" />
                        <span>Created {formatSydneyDate(selectedCampaign.created_at)}</span>
                      </p>
                      <p className="flex items-center gap-2">
                        <User className="h-4 w-4 opacity-75" aria-hidden="true" />
                        <span>{selectedCampaign.campaign_type === "newsletter" ? "Olivia (B4–B5)" : "Harper (B1)"}</span>
                      </p>
                    </div>

                    <Link
                      href={`/division-b/campaigns/${selectedCampaign.id}`}
                      className="hive-btn-olive w-full"
                    >
                      <span>Open campaign &amp; runs</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
