"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
  Maximize2,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
  XCircle
} from "lucide-react";
import { ImageUploader } from "@/components/canonical/image-uploader";
import { MagazinePdfViewer } from "./magazine-pdf-viewer";
import type { HumanReviewItem } from "@/types/human-review";

type PanelTab = "overview" | "content" | "sources" | "qa" | "history";

interface ContentInspectionPanelProps {
  batchId: string;
  item: HumanReviewItem;
  hasPrev: boolean;
  hasNext: boolean;
  busy: boolean;
  defaultTab?: PanelTab;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onApprove: (item: HumanReviewItem, andNext: boolean) => void;
  onReject: (item: HumanReviewItem) => void;
  onRequestRevision: (item: HumanReviewItem) => void;
  onDefer: (item: HumanReviewItem) => void;
  onSavedContent: () => Promise<void>;
}

function formatAuFull(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Australia/Sydney"
  });
}

export function ContentInspectionPanel({
  batchId,
  item,
  hasPrev,
  hasNext,
  busy,
  defaultTab = "overview",
  onPrev,
  onNext,
  onClose,
  onApprove,
  onReject,
  onRequestRevision,
  onDefer,
  onSavedContent
}: ContentInspectionPanelProps) {
  const [tab, setTab] = useState<PanelTab>(defaultTab);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Content tab edit state
  const [title, setTitle] = useState(item.title);
  const [shortDesc, setShortDesc] = useState(item.short_description ?? "");
  const [desc, setDesc] = useState(item.description ?? "");
  const [category, setCategory] = useState(item.category ?? "");
  const [suburb, setSuburb] = useState(item.suburb ?? "");
  const [venue, setVenue] = useState(item.venue ?? "");
  const [address, setAddress] = useState(item.address ?? "");
  const [phone, setPhone] = useState(item.phone ?? "");
  const [email, setEmail] = useState(item.email ?? "");
  const [websiteUrl, setWebsiteUrl] = useState(item.website_url ?? "");
  const [sourceUrl, setSourceUrl] = useState(item.source_url ?? "");
  const [discountInfo, setDiscountInfo] = useState(item.discount_info ?? "");
  const [offerTerms, setOfferTerms] = useState(item.offer_terms ?? "");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(item.title);
    setShortDesc(item.short_description ?? "");
    setDesc(item.description ?? "");
    setCategory(item.category ?? "");
    setSuburb(item.suburb ?? "");
    setVenue(item.venue ?? "");
    setAddress(item.address ?? "");
    setPhone(item.phone ?? "");
    setEmail(item.email ?? "");
    setWebsiteUrl(item.website_url ?? "");
    setSourceUrl(item.source_url ?? "");
    setDiscountInfo(item.discount_info ?? "");
    setOfferTerms(item.offer_terms ?? "");
    setSaveMessage(null);
    setSaveError(null);
  }, [item]);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const isDirty =
    title !== item.title ||
    shortDesc !== (item.short_description ?? "") ||
    desc !== (item.description ?? "") ||
    category !== (item.category ?? "") ||
    suburb !== (item.suburb ?? "") ||
    venue !== (item.venue ?? "") ||
    address !== (item.address ?? "") ||
    phone !== (item.phone ?? "") ||
    email !== (item.email ?? "") ||
    websiteUrl !== (item.website_url ?? "") ||
    sourceUrl !== (item.source_url ?? "") ||
    discountInfo !== (item.discount_info ?? "") ||
    offerTerms !== (item.offer_terms ?? "");

  function safeClose() {
    if (isDirty && !window.confirm("You have unsaved editorial changes. Discard them?")) {
      return;
    }
    onClose();
  }

  async function handleSaveEdits(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      if (item.content_type === "magazine") {
        const res = await fetch("/api/ops/magazines", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update",
            id: item.id,
            patch: {
              title,
              description: desc || null,
              source_url: sourceUrl || null
            }
          })
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setSaveError(json.error?.message || "Failed to save magazine changes.");
          return;
        }
      } else {
        const patch: Record<string, unknown> = {
          description: desc || null,
          source_url: sourceUrl || null
        };
        if (item.content_type === "business") {
          patch.business_name = title;
          patch.business_category = category || undefined;
          patch.suburb = suburb || null;
          patch.address = address || null;
          patch.phone = phone || null;
          patch.email = email || null;
          patch.website_url = websiteUrl || null;
        } else if (item.content_type === "event") {
          patch.title = title;
          patch.category = category || undefined;
          patch.suburb = suburb || null;
          patch.venue = venue || null;
          patch.address = address || null;
        } else if (item.content_type === "offer") {
          patch.title = title;
          patch.short_description = shortDesc || null;
          patch.category = category || undefined;
          patch.suburb = suburb || null;
          patch.discount_info = discountInfo || null;
          patch.offer_terms = offerTerms || null;
        }

        const res = await fetch("/api/ops/canonical", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update",
            type: item.content_type,
            id: item.id,
            patch
          })
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setSaveError(json.error?.message || "Failed to save changes.");
          return;
        }
      }

      setSaveMessage("Saved changes.");
      await onSavedContent();
    } finally {
      setSaving(false);
    }
  }

  const imgSrc = item.stored_image_url || item.image_url;

  return (
    <aside
      aria-label="Content inspection panel"
      className="flex h-full flex-col overflow-hidden border-l border-[var(--hr-border)] bg-card"
    >
      {/* Panel Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--hr-border)] px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="rounded-[6px] bg-[var(--hr-warm)] px-2 py-0.5 font-semibold capitalize text-[var(--hr-forest)]">
            {item.content_type}
          </span>
          <span className="truncate font-mono text-[11px] text-[var(--hr-muted)]">
            {item.id.slice(0, 8)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            aria-label="Previous item"
            title="Previous item (K)"
            className="rounded-[7px] border border-[var(--hr-border)] p-1.5 hover:bg-[var(--hr-warm)] disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            aria-label="Next item"
            title="Next item (J)"
            className="rounded-[7px] border border-[var(--hr-border)] p-1.5 hover:bg-[var(--hr-warm)] disabled:opacity-35"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <Link
            href={`/human-review/${batchId}/${item.content_type}/${item.id}`}
            title="Open full-screen review"
            aria-label="Expand to full review"
            className="rounded-[7px] border border-[var(--hr-border)] p-1.5 hover:bg-[var(--hr-warm)]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={safeClose}
            aria-label="Close inspection panel"
            className="rounded-[7px] p-1.5 text-[var(--hr-muted)] hover:bg-[var(--hr-warm)] hover:text-[var(--hr-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
        {/* Image Preview */}
        {imgSrc ? (
          <div className="group relative overflow-hidden rounded-[12px] border border-[var(--hr-border)] bg-[var(--hr-warm)]">
            <img
              src={imgSrc}
              alt={item.title}
              referrerPolicy="no-referrer"
              className={`w-full object-cover ${item.content_type === "magazine" ? "max-h-72" : "aspect-[16/10]"}`}
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-[7px] bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Full image</span>
            </button>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center rounded-[12px] border border-dashed border-[var(--hr-border)] bg-[var(--hr-warm)] text-xs text-[var(--hr-muted)]">
            No image attached
          </div>
        )}

        {/* Editorial Title & Decision */}
        <div>
          <h2 className="font-editorial text-2xl font-semibold leading-snug text-[var(--hr-ink)]">
            {item.title}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--hr-muted)]">
            {item.suburb && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {item.suburb}
              </span>
            )}
            {item.category && <span>{item.category.replaceAll("-", " ")}</span>}
            <span>v{item.preparation_version}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                item.eligibility.qa_passed
                  ? "border-emerald-200 bg-emerald-50 text-[var(--hr-success)] dark:bg-emerald-950/40"
                  : "border-[var(--hr-border)] bg-[var(--hr-warm)] text-[var(--hr-muted)]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {item.eligibility.qa_passed
                  ? "A6 — Quality Assurance Passed"
                  : `Prep: ${item.preparation_status}`}
              </span>
            </span>

            {item.decision && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--hr-border)] bg-[var(--hr-warm)] px-2.5 py-0.5 font-medium capitalize">
                Decision: {item.decision.decision.replaceAll("_", " ")}
              </span>
            )}

            {item.is_published && item.published_url && (
              <a
                href={item.published_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-[var(--hr-success)] hover:underline"
              >
                <Globe className="h-3 w-3" />
                <span>Live on NV</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-[var(--hr-border)]">
          {(["overview", "content", "sources", "qa", "history"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`border-b-2 px-3 py-2 text-xs font-medium capitalize transition-colors ${
                tab === t
                  ? "border-[var(--hr-forest)] font-semibold text-[var(--hr-forest)]"
                  : "border-transparent text-[var(--hr-muted)] hover:text-[var(--hr-ink)]"
              }`}
            >
              {t}
              {t === "content" && isDirty ? " •" : ""}
            </button>
          ))}
        </div>

        {/* Tab: Overview */}
        {tab === "overview" && (
          <div className="space-y-4 text-sm">
            {item.eligibility.errors.length > 0 && (
              <div className="rounded-[10px] border border-rose-300 bg-rose-50/70 p-3 text-xs text-[var(--hr-destructive)] dark:bg-rose-950/30">
                {item.eligibility.errors.map((e) => (
                  <p key={e}>{e}</p>
                ))}
              </div>
            )}

            {item.eligibility.warnings.length > 0 && (
              <div className="rounded-[10px] border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                {item.eligibility.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--hr-muted)]">
                Description
              </h3>
              <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--hr-ink)]">
                {item.description || item.short_description || "No description provided."}
              </p>
            </div>

            {item.content_type === "event" && (
              <dl className="grid grid-cols-2 gap-3 rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3.5 text-xs">
                <div>
                  <dt className="text-[var(--hr-muted)]">Starts (Sydney)</dt>
                  <dd className="mt-0.5 font-medium">{formatAuFull(item.starts_at)}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Ends (Sydney)</dt>
                  <dd className="mt-0.5 font-medium">{formatAuFull(item.ends_at)}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Venue</dt>
                  <dd className="mt-0.5 font-medium">{item.venue || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Entry</dt>
                  <dd className="mt-0.5 font-medium">
                    {item.is_free ? "Free" : item.ticket_price != null ? `$${item.ticket_price}` : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Organiser</dt>
                  <dd className="mt-0.5 font-medium">{item.organizer || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Registration</dt>
                  <dd className="mt-0.5 truncate font-medium">
                    {item.ticket_url ? (
                      <a href={item.ticket_url} target="_blank" rel="noreferrer" className="text-[var(--hr-forest)] hover:underline">
                        Link ↗
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>
            )}

            {item.content_type === "business" && (
              <dl className="grid grid-cols-2 gap-3 rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3.5 text-xs">
                <div>
                  <dt className="text-[var(--hr-muted)]">Address</dt>
                  <dd className="mt-0.5 font-medium">{item.address || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Phone</dt>
                  <dd className="mt-0.5 font-medium">{item.phone || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Email</dt>
                  <dd className="mt-0.5 break-all font-medium">{item.email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Website</dt>
                  <dd className="mt-0.5 truncate font-medium">
                    {item.website_url ? (
                      <a href={item.website_url} target="_blank" rel="noreferrer" className="text-[var(--hr-forest)] hover:underline">
                        {item.website_url}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[var(--hr-muted)]">Operating Hours</dt>
                  <dd className="mt-0.5 font-medium">{item.operating_hours || "—"}</dd>
                </div>
              </dl>
            )}

            {item.content_type === "offer" && (
              <dl className="grid grid-cols-2 gap-3 rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3.5 text-xs">
                <div>
                  <dt className="text-[var(--hr-muted)]">Business</dt>
                  <dd className="mt-0.5 font-medium">{item.business_name || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Discount</dt>
                  <dd className="mt-0.5 font-medium">{item.discount_info || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Expires</dt>
                  <dd className="mt-0.5 font-medium">{formatAuFull(item.expires_at)}</dd>
                </div>
                <div>
                  <dt className="text-[var(--hr-muted)]">Terms</dt>
                  <dd className="mt-0.5 font-medium">{item.offer_terms || "—"}</dd>
                </div>
              </dl>
            )}

            {item.content_type === "magazine" && (
              <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-3 rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3.5 text-xs">
                  <div>
                    <dt className="text-[var(--hr-muted)]">Issue</dt>
                    <dd className="mt-0.5 font-medium">
                      {item.month} {item.year}
                      {item.edition_number != null ? ` (#${item.edition_number})` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--hr-muted)]">Lead Feature</dt>
                    <dd className="mt-0.5 font-medium">{item.feature || "—"}</dd>
                  </div>
                </dl>
                {item.pdf_url && <MagazinePdfViewer pdfUrl={item.pdf_url} title={item.title} />}
              </div>
            )}
          </div>
        )}

        {/* Tab: Content (Editable) */}
        {tab === "content" && (
          <form onSubmit={handleSaveEdits} className="space-y-4">
            {item.content_type !== "magazine" && (
              <ImageUploader
                type={item.content_type}
                recordId={item.id}
                imagePath={item.image_path}
                storedImageUrl={item.stored_image_url}
                externalImageUrl={item.image_url}
                onUpdated={() => {
                  onSavedContent();
                }}
              />
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold">
                {item.content_type === "business" ? "Business Name" : "Title"} *
              </span>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold">Category</span>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                />
              </label>

              {item.content_type !== "magazine" && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Suburb</span>
                  <input
                    value={suburb}
                    onChange={(e) => setSuburb(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
              )}
            </div>

            {item.content_type === "event" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Venue</span>
                  <input
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Address</span>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
              </div>
            )}

            {item.content_type === "business" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Phone</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Email</span>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
                <label className="col-span-2 block space-y-1.5">
                  <span className="text-xs font-semibold">Website URL</span>
                  <input
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
              </div>
            )}

            {item.content_type === "offer" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Discount</span>
                  <input
                    value={discountInfo}
                    onChange={(e) => setDiscountInfo(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">Terms</span>
                  <input
                    value={offerTerms}
                    onChange={(e) => setOfferTerms(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </label>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold">Description</span>
              <textarea
                rows={4}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                className="w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 py-2 text-sm leading-relaxed focus:border-[var(--hr-forest)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold">Source URL</span>
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
              />
            </label>

            {saveError && <p className="text-xs font-medium text-[var(--hr-destructive)]">{saveError}</p>}
            {saveMessage && <p className="text-xs font-medium text-[var(--hr-success)]">{saveMessage}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={saving || !isDirty}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-4 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-45"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Save changes"}</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab: Sources */}
        {tab === "sources" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3.5 space-y-2">
              <p className="font-semibold text-[var(--hr-ink)]">Primary Source URL</p>
              {item.source_url ? (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 break-all text-[var(--hr-forest)] hover:underline"
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.source_url}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                <p className="text-[var(--hr-muted)]">No source URL recorded.</p>
              )}
            </div>

            {item.original_snapshot && (
              <div className="rounded-[10px] border border-[var(--hr-border)] p-3.5 space-y-1.5">
                <p className="font-semibold text-[var(--hr-ink)]">Original Discovered Snapshot</p>
                <p className="whitespace-pre-wrap leading-relaxed text-[var(--hr-muted)]">
                  {String(item.original_snapshot.description ?? "—")}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab: QA */}
        {tab === "qa" && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3.5">
              <div>
                <p className="font-semibold text-[var(--hr-ink)]">
                  A6 — Quality Assurance: {item.qa.status.replaceAll("_", " ")}
                </p>
                <p className="mt-0.5 text-[var(--hr-muted)]">
                  {item.qa.agent_id ? `Verified by ${item.qa.agent_id}` : "Independent A6 QA record not attached"}
                  {item.qa.checked_at ? ` · ${formatAuFull(item.qa.checked_at)}` : ""}
                </p>
              </div>
              {item.qa.score !== null && (
                <span className="text-base font-bold text-[var(--hr-success)] tabular-nums">
                  {item.qa.score}/100
                </span>
              )}
            </div>

            {item.qa.checks.length > 0 ? (
              <div className="space-y-2">
                {item.qa.checks.map((c, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    {c.status === "passed" ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hr-success)]" />
                    ) : c.status === "failed" ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hr-destructive)]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hr-muted)]" />
                    )}
                    <div>
                      <p className="font-medium">{c.label}</p>
                      {c.note && <p className="text-[var(--hr-muted)]">{c.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[var(--hr-muted)]">
                Detailed per-check QA breakdown was not recorded for this item.
              </p>
            )}
          </div>
        )}

        {/* Tab: History */}
        {tab === "history" && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-3.5 w-3.5 text-[var(--hr-muted)]" />
              <span>Created by {item.created_by} · {formatAuFull(item.created_at)}</span>
            </div>
            {item.prepared_at && (
              <div className="flex items-center gap-2.5">
                <Clock className="h-3.5 w-3.5 text-[var(--hr-muted)]" />
                <span>Prepared {item.prepared_by ? `by ${item.prepared_by} ` : ""}· {formatAuFull(item.prepared_at)}</span>
              </div>
            )}
            {item.decision && (
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--hr-forest)]" />
                <span>
                  Human decision: <strong className="capitalize">{item.decision.decision.replaceAll("_", " ")}</strong>
                  {item.decision.reviewer_name ? ` by ${item.decision.reviewer_name}` : ""} ·{" "}
                  {formatAuFull(item.decision.reviewed_at)}
                </span>
              </div>
            )}
            {item.published_at && (
              <div className="flex items-center gap-2.5">
                <Globe className="h-3.5 w-3.5 text-[var(--hr-success)]" />
                <span>Published to Neighbourhood Voice · {formatAuFull(item.published_at)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Panel Footer Actions */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--hr-border)] bg-card px-5 py-3.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onReject(item)}
            className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-rose-300 px-3 text-xs font-medium text-[var(--hr-destructive)] hover:bg-rose-50 disabled:opacity-50"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Reject</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onRequestRevision(item)}
            className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--hr-border)] px-3 text-xs font-medium hover:bg-[var(--hr-warm)] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Revision</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onDefer(item)}
            className="inline-flex h-9 items-center rounded-[8px] px-2.5 text-xs font-medium text-[var(--hr-muted)] hover:bg-[var(--hr-warm)] disabled:opacity-50"
          >
            Defer
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onApprove(item, false)}
            className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--hr-forest)] px-3 text-xs font-semibold text-[var(--hr-forest)] hover:bg-[var(--hr-warm)] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Approve</span>
          </button>

          {hasNext && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onApprove(item, true)}
              className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-[var(--hr-forest)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
            >
              <span>Approve &amp; Next</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Image Lightbox */}
      {lightboxOpen && imgSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setLightboxOpen(false)}
        >
          <img src={imgSrc} alt={item.title} referrerPolicy="no-referrer" className="max-h-[90dvh] max-w-[90vw] rounded-[12px] object-contain" />
        </div>
      )}
    </aside>
  );
}
