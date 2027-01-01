"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Clock, Facebook, Instagram, Mail, Share2, XCircle } from "lucide-react";
import { DIVB_TIMEZONE } from "@/types/division-b";

export function SocialBanner({ image }: { image: string }) {
  return (
    <div
      className="relative flex min-h-[112px] w-full items-center overflow-hidden border-b border-[#34382F] bg-[#191D19] px-6 py-4 sm:min-h-[128px] sm:px-8"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(13,16,13,0.86) 0%, rgba(13,16,13,0.52) 38%, rgba(13,16,13,0.12) 70%, transparent 100%), url("${image}")`,
        backgroundSize: "cover",
        backgroundPosition: "center"
      }}
    >
      <div className="relative z-10 max-w-md">
        <p className="hive-serif text-[20px] font-bold leading-tight tracking-[0.04em] text-[#FFF4DC] sm:text-[23px]">
          THE DISPATCH ROOM
        </p>
        <span className="mt-1.5 block h-[1.5px] w-36 bg-[#E9B347]" aria-hidden="true" />
        <p className="hive-mono mt-1.5 text-[9.5px] font-medium uppercase tracking-[0.16em] text-[#E8DFCB]/90">
          Neighbourhood Voice AI Operations
        </p>
      </div>
    </div>
  );
}

export function SocialPageHeader({
  eyebrow,
  title,
  description,
  right
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  right?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C9C3B4] pb-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 lg:flex-nowrap">
        <div className="shrink-0">
          {eyebrow && (
            <p className="hive-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#66685E]">
              {eyebrow}
            </p>
          )}
          <h1 className="hive-serif mt-0.5 text-[clamp(1.75rem,2.4vw,2.35rem)] font-bold leading-[1.08] tracking-[-0.02em] text-[#22251F]">
            {title}
          </h1>
        </div>
        {description && (
          <p className="max-w-md text-[13.5px] leading-snug text-[#66685E] lg:border-l lg:border-[#C9C3B4] lg:pl-4">
            {description}
          </p>
        )}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-3">{right}</div>}
    </header>
  );
}

export function SocialPanelHeading({
  title,
  count,
  tone = "draft",
  icon,
  right
}: {
  title: string;
  count?: number;
  tone?: "draft" | "awaiting" | "approved" | "neutral";
  icon?: ReactNode;
  right?: ReactNode;
}) {
  const toneCls =
    tone === "awaiting"
      ? "bg-[#F2D38F] text-[#2A2212] border-[#DFC078]"
      : tone === "approved"
        ? "bg-[#C9D1BC] text-[#213022] border-[#B4BFA4]"
        : tone === "draft"
          ? "bg-[#C9D1BC]/75 text-[#252E24] border-[#B9C1AD]"
          : "bg-[#E2DCCB] text-[#2B2D26] border-[#C9C3B4]";

  return (
    <div className={`flex items-center justify-between gap-2 border-b px-3.5 py-2 ${toneCls}`}>
      <div className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="hive-mono truncate text-[11px] font-bold uppercase tracking-[0.1em]">
          {title}
        </span>
        {typeof count === "number" && (
          <span
            className={`hive-mono inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none ${
              tone === "awaiting" ? "bg-[#EFB64D] text-[#221A0D]" : "bg-[#22251F]/10 text-[#22251F]"
            }`}
          >
            {count}
          </span>
        )}
      </div>
      {right}
    </div>
  );
}

export function SocialStatusPill({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (s === "approved" || s === "published" || s === "completed" || s === "succeeded" || s === "active") {
    const label =
      s === "approved"
        ? "Approved"
        : s === "published"
          ? "Published"
          : s === "succeeded"
            ? "Completed"
            : s.replaceAll("_", " ");
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border border-[#9EAB8E] bg-[#C9D1BC] px-2 py-0.5 text-[10.5px] font-semibold text-[#213022]">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="capitalize">{label}</span>
      </span>
    );
  }
  if (
    s === "pending_review" ||
    s === "pending_plan_review" ||
    s === "pending_content_review" ||
    s === "awaiting" ||
    s === "pending"
  ) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border border-[#D8B45E] bg-[#F2D38F] px-2 py-0.5 text-[10.5px] font-semibold text-[#2C2210]">
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{s === "pending_plan_review" ? "Awaiting plan approval" : s === "pending" ? "Pending" : "Awaiting approval"}</span>
      </span>
    );
  }
  if (s === "failed" || s === "needs_revision" || s === "plan_needs_revision" || s === "insufficient_content") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border border-[#C69088] bg-[#F1D7D1] px-2 py-0.5 text-[10.5px] font-semibold text-[#752720]">
        <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="capitalize">{s.replaceAll("_", " ")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border border-[#C9C3B4] bg-[#E8E2D2] px-2 py-0.5 text-[10.5px] font-semibold text-[#4D4F46]">
      <span className="capitalize">{s.replaceAll("_", " ")}</span>
    </span>
  );
}

export function PlatformIcon({ platform, className = "h-3.5 w-3.5" }: { platform: string; className?: string }) {
  const p = platform.toLowerCase();
  if (p === "instagram") return <Instagram className={`${className} text-[#8E3C63]`} aria-label="Instagram" />;
  if (p === "facebook") return <Facebook className={`${className} text-[#2D588A]`} aria-label="Facebook" />;
  if (p === "newsletter") return <Mail className={`${className} text-[#405747]`} aria-label="Newsletter" />;
  return <Share2 className={`${className} text-[#66685E]`} aria-label={platform} />;
}

export function SocialEmptyState({
  image,
  title,
  description,
  action
}: {
  image: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[4px] border border-dashed border-[#C9C3B4] bg-[#F5F1E5]/70 px-6 py-10 text-center">
      <img src={image} alt="" aria-hidden="true" className="mb-3 h-24 w-24 object-contain opacity-95" />
      <p className="hive-serif text-[18px] font-bold text-[#22251F]">{title}</p>
      <p className="mt-1 max-w-md text-[13px] text-[#66685E]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SocialErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#C69088] bg-[#F1D7D1] px-4 py-3 text-sm text-[#752720]"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Couldn&apos;t load Social Media data</p>
          <p className="text-xs opacity-90">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-[4px] border border-[#B07A72] bg-[#F5F1E5] px-3 py-1.5 text-xs font-semibold text-[#22251F] hover:bg-white"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function formatSocialTime(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleTimeString("en-AU", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DIVB_TIMEZONE
  });
}

export function formatSocialRelative(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const sydneyDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: DIVB_TIMEZONE });
  const yest = new Date(Date.now() - 86_400_000);
  if (sydneyDay(dt) === sydneyDay(yest)) return "Yesterday";
  return dt.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: DIVB_TIMEZONE });
}

export function humanizeActivityAction(action: string, jobCode?: string | null): string {
  const map: Record<string, string> = {
    campaign_created: "Created a new campaign.",
    campaign_updated: "Updated campaign requirements.",
    campaign_run_started: "Started a new campaign run for planning.",
    campaign_plan_submitted: "Prepared a campaign plan for review.",
    campaign_plan_status_updated: "Updated a campaign plan status.",
    plan_approved: "Approved a campaign plan for content creation.",
    plan_changes_requested: "Requested changes to a campaign plan.",
    deliverables_initialized: "Queued deliverables from the approved plan.",
    post_submitted: "Prepared a social media post for review.",
    post_revised: "Revised a social media post based on feedback.",
    content_revised: "Saved a revised version of content.",
    post_approved: "Approved a social media post (ready for distribution).",
    post_changes_requested: "Requested revisions to a social media post.",
    newsletter_submitted: "Prepared a newsletter draft for review.",
    newsletter_approved: "Approved a newsletter draft.",
    newsletter_changes_requested: "Requested changes to a newsletter draft.",
    claim_failed: "Execution encountered an error and needs attention.",
    notification_requested: "Queued an operational notification.",
    notification_sent: "Confirmed operational notification delivery.",
    notification_failed: "Operational notification delivery failed."
  };
  if (action in map) return map[action] ?? action;
  const cleaned = action.replaceAll("_", " ");
  return jobCode ? `${jobCode}: ${cleaned}.` : `${cleaned.charAt(0).toUpperCase()}${cleaned.slice(1)}.`;
}

export function getSydneyDayKey(iso?: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-CA", { timeZone: DIVB_TIMEZONE });
}

export function getSydneyDayHeading(dayKey: string): string {
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: DIVB_TIMEZONE });
  const yestKey = new Date(Date.now() - 86_400_000).toLocaleDateString("en-CA", { timeZone: DIVB_TIMEZONE });
  const dt = new Date(`${dayKey}T12:00:00Z`);
  const formatted = dt
    .toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .toUpperCase()
    .replaceAll(",", "");
  if (dayKey === todayKey) return `TODAY — ${formatted}`;
  if (dayKey === yestKey) return `YESTERDAY — ${formatted}`;
  return formatted;
}
