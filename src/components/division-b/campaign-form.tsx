"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import {
  CAMPAIGN_PLATFORMS,
  countRequestedDeliverables,
  type CampaignPlatform,
  type CampaignType,
  type DivBCampaignRecord
} from "@/types/division-b";
import { divBFetch } from "./shared";

interface CampaignFormProps {
  mode: "create" | "edit";
  initial?: DivBCampaignRecord;
}

const STEPS = ["Basics", "Requirements", "Targeting & Tone", "Review"] as const;

export function CampaignForm({ mode, initial }: CampaignFormProps) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [campaignType, setCampaignType] = useState<CampaignType>(initial?.campaign_type ?? "social");
  const [platforms, setPlatforms] = useState<CampaignPlatform[]>(
    initial?.platforms ?? (initial?.campaign_type === "newsletter" ? ["newsletter"] : ["facebook", "instagram"])
  );
  const [eventPosts, setEventPosts] = useState(initial?.requirements?.event_posts ?? 3);
  const [businessPosts, setBusinessPosts] = useState(initial?.requirements?.business_posts ?? 2);
  const [offerPosts, setOfferPosts] = useState(initial?.requirements?.offer_posts ?? 1);
  const [newsletterEditions, setNewsletterEditions] = useState(initial?.requirements?.newsletter_editions ?? 1);
  const [suburbsText, setSuburbsText] = useState((initial?.requirements?.suburbs ?? []).join(", "));
  const [tone, setTone] = useState(initial?.requirements?.tone ?? "Warm, practical Australian English");
  const [targetAudience, setTargetAudience] = useState(initial?.requirements?.target_audience ?? "Eastern Suburbs locals");
  const [allowSourceReuse, setAllowSourceReuse] = useState(Boolean(initial?.requirements?.allow_source_reuse));
  const [imageRequired, setImageRequired] = useState(initial?.requirements?.creative_requirements?.image_required ?? true);
  const [carouselAllowed, setCarouselAllowed] = useState(initial?.requirements?.creative_requirements?.carousel_allowed ?? true);
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [status, setStatus] = useState<"draft" | "active">(
    initial?.status === "active" ? "active" : "draft"
  );

  function togglePlatform(p: CampaignPlatform) {
    setPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  }

  function handleTypeChange(next: CampaignType) {
    setCampaignType(next);
    if (next === "newsletter") {
      setPlatforms(["newsletter"]);
    } else if (platforms.length === 1 && platforms[0] === "newsletter") {
      setPlatforms(["facebook", "instagram"]);
    }
  }

  const requirements =
    campaignType === "newsletter"
      ? {
          newsletter_editions: newsletterEditions,
          suburbs: suburbsText.split(",").map((s) => s.trim()).filter(Boolean),
          tone: tone.trim() || undefined,
          target_audience: targetAudience.trim() || undefined,
          allow_source_reuse: allowSourceReuse,
          sections: ["introduction", "events", "businesses", "offers"]
        }
      : {
          event_posts: eventPosts,
          business_posts: businessPosts,
          offer_posts: offerPosts,
          suburbs: suburbsText.split(",").map((s) => s.trim()).filter(Boolean),
          tone: tone.trim() || undefined,
          target_audience: targetAudience.trim() || undefined,
          allow_source_reuse: allowSourceReuse,
          creative_requirements: {
            image_required: imageRequired,
            carousel_allowed: carouselAllowed
          }
        };

  const totalDeliverables = countRequestedDeliverables(campaignType, requirements);

  async function save() {
    setError(null);
    if (!name.trim()) {
      setError("Campaign name is required.");
      setStep(0);
      return;
    }
    if (platforms.length === 0) {
      setError("Select at least one target platform.");
      setStep(1);
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "create") {
        const created = await divBFetch<DivBCampaignRecord>("/api/ops/division-b/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            campaign_type: campaignType,
            requirements,
            platforms,
            instructions: instructions.trim() || null,
            status
          })
        });
        router.push(`/division-b/campaigns/${created.id}`);
        router.refresh();
      } else if (initial) {
        await divBFetch<DivBCampaignRecord>(`/api/ops/division-b/campaigns/${initial.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            requirements,
            platforms,
            instructions: instructions.trim() || null,
            status
          })
        });
        router.push(`/division-b/campaigns/${initial.id}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save campaign.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, idx) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => setStep(idx)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                step === idx
                  ? "border-[var(--hr-forest)] bg-[var(--hr-forest)] text-white"
                  : idx < step
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                    : "border-border bg-card text-muted-foreground"
              }`}
            >
              <span className="tabular-nums">{idx + 1}.</span>
              <span>{label}</span>
            </button>
          </li>
        ))}
      </ol>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="rounded-2xl border bg-card p-6 space-y-5">
        {step === 0 && (
          <>
            <div>
              <label className="block text-sm font-medium">Campaign name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekly Eastern Suburbs Guide"
                className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this recurring campaign covers and why it runs."
                className="mt-1.5 w-full rounded-xl border bg-background p-3 text-sm outline-none"
              />
            </div>
            {mode === "create" && (
              <div>
                <span className="block text-sm font-medium">Campaign type</span>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {(["social", "newsletter"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleTypeChange(t)}
                      className={`rounded-xl border p-4 text-left transition ${
                        campaignType === t
                          ? "border-[var(--hr-forest)] bg-emerald-50/50 dark:bg-emerald-950/30"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <p className="font-semibold capitalize">{t} campaign</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t === "social"
                          ? "Planned by Harper (B1), produced by Lisa (B2–B3)."
                          : "Planned by Olivia (B4), drafted by Olivia (B5)."}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <>
            {campaignType === "social" ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium">Event posts</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={eventPosts}
                    onChange={(e) => setEventPosts(Number(e.target.value))}
                    className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">Business posts</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={businessPosts}
                    onChange={(e) => setBusinessPosts(Number(e.target.value))}
                    className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">Offer posts</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={offerPosts}
                    onChange={(e) => setOfferPosts(Number(e.target.value))}
                    className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm tabular-nums"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium">Newsletter editions per run</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={newsletterEditions}
                  onChange={(e) => setNewsletterEditions(Number(e.target.value))}
                  className="mt-1.5 h-11 w-40 rounded-xl border bg-background px-3.5 text-sm tabular-nums"
                />
              </div>
            )}

            <div className="rounded-xl bg-muted/60 px-4 py-3 text-sm">
              Total deliverables requested per run:{" "}
              <strong className="tabular-nums">{totalDeliverables}</strong>
            </div>

            <div>
              <span className="block text-sm font-medium">Target platforms</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {CAMPAIGN_PLATFORMS.filter((p) =>
                  campaignType === "newsletter" ? p === "newsletter" : p !== "newsletter"
                ).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-semibold capitalize transition ${
                      platforms.includes(p)
                        ? "border-ink bg-ink text-white"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {campaignType === "social" && (
              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={imageRequired} onChange={(e) => setImageRequired(e.target.checked)} />
                  Image required (Cloudinary MCP)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={carouselAllowed} onChange={(e) => setCarouselAllowed(e.target.checked)} />
                  Carousels allowed
                </label>
              </div>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <label className="block text-sm font-medium">Target suburbs (comma-separated)</label>
              <input
                value={suburbsText}
                onChange={(e) => setSuburbsText(e.target.value)}
                placeholder="Coogee, Randwick, Maroubra, Malabar"
                className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium">Tone &amp; voice</label>
                <input
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Target audience</label>
                <input
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border bg-background px-3.5 text-sm"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={allowSourceReuse} onChange={(e) => setAllowSourceReuse(e.target.checked)} />
              Allow reusing previously featured Division A records
            </label>
            <div>
              <label className="block text-sm font-medium">Additional editorial instructions</label>
              <textarea
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Guidelines passed to Harper/Lisa/Olivia via campaign_snapshot."
                className="mt-1.5 w-full rounded-xl border bg-background p-3 text-sm"
              />
            </div>
          </>
        )}

        {step === 3 && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border bg-muted/30 p-3.5">
                <p className="text-xs text-muted-foreground">Name</p>
                <p className="mt-0.5 font-semibold">{name || "—"}</p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-3.5">
                <p className="text-xs text-muted-foreground">Type &amp; platforms</p>
                <p className="mt-0.5 font-semibold capitalize">
                  {campaignType} · {platforms.join(", ") || "—"}
                </p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-3.5">
                <p className="text-xs text-muted-foreground">Deliverables per run</p>
                <p className="mt-0.5 font-semibold tabular-nums">{totalDeliverables}</p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-3.5">
                <p className="text-xs text-muted-foreground">Suburbs</p>
                <p className="mt-0.5 font-semibold">{suburbsText || "All eligible suburbs"}</p>
              </div>
            </div>
            <div>
              <span className="block text-sm font-medium">Initial lifecycle status</span>
              <div className="mt-2 flex gap-3">
                {(["draft", "active"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-semibold capitalize ${
                      status === s ? "border-ink bg-ink text-white" : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Saving a campaign never automatically launches a run. Start a run explicitly from the campaign page.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (step === 0 ? router.back() : setStep(step - 1))}
          className="inline-flex h-10 items-center gap-2 rounded-xl border bg-card px-4 text-sm font-medium hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          {step === 0 ? "Cancel" : "Back"}
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => setStep(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:opacity-90"
          >
            Next
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void save()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hr-forest)] px-5 text-sm font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {submitting ? "Saving..." : mode === "create" ? "Save campaign" : "Save changes"}
          </button>
        )}
      </div>
    </div>
  );
}
