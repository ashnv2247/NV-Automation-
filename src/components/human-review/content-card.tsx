"use client";

import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  MapPin,
  Share2,
  Tag,
  XCircle
} from "lucide-react";
import type { HumanReviewItem, ReviewContentType } from "@/types/human-review";

interface ContentCardProps {
  item: HumanReviewItem;
  selected: boolean;
  inspected: boolean;
  onToggleSelect: (item: HumanReviewItem) => void;
  onInspect: (item: HumanReviewItem) => void;
}

const TYPE_META: Record<ReviewContentType, { label: string; icon: typeof Calendar }> = {
  event: { label: "Event", icon: Calendar },
  business: { label: "Business", icon: Building2 },
  offer: { label: "Offer", icon: Tag },
  magazine: { label: "Magazine", icon: BookOpen },
  social_media: { label: "Social Media", icon: Share2 }
};

function formatAuDateTime(iso?: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Australia/Sydney"
  });
}

function formatAuTime(iso?: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Australia/Sydney"
  });
}

export function ContentCard({
  item,
  selected,
  inspected,
  onToggleSelect,
  onInspect
}: ContentCardProps) {
  const meta = TYPE_META[item.content_type];
  const TypeIcon = meta.icon;
  const imgSrc = item.stored_image_url || item.image_url;
  const isRejected = item.decision?.decision === "rejected" || item.status === "rejected";
  const isApproved = item.decision?.decision === "approved" && !item.eligibility.stale_decision;
  const isRevision = item.decision?.decision === "revision_requested";
  const isMagazine = item.content_type === "magazine";

  return (
    <article
      onClick={() => onInspect(item)}
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-[12px] border bg-card transition-all duration-150 ${
        selected
          ? "border-[var(--hr-forest)] ring-1 ring-[var(--hr-forest)]"
          : inspected
            ? "border-[var(--hr-forest)]/70 shadow-sm"
            : "border-[var(--hr-border)] hover:-translate-y-0.5 hover:border-[var(--hr-forest)]/40 hover:shadow-sm"
      } ${isRejected ? "opacity-70" : ""}`}
    >
      {/* Image */}
      <div
        className={`relative w-full overflow-hidden bg-[var(--hr-warm)] ${
          isMagazine ? "aspect-[3/4]" : "aspect-[16/10]"
        }`}
      >
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--hr-muted)]/50">
            <TypeIcon className="h-8 w-8" />
          </div>
        )}

        {/* Selection checkbox */}
        <button
          type="button"
          aria-label={`Select ${item.title}`}
          aria-pressed={selected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item);
          }}
          className={`absolute left-3 top-3 grid h-6 w-6 place-items-center rounded-[7px] border transition-colors ${
            selected
              ? "border-[var(--hr-forest)] bg-[var(--hr-forest)] text-white"
              : "border-white/70 bg-white/90 text-transparent hover:border-[var(--hr-forest)]"
          }`}
        >
          <Check className="h-3.5 w-3.5" />
        </button>

        {/* Verified offer discount badge */}
        {item.content_type === "offer" && item.discount_info && (
          <span className="absolute right-3 top-3 rounded-[7px] bg-[#B42318] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs">
            {item.discount_info}
          </span>
        )}

        {/* Preview hover affordance */}
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-[7px] bg-black/65 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
          <Eye className="h-3 w-3" />
          <span>Inspect</span>
        </span>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--hr-muted)]">
              <TypeIcon className="h-3 w-3" />
              <span>{meta.label}</span>
            </span>

            {item.category && (
              <span className="truncate text-[11px] text-[var(--hr-muted)]">
                {item.category.replaceAll("-", " ")}
              </span>
            )}
          </div>

          <h3 className="font-editorial line-clamp-2 text-[17px] font-semibold leading-snug text-[var(--hr-ink)]">
            {item.title}
          </h3>

          <div className="space-y-1 text-xs text-[var(--hr-muted)]">
            {item.suburb && (
              <p className="flex items-center gap-1.5 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.suburb}</span>
              </p>
            )}

            {item.content_type === "event" && item.starts_at && (
              <p className="flex items-center gap-1.5 truncate">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {formatAuDateTime(item.starts_at)} · {formatAuTime(item.starts_at)}
                  {item.ends_at ? ` – ${formatAuTime(item.ends_at)}` : ""}
                  {typeof item.is_free === "boolean" ? (item.is_free ? " · Free" : " · Paid") : ""}
                </span>
              </p>
            )}

            {item.content_type === "business" && item.short_description && (
              <p className="line-clamp-2 leading-relaxed">{item.short_description}</p>
            )}

            {item.content_type === "offer" && (
              <p className="truncate">
                {[item.business_name, item.expires_at ? `Valid until ${formatAuDateTime(item.expires_at)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

            {item.content_type === "magazine" && (
              <p className="truncate">
                {item.month} {item.year}
                {item.edition_number != null ? ` · Issue #${item.edition_number}` : ""}
              </p>
            )}
          </div>
        </div>

        {/* Footer: QA + Human Decision + Publication */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hr-border)] pt-3 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              item.eligibility.stale_qa
                ? "text-[var(--hr-warning)]"
                : item.eligibility.qa_passed
                  ? "text-[var(--hr-success)]"
                  : "text-[var(--hr-muted)]"
            }`}
          >
            {item.eligibility.qa_passed ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{item.qa.score != null ? `QA ${item.qa.score}/100` : "QA Passed"}</span>
              </>
            ) : item.eligibility.stale_qa ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Re-QA Needed</span>
              </>
            ) : (
              <span>QA: {item.preparation_status.replaceAll("_", " ")}</span>
            )}
          </span>

          <div className="flex items-center gap-1.5">
            {item.is_published && item.published_url ? (
              <a
                href={item.published_url}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 font-semibold text-[var(--hr-success)] hover:underline"
              >
                <span>Published</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : item.last_publish_error ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--hr-destructive)]">
                <XCircle className="h-3.5 w-3.5" />
                <span>Failed</span>
              </span>
            ) : isApproved ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--hr-success)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approved</span>
              </span>
            ) : isRejected ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--hr-destructive)]">
                <XCircle className="h-3.5 w-3.5" />
                <span>Rejected</span>
              </span>
            ) : isRevision ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--hr-warning)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Revision</span>
              </span>
            ) : (
              <span className="text-[var(--hr-muted)]">Awaiting review</span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
