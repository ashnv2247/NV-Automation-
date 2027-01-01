"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ImageOff } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  isSafeHttpsUrl,
  type DivBPostRecord
} from "@/types/division-b";

type PostListRow = DivBPostRecord & {
  campaign_id: string | null;
  campaign_name: string;
};

export default function ContentStudioPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");

  const { data, isLoading, error, refetch } = useQuery<{ posts: PostListRow[] }>({
    queryKey: ["divb-posts", statusFilter, platformFilter],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (platformFilter !== "all") sp.set("platform", platformFilter);
      return divBFetch(`/api/ops/division-b/posts?${sp.toString()}`);
    }
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="border-b border-border/70 pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Division B · Lisa (B2–B3)</p>
        <h1 className="font-editorial mt-1 text-3xl font-medium">Content Studio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review generated captions, Cloudinary media, and source links. Approved posts remain queued for distribution until publishing is enabled.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All statuses</option>
          <option value="pending_review">Pending review</option>
          <option value="needs_revision">Needs revision</option>
          <option value="approved">Approved</option>
          <option value="preparing">Preparing</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
        <select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All platforms</option>
          <option value="facebook">Facebook</option>
          <option value="instagram">Instagram</option>
        </select>
      </div>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Could not load posts."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl border bg-card" />
          ))}
        </div>
      ) : !data || data.posts.length === 0 ? (
        <DivBEmptyState
          title="No social posts yet"
          description="Approve a social campaign plan to make deliverables eligible for Lisa (B2) content creation."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.posts.map((post) => {
            const cover = post.media?.[0]?.url;
            const safeCover = isSafeHttpsUrl(cover) ? cover : null;
            return (
              <Link
                key={post.id}
                href={`/division-b/content-studio/${post.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border bg-card transition hover:border-foreground/30"
              >
                <div className="relative aspect-[4/3] bg-muted/60">
                  {safeCover ? (
                    <img
                      src={safeCover}
                      alt={post.media?.[0]?.alt_text ?? post.title ?? "Social media creative"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                      <ImageOff className="h-6 w-6 opacity-50" />
                      <span>No media uploaded yet</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {post.campaign_name}
                    </p>
                    <span className="text-xs tabular-nums text-muted-foreground">v{post.version}</span>
                  </div>
                  <h2 className="mt-1 line-clamp-2 font-semibold text-foreground">
                    {post.title ?? post.deliverable_key}
                  </h2>
                  <p className="mt-1.5 text-xs capitalize text-muted-foreground">
                    {post.content_type} · {Object.keys(post.captions ?? {}).join(", ") || "Captions pending"}
                  </p>
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <DivBStatusBadge status={post.status} />
                    <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
