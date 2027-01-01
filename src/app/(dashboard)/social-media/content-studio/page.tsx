"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, ImageOff, User } from "lucide-react";
import {
  PlatformIcon,
  SocialBanner,
  SocialEmptyState,
  SocialErrorState,
  SocialPageHeader,
  SocialPanelHeading,
  SocialStatusPill,
  formatSocialTime
} from "@/components/hive/social-media/shared/social-ui";
import { socialAssets } from "@/lib/hive/social-media-assets";
import { isSydneyToday } from "@/lib/hive/status-mapping";
import {
  formatSydneyDate,
  isSafeHttpsUrl,
  type DivBPostRecord
} from "@/types/division-b";

export default function SocialMediaContentStudioPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [pageIdx, setPageIdx] = useState(0);
  const [todayOnly, setTodayOnly] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<{ posts: DivBPostRecord[] }>({
    queryKey: ["social-media-studio-posts"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/posts", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load social posts.");
      }
      return json.data;
    }
  });

  const posts = (data?.posts ?? []).filter((p) => !todayOnly || isSydneyToday(p.created_at) || isSydneyToday(p.updated_at));
  const draftPosts = posts.filter((p) => p.status === "pending" || p.status === "preparing" || p.status === "needs_revision");
  const awaitingPosts = posts.filter((p) => p.status === "pending_review");
  const approvedPosts = posts.filter((p) => p.status === "approved" || p.status === "published");

  const activePost =
    posts.find((p) => p.id === selectedId) ??
    awaitingPosts[0] ??
    draftPosts[0] ??
    approvedPosts[0] ??
    null;

  const activePlatform = activePost?.captions?.instagram ? "instagram" : "facebook";
  const activeCaption =
    activePost?.captions?.[activePlatform]?.caption ??
    activePost?.captions?.instagram?.caption ??
    activePost?.captions?.facebook?.caption ??
    "";
  const mediaItems = (activePost?.media ?? []).filter((m) => isSafeHttpsUrl(m.url));
  const safePageIdx = mediaItems.length > 0 ? Math.min(pageIdx, mediaItems.length - 1) : 0;
  const activeImage = mediaItems[safePageIdx]?.url ?? null;

  const reviewMutation = useMutation({
    mutationFn: async (decision: "approved" | "changes_requested") => {
      if (!activePost) throw new Error("No post selected.");
      setActionError(null);
      const res = await fetch(`/api/ops/division-b/posts/${activePost.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: activePost.version,
          decision,
          feedback: decision === "changes_requested" ? feedback.trim() : feedback.trim() || undefined
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Could not record review decision.");
      }
      return json.data;
    },
    onSuccess: () => {
      setFeedback("");
      void queryClient.invalidateQueries({ queryKey: ["social-media-studio-posts"] });
      void queryClient.invalidateQueries({ queryKey: ["social-media-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["divb-pending-reviews-badge"] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : "Review failed.");
    }
  });

  const groups = [
    { key: "draft", title: "Draft", tone: "draft" as const, rows: draftPosts },
    { key: "awaiting", title: "Awaiting review", tone: "awaiting" as const, rows: awaitingPosts },
    { key: "approved", title: "Approved", tone: "approved" as const, rows: approvedPosts }
  ];

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.studio} />

      <div className="space-y-5 px-6 py-5 sm:px-8">
        <SocialPageHeader
          eyebrow="Social Media"
          title="Content Studio"
          description="Prepare social content for review and approval."
          right={
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-pressed={todayOnly}
                onClick={() => setTodayOnly((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-3 text-[12px] font-semibold transition ${
                  todayOnly
                    ? "border-[#405747] bg-[#405747] text-[#F5F1E5]"
                    : "border-[#C9C3B4] bg-[#F5F1E5] text-[#22251F] hover:bg-[#EAE3D2]"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Today only</span>
              </button>
              <div className="flex items-center gap-2 border-l border-[#C9C3B4] pl-4 text-xs text-[#4F5148]">
                <span className="hive-mono text-[10px] font-bold uppercase tracking-[0.12em]">Prepared by</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#22251F]">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Lisa
                </span>
              </div>
            </div>
          }
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load content queue."}
            onRetry={() => void refetch()}
          />
        )}

        {isLoading ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] lg:col-span-4" />
            <div className="h-96 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] lg:col-span-8" />
          </div>
        ) : posts.length === 0 ? (
          <SocialEmptyState
            image={socialAssets.empty.studio}
            title="No content ready for review"
            description="Prepared social content will appear here once Harper's campaign plan is approved and Lisa begins production."
            action={
              <Link href="/social-media/campaigns" className="hive-btn-olive">
                <span>View campaigns</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left 30%: Content Queue */}
            <aside className="space-y-4 lg:col-span-4">
              {groups.map((group) => (
                <div
                  key={group.key}
                  className="overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]"
                >
                  <SocialPanelHeading title={group.title} count={group.rows.length} tone={group.tone} />
                  {group.rows.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-[#66685E]">No items in {group.title.toLowerCase()}.</p>
                  ) : (
                    <div className="max-h-[260px] divide-y divide-[#D6D0BF] overflow-y-auto">
                      {group.rows.map((post) => {
                        const thumb =
                          post.media?.[0]?.url && isSafeHttpsUrl(post.media[0].url) ? post.media[0].url : null;
                        const isSelected = activePost?.id === post.id;
                        return (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(post.id);
                              setPageIdx(0);
                              setActionError(null);
                            }}
                            className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition ${
                              isSelected ? "bg-[#E2DFCB]" : "hover:bg-[#EFEADF]"
                            }`}
                          >
                            <span className="hive-mono w-14 shrink-0 text-[10px] font-semibold text-[#5E6055]">
                              {post.deliverable_key.slice(0, 7).toUpperCase()}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[#22251F]">
                              {post.title ?? post.deliverable_key}
                            </span>
                            <div className="grid h-8 w-12 shrink-0 place-items-center overflow-hidden rounded-[2px] border border-[#D4CEBD] bg-[#E5DFCE] text-[#66685E]">
                              {thumb ? (
                                <img src={thumb} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <ImageOff className="h-3 w-3 opacity-50" aria-hidden="true" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </aside>

            {/* Right 70%: Selected Post Editor & Preview */}
            <section className="lg:col-span-8">
              {!activePost ? (
                <SocialEmptyState
                  image={socialAssets.empty.studio}
                  title="Select a post to inspect"
                  description="Choose any deliverable from the queue on the left."
                />
              ) : (
                <div className="overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#C9C3B4] px-5 pt-4 pb-3">
                    <div>
                      <h2 className="hive-serif text-[23px] font-bold leading-tight text-[#22251F]">
                        {activePost.title ?? activePost.deliverable_key}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[12px] text-[#5D5F55]">
                        <span className="inline-flex items-center gap-1 font-medium capitalize">
                          <PlatformIcon platform={activePlatform} className="h-3.5 w-3.5" />
                          {activePlatform}
                        </span>
                        <span aria-hidden="true">|</span>
                        <span className="hive-mono">v{activePost.version}</span>
                        <span aria-hidden="true">|</span>
                        <span className="hive-mono">{activePost.deliverable_key}</span>
                      </div>
                    </div>
                    <SocialStatusPill status={activePost.status} />
                  </div>

                  {/* Mode Tabs: Edit / Preview */}
                  <div className="flex gap-1 border-b border-[#C9C3B4] bg-[#ECE6D6] px-5 pt-2">
                    {(["edit", "preview"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setMode(tab)}
                        className={`rounded-t-[4px] border border-b-0 px-5 py-2 text-[12.5px] font-semibold capitalize transition ${
                          mode === tab
                            ? "border-[#405747] bg-[#405747] text-[#F5F1E5]"
                            : "border-[#C9C3B4] bg-[#F5F1E5] text-[#4C4E45] hover:bg-white"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  <div className="p-5 space-y-5">
                    {mode === "edit" ? (
                      <div className="grid gap-5 md:grid-cols-12">
                        <div className="md:col-span-6">
                          <div className="grid max-h-[520px] min-h-[260px] w-full place-items-center overflow-hidden rounded-[3px] border border-[#D4CEBD] bg-[#F5F1E5] p-1">
                            {activeImage ? (
                              <img
                                src={activeImage}
                                alt={activePost.title ?? "Post media"}
                                className="block max-h-[500px] w-full object-contain"
                              />
                            ) : (
                              <div className="text-center text-xs text-[#66685E]">
                                <ImageOff className="mx-auto mb-1 h-6 w-6 opacity-50" aria-hidden="true" />
                                <span>No media attached</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="space-y-4 md:col-span-6">
                          <div>
                            <label className="mb-1 block text-[12px] font-bold text-[#22251F]">
                              Caption ({activePlatform})
                            </label>
                            <textarea
                              readOnly
                              value={activeCaption}
                              rows={6}
                              className="w-full rounded-[4px] border border-[#C9C3B4] bg-white/80 p-3 text-[13px] leading-relaxed text-[#22251F]"
                              placeholder="No caption generated yet."
                            />
                            <p className="hive-mono mt-1 text-right text-[10.5px] text-[#66685E]">
                              {activeCaption.length} chars
                            </p>
                          </div>

                          <div>
                            <p className="mb-1.5 text-[12px] font-bold text-[#22251F]">Hashtags</p>
                            {activePost.hashtags?.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {activePost.hashtags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-[3px] border border-[#C9C3B4] bg-[#EBE5D6] px-2 py-0.5 text-[11.5px] text-[#35372F]"
                                  >
                                    #{tag.replace(/^#/, "")}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-[#66685E]">No hashtags attached.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mx-auto max-w-lg overflow-hidden rounded-[6px] border border-[#C9C3B4] bg-white shadow-sm">
                        <div className="flex items-center justify-between border-b border-[#EAE5D8] px-3.5 py-2.5">
                          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#22251F]">
                            <PlatformIcon platform={activePlatform} className="h-4 w-4" />
                            <span>neighbourhoodvoice</span>
                          </span>
                          <span className="hive-mono text-[10px] uppercase text-[#66685E]">Preview only</span>
                        </div>
                        <div className="relative grid min-h-[240px] w-full place-items-center bg-[#F6F1E6]">
                          {activeImage ? (
                            <img
                              src={activeImage}
                              alt={activePost.title ?? "Post preview"}
                              className="block max-h-[640px] w-full object-contain"
                            />
                          ) : (
                            <div className="grid h-full w-full place-items-center py-12 text-xs text-[#66685E]">No media</div>
                          )}
                          {mediaItems.length > 1 && (
                            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full border border-[#C9C3B4] bg-[#F5F1E5]/95 px-2 py-1 text-[11px] font-semibold text-[#22251F] shadow-sm">
                              <button
                                type="button"
                                disabled={safePageIdx === 0}
                                onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                                className="px-1 disabled:opacity-40"
                                aria-label="Previous page"
                              >
                                ‹
                              </button>
                              <span className="hive-mono">
                                {safePageIdx + 1} / {mediaItems.length}
                              </span>
                              <button
                                type="button"
                                disabled={safePageIdx >= mediaItems.length - 1}
                                onClick={() => setPageIdx((i) => Math.min(mediaItems.length - 1, i + 1))}
                                className="px-1 disabled:opacity-40"
                                aria-label="Next page"
                              >
                                ›
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="space-y-2 p-4 text-[13px] leading-relaxed text-[#22251F]">
                          <p className="whitespace-pre-wrap">
                            <strong className="mr-1.5">neighbourhoodvoice</strong>
                            {activeCaption || "Caption not generated yet."}
                          </p>
                          {activePost.hashtags?.length > 0 && (
                            <p className="text-[12px] font-medium text-[#405747]">
                              {activePost.hashtags.map((t) => `#${t.replace(/^#/, "")}`).join(" ")}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Source Evidence */}
                    {activePost.source_references?.length > 0 && (
                      <div className="border-t border-[#D6D0BF] pt-4">
                        <p className="hive-mono mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#4C4E45]">
                          Evidence · {activePost.source_references.length} source{activePost.source_references.length === 1 ? "" : "s"}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {activePost.source_references.map((ref) => (
                            <span
                              key={`${ref.source_type}-${ref.source_id}`}
                              className="rounded-[3px] border border-[#C9C3B4] bg-[#EBE5D6] px-2.5 py-1 text-[11.5px] capitalize text-[#30322A]"
                            >
                              {ref.source_type}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Review Controls */}
                    {activePost.status === "pending_review" && (
                      <div className="space-y-3 border-t border-[#D6D0BF] pt-4">
                        <label className="block text-[12px] font-bold text-[#22251F]">
                          Review feedback (required when requesting changes)
                        </label>
                        <textarea
                          value={feedback}
                          onChange={(e) => setFeedback(e.target.value)}
                          rows={2}
                          placeholder="Add notes for Lisa..."
                          className="w-full rounded-[4px] border border-[#C9C3B4] bg-white p-2.5 text-[13px]"
                        />
                      </div>
                    )}

                    {actionError && (
                      <p role="alert" className="rounded-[4px] border border-[#C69088] bg-[#F1D7D1] px-3 py-2 text-xs text-[#752720]">
                        {actionError}
                      </p>
                    )}

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#C9C3B4] pt-4">
                      <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#5E6055]">
                        <span className="inline-flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                          Lisa
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatSydneyDate(activePost.updated_at)}, {formatSocialTime(activePost.updated_at)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {activePost.status === "pending_review" && (
                          <>
                            <button
                              type="button"
                              disabled={reviewMutation.isPending || feedback.trim().length === 0}
                              onClick={() => reviewMutation.mutate("changes_requested")}
                              className="hive-btn-paper !min-h-[38px] !px-4 !text-[13px]"
                            >
                              Request changes
                            </button>
                            <button
                              type="button"
                              disabled={reviewMutation.isPending}
                              onClick={() => reviewMutation.mutate("approved")}
                              className="hive-btn-amber !min-h-[38px] !px-4 !text-[13px]"
                            >
                              {reviewMutation.isPending ? "Saving..." : "Approve post"}
                            </button>
                          </>
                        )}
                        <Link
                          href={`/division-b/content-studio/${activePost.id}`}
                          className="hive-btn-olive !min-h-[38px] !px-4 !text-[13px]"
                        >
                          <span>Full detail</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
