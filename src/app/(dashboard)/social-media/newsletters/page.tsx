"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, CheckSquare, Mail, Users } from "lucide-react";
import {
  SocialBanner,
  SocialEmptyState,
  SocialErrorState,
  SocialPageHeader,
  SocialStatusPill
} from "@/components/hive/social-media/shared/social-ui";
import { socialAssets } from "@/lib/hive/social-media-assets";
import { formatSydneyDate, normalizeNewsletterSections, type DivBNewsletterRecord } from "@/types/division-b";

export default function SocialMediaNewslettersPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<{ newsletters: DivBNewsletterRecord[] }>({
    queryKey: ["social-media-newsletters"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/newsletters", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load newsletters.");
      }
      return json.data;
    }
  });

  const newsletters = data?.newsletters ?? [];
  const active = newsletters.find((n) => n.id === selectedId) ?? newsletters[0] ?? null;
  const sections = normalizeNewsletterSections(active?.content?.sections);

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.newsletters} />

      <div className="space-y-5 px-6 py-5 sm:px-8">
        <SocialPageHeader
          eyebrow="Newsletters"
          title="Newsletters"
          description="Create, refine and review neighbourhood newsletter issues."
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load newsletters."}
            onRetry={() => void refetch()}
          />
        )}

        {isLoading ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] lg:col-span-8" />
            <div className="h-96 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] lg:col-span-4" />
          </div>
        ) : newsletters.length === 0 ? (
          <SocialEmptyState
            image={socialAssets.empty.newsletters}
            title="No newsletter drafts"
            description="Newsletter editions will appear here once Olivia prepares a draft from an approved campaign plan. Live newsletter sending remains disabled."
            action={
              <Link href="/social-media/campaigns" className="hive-btn-olive">
                <span>View campaigns</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left: Editorial Newsletter Preview */}
              <section className="overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] lg:col-span-8">
                <div className="flex items-center justify-between border-b border-[#C9C3B4] bg-[#E2DCCB] px-4 py-2">
                  <span className="hive-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#33352D]">
                    Draft edition
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#55574E]">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email preview (sending disabled)</span>
                  </span>
                </div>
                <div className="p-5">
                  <div className="mx-auto max-w-2xl rounded-[3px] border border-[#D4CEBD] bg-[#FAF7F0] p-6">
                    <div className="border-b border-[#22251F] pb-3 text-center">
                      <p className="hive-serif text-[26px] font-bold tracking-[-0.02em] text-[#22251F]">
                        Neighbourhood Voice
                      </p>
                      <p className="hive-mono mt-1 text-[10px] uppercase tracking-[0.14em] text-[#66685E]">
                        {active?.deliverable_key} · {formatSydneyDate(active?.updated_at)}
                      </p>
                    </div>
                    <div className="mt-4">
                      <h2 className="hive-serif text-[20px] font-bold text-[#22251F]">
                        {active?.subject ?? "Untitled newsletter draft"}
                      </h2>
                      {active?.preview_text && (
                        <p className="mt-1 text-[13px] text-[#66685E]">{active.preview_text}</p>
                      )}
                    </div>
                    {active?.html_content ? (
                      <iframe
                        sandbox=""
                        title="Newsletter HTML preview"
                        srcDoc={active.html_content}
                        className="mt-4 h-[360px] w-full rounded-[3px] border border-[#D4CEBD] bg-white"
                      />
                    ) : (
                      <div className="mt-4 space-y-4">
                        {sections.length === 0 ? (
                          <p className="text-[13px] text-[#66685E]">
                            {active?.plain_text || "No rendered content sections yet."}
                          </p>
                        ) : (
                          sections.map((sec, idx) => (
                            <div key={`${sec.type}-${idx}`} className="border-t border-[#E2DCCB] pt-3">
                              <h3 className="hive-serif text-[16px] font-bold text-[#22251F]">{sec.heading}</h3>
                              {sec.body && (
                                <p className="mt-1 text-[13px] leading-relaxed text-[#4C4E45]">{sec.body}</p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Right: Edition Details */}
              <aside className="rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] p-5 lg:col-span-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D0BF] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="hive-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#66685E]">
                      Status
                    </span>
                    <SocialStatusPill status={active?.status ?? "draft"} />
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-[#4C4E45]">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatSydneyDate(active?.updated_at)}
                  </span>
                </div>

                <div>
                  <p className="hive-mono mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#4C4E45]">
                    Content sections ({sections.length})
                  </p>
                  {sections.length === 0 ? (
                    <p className="text-xs text-[#66685E]">No structured sections attached.</p>
                  ) : (
                    <ul className="divide-y divide-[#E2DCCB] text-[13px]">
                      {sections.map((sec, idx) => (
                        <li key={idx} className="flex items-center gap-2 py-2">
                          <CheckSquare className="h-4 w-4 shrink-0 text-[#405747]" aria-hidden="true" />
                          <span className="truncate">{sec.heading}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-t border-[#D6D0BF] pt-3">
                  <p className="hive-mono mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#4C4E45]">
                    Audience
                  </p>
                  <p className="flex items-center gap-2 text-[13px] font-semibold text-[#22251F]">
                    <Users className="h-4 w-4 text-[#405747]" aria-hidden="true" />
                    <span>{active?.audience_reference || "Neighbourhood Voice Subscribers"}</span>
                  </p>
                </div>

                {active && (
                  <Link
                    href={`/division-b/newsletters/${active.id}`}
                    className="hive-btn-olive w-full"
                  >
                    <span>Review draft</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </aside>
            </div>

            {/* Past Editions */}
            <section>
              <p className="hive-mono mb-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#4C4E45]">
                All editions
              </p>
              <div className="overflow-x-auto rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#C9C3B4] bg-[#E2DCCB]">
                      <th className="hive-mono px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em]">Issue</th>
                      <th className="hive-mono px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em]">Date</th>
                      <th className="hive-mono px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em]">Status</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D0BF]">
                    {newsletters.map((n) => (
                      <tr
                        key={n.id}
                        onClick={() => setSelectedId(n.id)}
                        className={`cursor-pointer transition ${
                          active?.id === n.id ? "bg-[#E6E0CE]" : "hover:bg-[#EFEADF]"
                        }`}
                      >
                        <td className="px-4 py-3 font-semibold text-[#22251F]">
                          {n.subject ?? n.deliverable_key}
                        </td>
                        <td className="hive-mono px-4 py-3 text-[12px] text-[#5D5F55]">
                          {formatSydneyDate(n.updated_at)}
                        </td>
                        <td className="px-4 py-3">
                          <SocialStatusPill status={n.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/division-b/newsletters/${n.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs font-semibold text-[#405747] hover:underline"
                          >
                            Open →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
