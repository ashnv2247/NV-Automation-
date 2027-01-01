"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, Circle, ExternalLink, Eye, Table2 } from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  DispatchEmptyState,
  DispatchErrorState,
  DispatchStatusLabel
} from "@/components/dispatch/shared/DispatchStates";
import { MagazinesGridPage } from "@/components/magazines/magazines-grid-page";
import { hiveHeaders } from "@/lib/hive/assets";
import { formatDispatchDate } from "@/lib/hive/status-mapping";
import type { MagazineRow } from "@/modules/magazines/magazines.service";

export default function MagazinesPage() {
  const [manageMode, setManageMode] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<{ items: MagazineRow[] }>({
    queryKey: ["dispatch-magazines"],
    queryFn: async () => {
      const res = await fetch("/api/ops/magazines?page_size=50", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? "Failed to load magazines.");
      return json.data;
    }
  });

  const issues = data?.items ?? [];
  const currentIssue =
    issues.find((m) => !m.is_published && m.status !== "rejected") ?? issues[0] ?? null;
  const pastIssues = currentIssue ? issues.filter((m) => m.id !== currentIssue.id) : [];

  const productionSteps = currentIssue
    ? [
        { label: "Plan issue", done: true },
        { label: "Collect stories", done: Boolean(currentIssue.feature || currentIssue.description) },
        { label: "Edit & review", done: currentIssue.status === "approved" || currentIssue.is_published },
        { label: "Design & proof", done: Boolean(currentIssue.pdf_url && currentIssue.cover_image_url) },
        { label: "Finalise & publish", done: Boolean(currentIssue.is_published) }
      ]
    : [];

  return (
    <div className="min-h-full">
      <DispatchHeader variant="compact" image={hiveHeaders.magazines} backgroundPosition="center right" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="hive-mono text-xs font-semibold uppercase tracking-[0.16em] text-[var(--hive-muted)]">
              Magazines
            </span>
            <span className="text-[var(--hive-rule)]">|</span>
            <h1 className="hive-serif text-[30px] font-bold italic tracking-[-0.02em]">
              Neighbourhood Voice
            </h1>
            <span className="hive-mono hidden text-[10px] uppercase tracking-[0.14em] text-[var(--hive-muted)] md:inline">
              The Eastern Suburbs Community Magazine
            </span>
          </div>
          <button
            type="button"
            onClick={() => setManageMode((v) => !v)}
            className="hive-btn-paper !min-h-[36px] !px-3.5 !text-xs"
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>{manageMode ? "Back to printing studio" : "Manage & edit issues"}</span>
          </button>
        </div>

        {manageMode ? (
          <div className="rounded-[5px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] p-4">
            <MagazinesGridPage />
          </div>
        ) : error ? (
          <DispatchErrorState
            message={error instanceof Error ? error.message : "Could not load magazines."}
            onRetry={() => void refetch()}
          />
        ) : isLoading ? (
          <div className="hive-card h-80 animate-pulse" />
        ) : !currentIssue ? (
          <DispatchEmptyState
            showTray
            title="No magazine editions yet"
            description="Open Manage & edit issues to add your first edition."
            action={
              <button type="button" onClick={() => setManageMode(true)} className="hive-btn-olive">
                Add edition
              </button>
            }
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Current Edition */}
            <section className="grid gap-6 sm:grid-cols-[240px_minmax(0,1fr)] lg:col-span-6">
              <div className="aspect-[3/4] overflow-hidden rounded-[3px] border border-[var(--hive-rule)] bg-[var(--hive-paper-deep)] shadow-[0_14px_26px_rgba(23,18,12,0.22)]">
                {currentIssue.cover_image_url ? (
                  <img
                    src={currentIssue.cover_image_url}
                    alt={currentIssue.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[var(--hive-muted)]">
                    <BookOpen className="h-7 w-7 opacity-40" />
                    <span>No cover image attached yet</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col space-y-4">
                <div>
                  <p className="hive-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--hive-muted)]">
                    Current Edition
                  </p>
                  <h2 className="hive-serif mt-1 text-[28px] font-bold leading-tight">
                    {currentIssue.month} {currentIssue.year}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2.5">
                    {currentIssue.edition_number != null && (
                      <span className="hive-mono text-xs text-[var(--hive-muted)]">
                        Vol. {currentIssue.edition_number}
                      </span>
                    )}
                    <DispatchStatusLabel
                      status={currentIssue.is_published ? "published" : currentIssue.status}
                      overrideLabel={currentIssue.is_published ? "Published" : "In production"}
                    />
                  </div>
                </div>

                <ol className="relative space-y-1">
                  <span
                    aria-hidden="true"
                    className="absolute bottom-4 left-[11px] top-4 w-px bg-[var(--hive-rule)]"
                  />
                  {productionSteps.map((step, idx) => {
                    const firstPending = productionSteps.findIndex((s) => !s.done);
                    const isActive = idx === firstPending;
                    return (
                      <li
                        key={step.label}
                        className={`relative flex items-center gap-3 rounded-[4px] px-1 py-2 text-sm ${
                          isActive ? "bg-[var(--hive-amber)]/35 pr-3" : ""
                        }`}
                      >
                        {step.done ? (
                          <CheckCircle2 className="relative z-10 h-5 w-5 shrink-0 fill-[var(--hive-olive)] text-[#F6F0E5]" />
                        ) : isActive ? (
                          <span className="relative z-10 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-[#B87D14] bg-[#F6F0E5]">
                            <span className="h-2.5 w-2.5 rounded-full bg-[var(--hive-amber)]" />
                          </span>
                        ) : (
                          <Circle className="relative z-10 h-5 w-5 shrink-0 fill-[var(--hive-paper)] text-[var(--hive-rule)]" />
                        )}
                        <span className={step.done || isActive ? "font-bold text-[var(--hive-text)]" : "text-[var(--hive-muted)]"}>
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                <p className="hive-mono border-t border-[var(--hive-rule-soft)] pt-3 text-[11px] text-[var(--hive-muted)]">
                  Updated {formatDispatchDate(currentIssue.updated_at)}
                </p>

                <div className="mt-auto pt-2">
                  {(currentIssue.pdf_url || currentIssue.published_url) ? (
                    <a
                      href={currentIssue.pdf_url || currentIssue.published_url || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="hive-btn-amber w-full"
                    >
                      <Eye className="h-4 w-4" />
                      <span>PREVIEW ISSUE</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setManageMode(true)}
                      className="hive-btn-amber w-full"
                    >
                      <Eye className="h-4 w-4" />
                      <span>PREVIEW ISSUE</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Past / Other Issues Bookshelf */}
            <section className="space-y-4 lg:col-span-6 lg:border-l lg:border-[var(--hive-rule-soft)] lg:pl-8">
              <p className="hive-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--hive-muted)]">
                Other Editions ({pastIssues.length})
              </p>

              {pastIssues.length === 0 ? (
                <p className="text-sm text-[var(--hive-muted)]">
                  Additional editions will appear on the shelf once added.
                </p>
              ) : (
                <div>
                  <div className="grid grid-cols-2 gap-5 px-2 sm:grid-cols-3">
                    {pastIssues.slice(0, 6).map((issue) => (
                      <a
                        key={issue.id}
                        href={issue.pdf_url || issue.published_url || undefined}
                        target={issue.pdf_url || issue.published_url ? "_blank" : undefined}
                        rel="noreferrer"
                        onClick={
                          !issue.pdf_url && !issue.published_url
                            ? (e) => {
                                e.preventDefault();
                                setManageMode(true);
                              }
                            : undefined
                        }
                        className="group block"
                      >
                        <div className="aspect-[3/4] overflow-hidden rounded-[2px] border border-[#5B584E] bg-[var(--hive-paper-deep)] shadow-[0_10px_18px_rgba(23,18,12,0.24)] transition group-hover:-translate-y-1">
                          {issue.cover_image_url ? (
                            <img
                              src={issue.cover_image_url}
                              alt={issue.title}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full flex-col justify-between p-3 text-[#3A3C35]">
                              <span className="hive-mono text-[9px] uppercase tracking-widest">
                                {issue.month} {issue.year}
                              </span>
                              <span className="hive-serif text-xs font-bold leading-snug">
                                {issue.title}
                              </span>
                              <span className="hive-mono text-[9px] uppercase">
                                {issue.is_published ? "Published" : issue.status}
                              </span>
                            </div>
                          )}
                        </div>
                        <p className="mt-2 truncate text-xs font-semibold text-[var(--hive-text)]">
                          {issue.month} {issue.year}
                        </p>
                        <p className="truncate text-[10px] text-[var(--hive-muted)]">
                          {issue.is_published ? "Published" : issue.status}
                        </p>
                      </a>
                    ))}
                  </div>
                  <div className="hive-shelf-ledge mt-2" aria-hidden="true" />
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
