"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import {
  SocialBanner,
  SocialErrorState,
  SocialPageHeader,
  formatSocialRelative,
  humanizeActivityAction
} from "@/components/hive/social-media/shared/social-ui";
import { getSocialEmployeeAssets, socialAssets } from "@/lib/hive/social-media-assets";
import type { DivBActivityLogRecord, DivBEmployeeRecord } from "@/types/division-b";

const HANDOFF_STEPS = [
  "Campaign plan",
  "Approved plan",
  "Content preparation",
  "Review",
  "Ready"
] as const;

export default function SocialMediaAiTeamPage() {
  const { data: empData, isLoading, error, refetch } = useQuery<{ employees: DivBEmployeeRecord[] }>({
    queryKey: ["social-media-employees"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/employees", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load AI Team.");
      }
      return json.data;
    }
  });

  const { data: logData } = useQuery<{ logs: DivBActivityLogRecord[] }>({
    queryKey: ["social-media-team-logs"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/activity?limit=50", { cache: "no-store" });
      const json = await res.json();
      return json.success ? json.data : { logs: [] };
    },
    staleTime: 30_000
  });

  const employees = empData?.employees ?? [];
  const logs = logData?.logs ?? [];

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.team} />

      <div className="space-y-6 px-6 py-5 sm:px-8">
        <SocialPageHeader
          eyebrow="Social Media"
          title="Your Social Media Team"
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load team."}
            onRetry={() => void refetch()}
          />
        )}

        {isLoading ? (
          <div className="grid gap-5 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]" />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {employees.map((emp) => {
              const assets = getSocialEmployeeAssets(emp.name);
              const lastLog = logs.find((l) => l.employee_id === emp.id || (l.job_code && emp.assigned_jobs.includes(l.job_code)));
              const targetHref = emp.name.toLowerCase().includes("harper")
                ? "/social-media/campaigns"
                : emp.name.toLowerCase().includes("lisa")
                  ? "/social-media/content-studio"
                  : "/social-media/newsletters";

              return (
                <article
                  key={emp.id}
                  className="flex flex-col overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]"
                >
                  {assets ? (
                    <img
                      src={assets.artwork}
                      alt={`${emp.name} editorial workspace`}
                      className="h-32 w-full border-b border-[#C9C3B4] object-cover"
                    />
                  ) : (
                    <div className="h-32 w-full border-b border-[#C9C3B4] bg-[#DDD6C3]" />
                  )}

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center gap-3">
                      <span className="hive-mono grid h-11 w-11 shrink-0 place-items-center rounded-[4px] bg-[#405747] text-[14px] font-bold text-[#F5F1E5]">
                        {emp.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h2 className="hive-serif text-[21px] font-bold leading-tight text-[#22251F]">
                          {emp.name}
                        </h2>
                        <p className="hive-mono truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6055]">
                          {emp.role} · {emp.assigned_jobs.join(", ")}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-[#D6D0BF] text-[12.5px]">
                      <div className="grid grid-cols-[110px_1fr] gap-2 py-2.5">
                        <span className="font-bold text-[#22251F]">Responsibility</span>
                        <span className="text-[#4F5148]">
                          {emp.description || `${emp.role} (${emp.assigned_jobs.join(", ")})`}
                        </span>
                      </div>
                      <div className="grid grid-cols-[110px_1fr] gap-2 py-2.5">
                        <span className="font-bold text-[#22251F]">Last confirmed</span>
                        <span className="text-[#4F5148]">
                          {lastLog ? (
                            <>
                              <span className="block">{humanizeActivityAction(lastLog.action, lastLog.job_code)}</span>
                              <span className="hive-mono mt-0.5 block text-[11px] text-[#66685E]">
                                {formatSocialRelative(lastLog.created_at)}
                              </span>
                            </>
                          ) : (
                            "No recorded activity yet"
                          )}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={targetHref}
                      className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[12.5px] font-semibold text-[#405747] hover:underline"
                    >
                      <span>Inspect assigned work</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Work Handoff */}
        <section className="border-t border-[#C9C3B4] pt-5">
          <p className="hive-mono mb-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#4C4E45]">
            Work handoff
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {HANDOFF_STEPS.map((step, idx) => (
              <div key={step} className="flex items-center gap-2">
                <span
                  className={`rounded-[4px] border px-5 py-2.5 text-[13px] font-bold ${
                    idx === HANDOFF_STEPS.length - 1
                      ? "border-[#CFA040] bg-[#EFB64D] text-[#221A0D]"
                      : "border-[#C9C3B4] bg-[#DDD5C1] text-[#22251F]"
                  }`}
                >
                  {step}
                </span>
                {idx < HANDOFF_STEPS.length - 1 && (
                  <ArrowRight className="h-4 w-4 text-[#66685E]" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>

          <Link
            href="/social-media/activity"
            className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#22251F] underline underline-offset-4 hover:text-[#405747]"
          >
            <span>View activity</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
