"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Facebook,
  Instagram,
  Layers,
  Mail,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Store,
  Tag,
  Users,
  X
} from "lucide-react";
import {
  CONTENT_FORMAT_REGISTRY,
  CONTENT_MODES,
  SELECTION_MODES,
  getCompatibleFormats,
  getTemplateBadgeLabel,
  type ContentFormat,
  type ContentMode,
  type SelectionMode
} from "@/lib/division-b/content-formats";
import { socialAssets } from "@/lib/hive/social-media-assets";
import {
  type CampaignDeliverableConfig,
  type CampaignPlatform,
  type CampaignType,
  type DivBCampaignRecord,
  type DivBEligibleSourceRecord
} from "@/types/division-b";
import { LiveCampaignPreview } from "./campaign-preview";
import { divBFetch } from "./shared";

interface CampaignFormProps {
  mode: "create" | "edit";
  initial?: DivBCampaignRecord;
}

const STEPS = [
  { id: 0, label: "Campaign setup", icon: Sparkles },
  { id: 1, label: "Content requirements", icon: Layers },
  { id: 2, label: "Audience & targeting", icon: Users },
  { id: 3, label: "Review & save", icon: Check }
] as const;

const TONE_SUGGESTIONS = [
  "Warm and community-focused",
  "Friendly and conversational",
  "Professional and informative",
  "Energetic and promotional"
] as const;

const AUDIENCE_SUGGESTIONS = [
  "Eastern Suburbs locals",
  "Families",
  "Local business customers",
  "Community event attendees"
] as const;

function ToggleSwitch({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-4 rounded-[12px] border p-4 text-left transition ${
        checked
          ? "border-[#173F2D]/40 bg-[#DDE7D9]/35"
          : "border-[#DADFD6] bg-[#FFFEFA] hover:bg-[#F8F5EE]"
      }`}
    >
      <div>
        <p className="text-[14px] font-semibold text-[#212A24]">{label}</p>
        <p className="mt-0.5 text-[12.5px] text-[#667069]">{description}</p>
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[#173F2D]" : "bg-[#CBD1C8]"
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 h-[18px] w-[18px] transform rounded-full bg-[#FFFEFA] shadow transition-transform ${
            checked ? "translate-x-[22px]" : "translate-x-[3px]"
          }`}
        />
      </span>
    </button>
  );
}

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
  const [contentMode, setContentMode] = useState<ContentMode>(
    initial?.requirements?.content_mode ?? "individual"
  );
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(
    initial?.requirements?.selection_mode ?? "automatic"
  );
  const [editorialDeliverables, setEditorialDeliverables] = useState<CampaignDeliverableConfig[]>(
    initial?.requirements?.deliverables ?? [
      {
        key: "themed-guide-1",
        format: "themed_guide",
        quantity: 1,
        theme: "",
        template_id: "T03",
        records_per_post: { min: 3, max: 6 }
      }
    ]
  );
  const [eventPosts, setEventPosts] = useState(initial?.requirements?.event_posts ?? 3);
  const [businessPosts, setBusinessPosts] = useState(initial?.requirements?.business_posts ?? 2);
  const [offerPosts, setOfferPosts] = useState(initial?.requirements?.offer_posts ?? 1);
  const [newsletterEditions, setNewsletterEditions] = useState(initial?.requirements?.newsletter_editions ?? 1);
  const [suburbs, setSuburbs] = useState<string[]>(initial?.requirements?.suburbs ?? []);
  const [suburbQuery, setSuburbQuery] = useState("");
  const [tone, setTone] = useState(initial?.requirements?.tone ?? "Warm and community-focused");
  const [targetAudience, setTargetAudience] = useState(initial?.requirements?.target_audience ?? "Eastern Suburbs locals");
  const [allowSourceReuse, setAllowSourceReuse] = useState(Boolean(initial?.requirements?.allow_source_reuse));
  const [imageRequired, setImageRequired] = useState(initial?.requirements?.creative_requirements?.image_required ?? true);
  const [carouselAllowed, setCarouselAllowed] = useState(initial?.requirements?.creative_requirements?.carousel_allowed ?? true);
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [status, setStatus] = useState<"draft" | "active">(
    initial?.status === "active" ? "active" : "draft"
  );

  // Pull real eligible suburbs from Supabase v_eligible_sources
  const { data: eligibleData } = useQuery<{ sources: DivBEligibleSourceRecord[] }>({
    queryKey: ["divb-builder-suburbs"],
    queryFn: () => divBFetch("/api/ops/division-b/eligible-sources?limit=200"),
    staleTime: 60_000,
    retry: false
  });

  const availableSuburbs = useMemo(() => {
    const set = new Set<string>();
    for (const s of eligibleData?.sources ?? []) {
      if (s.suburb && s.suburb.trim()) set.add(s.suburb.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [eligibleData]);

  const filteredSuburbs = useMemo(() => {
    const q = suburbQuery.trim().toLowerCase();
    return availableSuburbs.filter(
      (sub) => !suburbs.includes(sub) && (!q || sub.toLowerCase().includes(q))
    );
  }, [availableSuburbs, suburbs, suburbQuery]);

  function addSuburb(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (suburbs.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSuburbQuery("");
      return;
    }
    setSuburbs((prev) => [...prev, trimmed]);
    setSuburbQuery("");
  }

  function removeSuburb(target: string) {
    setSuburbs((prev) => prev.filter((s) => s !== target));
  }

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

  function clampQty(val: number, min = 0, max = 50) {
    if (!Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, Math.round(val)));
  }

  function addDeliverable(format: ContentFormat = "themed_guide") {
    const meta = CONTENT_FORMAT_REGISTRY[format];
    setEditorialDeliverables((prev) => [
      ...prev,
      {
        key: `${format}-${prev.length + 1}`,
        format,
        quantity: 1,
        theme: "",
        template_id: meta.templateId,
        records_per_post: { min: meta.minRecords, max: meta.maxRecords }
      }
    ]);
  }

  function updateDeliverable(index: number, patch: Partial<CampaignDeliverableConfig>) {
    setEditorialDeliverables((prev) =>
      prev.map((d, i) => {
        if (i !== index) return d;
        const next = { ...d, ...patch };
        if (patch.format) {
          const meta = CONTENT_FORMAT_REGISTRY[patch.format];
          next.template_id = meta.templateId;
          next.records_per_post = { min: meta.minRecords, max: meta.maxRecords };
        }
        return next;
      })
    );
  }

  function removeDeliverable(index: number) {
    setEditorialDeliverables((prev) => prev.filter((_, i) => i !== index));
  }

  const requirements =
    campaignType === "newsletter"
      ? {
          newsletter_editions: newsletterEditions,
          suburbs,
          tone: tone.trim() || undefined,
          target_audience: targetAudience.trim() || undefined,
          allow_source_reuse: allowSourceReuse,
          sections: ["introduction", "events", "businesses", "offers"]
        }
      : {
          content_mode: contentMode,
          selection_mode: selectionMode,
          deliverables: contentMode === "individual" ? undefined : editorialDeliverables,
          event_posts: contentMode === "curated" ? 0 : eventPosts,
          business_posts: contentMode === "curated" ? 0 : businessPosts,
          offer_posts: contentMode === "curated" ? 0 : offerPosts,
          suburbs,
          tone: tone.trim() || undefined,
          target_audience: targetAudience.trim() || undefined,
          allow_source_reuse: allowSourceReuse,
          creative_requirements: {
            image_required: imageRequired,
            carousel_allowed: carouselAllowed
          }
        };

  const totalSocial =
    (contentMode === "curated" ? 0 : eventPosts + businessPosts + offerPosts) +
    (contentMode === "individual"
      ? 0
      : editorialDeliverables.reduce((sum, d) => sum + d.quantity, 0));
  const totalDeliverables = campaignType === "newsletter" ? newsletterEditions : totalSocial;

  function goNext() {
    setError(null);
    if (step === 0 && !name.trim()) {
      setError("Please enter a campaign name before continuing.");
      return;
    }
    if (step === 1 && platforms.length === 0) {
      setError("Please select at least one platform.");
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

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
    <div className="space-y-6">
      {/* Connected 4-Step Progress Navigation */}
      <nav aria-label="Campaign builder steps" className="overflow-x-auto pb-1">
        <ol className="flex min-w-[540px] items-center gap-2">
          {STEPS.map((st, idx) => {
            const Icon = st.icon;
            const isCurrent = step === idx;
            const isCompleted = idx < step;
            return (
              <li key={st.id} className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(idx)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-[12px] border px-3.5 py-2.5 text-left text-[13px] font-semibold transition ${
                    isCurrent
                      ? "border-[#173F2D] bg-[#173F2D] text-[#F8F5EE] shadow-sm"
                      : isCompleted
                        ? "border-[#42604C]/40 bg-[#DDE7D9] text-[#173F2D] hover:bg-[#D1DFCB]"
                        : "border-[#DADFD6] bg-[#FFFEFA] text-[#667069] hover:bg-[#F8F5EE]"
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                      isCurrent
                        ? "bg-[#D8A64B] text-[#212A24]"
                        : isCompleted
                          ? "bg-[#173F2D] text-[#F8F5EE]"
                          : "bg-[#EEF0EA] text-[#667069]"
                    }`}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <span className="truncate">{st.label}</span>
                </button>
                {idx < STEPS.length - 1 && (
                  <span aria-hidden="true" className="h-px w-3 shrink-0 bg-[#DADFD6]" />
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {error && (
        <div
          role="alert"
          className="rounded-[12px] border border-[#B54747]/40 bg-[#F9ECEC] px-4 py-3 text-[13.5px] font-medium text-[#8C2F2F]"
        >
          {error}
        </div>
      )}

      {/* Main 68% / 32% Two-Column Studio Workspace */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="rounded-[16px] border border-[#DADFD6] bg-[#FFFEFA] p-6 shadow-[0_4px_18px_rgba(23,63,45,0.04)] space-y-6">
          {/* STEP 1 — CAMPAIGN SETUP */}
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="hive-serif text-[22px] font-bold text-[#212A24]">Campaign setup</h2>
                <p className="mt-1 text-[13.5px] text-[#667069]">
                  Give your campaign a clear name and choose what your AI team will produce.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="camp-name" className="block text-[14px] font-semibold text-[#212A24]">
                    Campaign name
                  </label>
                  <input
                    id="camp-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Weekly Eastern Suburbs Guide"
                    className="mt-1.5 h-12 w-full rounded-[10px] border border-[#DADFD6] bg-[#F8F5EE]/50 px-4 text-[15px] text-[#212A24] placeholder:text-[#8E9690] focus:border-[#173F2D] focus:bg-[#FFFEFA]"
                  />
                </div>

                <div>
                  <label htmlFor="camp-desc" className="block text-[14px] font-semibold text-[#212A24]">
                    Description
                  </label>
                  <textarea
                    id="camp-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="A weekly round-up of local events, businesses and offers across Sydney's Eastern Suburbs."
                    className="mt-1.5 w-full rounded-[10px] border border-[#DADFD6] bg-[#F8F5EE]/50 p-3.5 text-[14.5px] leading-relaxed text-[#212A24] placeholder:text-[#8E9690] focus:border-[#173F2D] focus:bg-[#FFFEFA]"
                  />
                </div>
              </div>

              {mode === "create" && (
                <div>
                  <p className="mb-2.5 text-[14px] font-semibold text-[#212A24]">Campaign type</p>
                  <div className="grid gap-4 sm:grid-cols-2" role="radiogroup" aria-label="Campaign type">
                    {/* Social Media Card */}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={campaignType === "social"}
                      onClick={() => handleTypeChange("social")}
                      className={`group flex flex-col overflow-hidden rounded-[14px] border-2 text-left transition ${
                        campaignType === "social"
                          ? "border-[#173F2D] bg-[#DDE7D9]/35 shadow-[0_6px_18px_rgba(23,63,45,0.10)]"
                          : "border-[#DADFD6] bg-[#FFFEFA] hover:border-[#42604C]/50"
                      }`}
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden">
                        <img
                          src={socialAssets.team.lisa.artwork}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                        <span
                          className={`absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full border-2 ${
                            campaignType === "social"
                              ? "border-[#173F2D] bg-[#173F2D] text-[#F8F5EE]"
                              : "border-white/90 bg-white/70"
                          }`}
                        >
                          {campaignType === "social" && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="hive-serif text-[17px] font-bold text-[#212A24]">
                            Social Media Campaign
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Instagram className="h-4 w-4 text-[#8E3C63]" aria-hidden="true" />
                            <Facebook className="h-4 w-4 text-[#2D588A]" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-1 text-[12.5px] leading-snug text-[#667069]">
                          Create engaging social media content for Facebook and Instagram.
                        </p>
                        <div className="mt-auto flex items-center gap-2 pt-3">
                          <div className="flex -space-x-2">
                            <img
                              src={socialAssets.team.harper.avatar}
                              alt="Harper"
                              className="h-7 w-7 rounded-full border-2 border-[#FFFEFA] object-cover"
                            />
                            <img
                              src={socialAssets.team.lisa.avatar}
                              alt="Lisa"
                              className="h-7 w-7 rounded-full border-2 border-[#FFFEFA] object-cover"
                            />
                          </div>
                          <span className="text-[11.5px] font-medium text-[#42604C]">
                            Harper (B1) · Lisa (B2–B3)
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Newsletter Card */}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={campaignType === "newsletter"}
                      onClick={() => handleTypeChange("newsletter")}
                      className={`group flex flex-col overflow-hidden rounded-[14px] border-2 text-left transition ${
                        campaignType === "newsletter"
                          ? "border-[#173F2D] bg-[#DDE7D9]/35 shadow-[0_6px_18px_rgba(23,63,45,0.10)]"
                          : "border-[#DADFD6] bg-[#FFFEFA] hover:border-[#42604C]/50"
                      }`}
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden">
                        <img
                          src={socialAssets.team.olivia.artwork}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                        <span
                          className={`absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full border-2 ${
                            campaignType === "newsletter"
                              ? "border-[#173F2D] bg-[#173F2D] text-[#F8F5EE]"
                              : "border-white/90 bg-white/70"
                          }`}
                        >
                          {campaignType === "newsletter" && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="hive-serif text-[17px] font-bold text-[#212A24]">
                            Newsletter Campaign
                          </span>
                          <Mail className="h-4 w-4 text-[#173F2D]" aria-hidden="true" />
                        </div>
                        <p className="mt-1 text-[12.5px] leading-snug text-[#667069]">
                          Create curated email newsletters for local subscribers.
                        </p>
                        <div className="mt-auto flex items-center gap-2 pt-3">
                          <img
                            src={socialAssets.team.olivia.avatar}
                            alt="Olivia"
                            className="h-7 w-7 rounded-full border-2 border-[#FFFEFA] object-cover"
                          />
                          <span className="text-[11.5px] font-medium text-[#42604C]">
                            Olivia — planning &amp; drafting (B4–B5)
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2 — CONTENT REQUIREMENTS */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="hive-serif text-[22px] font-bold text-[#212A24]">Content requirements</h2>
                <p className="mt-1 text-[13.5px] text-[#667069]">
                  {campaignType === "social"
                    ? "Choose how many posts each run should create and which platforms to target."
                    : "Choose how many newsletter editions each run should draft."}
                </p>
              </div>

              {campaignType === "social" ? (
                <>
                  {/* Campaign Content Mode */}
                  <div className="space-y-2.5">
                    <p className="text-[14px] font-semibold text-[#212A24]">Campaign content mode</p>
                    <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Campaign content mode">
                      {CONTENT_MODES.map((m) => {
                        const active = contentMode === m;
                        const label =
                          m === "individual"
                            ? "Individual posts"
                            : m === "curated"
                              ? "Curated editorial"
                              : "Mixed campaign";
                        const desc =
                          m === "individual"
                            ? "One source record per post."
                            : m === "curated"
                              ? "Combine records into guides."
                              : "Both individual & guides.";
                        return (
                          <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setContentMode(m)}
                            className={`rounded-[12px] border-2 p-3 text-left transition ${
                              active
                                ? "border-[#173F2D] bg-[#DDE7D9]/40"
                                : "border-[#DADFD6] bg-[#FFFEFA] hover:bg-[#F8F5EE]"
                            }`}
                          >
                            <p className="text-[13.5px] font-bold text-[#212A24]">{label}</p>
                            <p className="mt-0.5 text-[11.5px] text-[#667069]">{desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Source Selection Mode */}
                  <div className="space-y-2">
                    <p className="text-[13.5px] font-semibold text-[#212A24]">Source selection</p>
                    <div className="flex flex-wrap gap-2">
                      {SELECTION_MODES.map((sm) => (
                        <button
                          key={sm}
                          type="button"
                          onClick={() => setSelectionMode(sm)}
                          className={`rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
                            selectionMode === sm
                              ? "border-[#173F2D] bg-[#173F2D] text-[#F8F5EE]"
                              : "border-[#DADFD6] bg-[#FFFEFA] text-[#42604C] hover:bg-[#F8F5EE]"
                          }`}
                        >
                          {sm === "automatic" ? "AI curated" : sm === "manual" ? "Manual selection" : "Hybrid selection"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Curated Editorial Deliverables Builder (curated / mixed) */}
                  {contentMode !== "individual" && (
                    <div className="space-y-3 rounded-[14px] border border-[#DADFD6] bg-[#F8F5EE] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[14px] font-semibold text-[#212A24]">Curated editorial deliverables</p>
                          <p className="text-[12px] text-[#667069]">
                            Each guide combines multiple verified records into one coordinated publication.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addDeliverable("themed_guide")}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#173F2D]/40 bg-[#FFFEFA] px-3 text-[12px] font-semibold text-[#173F2D] hover:bg-[#DDE7D9]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add guide
                        </button>
                      </div>

                      {editorialDeliverables.length === 0 ? (
                        <p className="py-3 text-center text-xs text-[#667069]">
                          No curated guides added yet. Click &ldquo;Add guide&rdquo; above.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {editorialDeliverables.map((item, idx) => {
                            const meta = CONTENT_FORMAT_REGISTRY[item.format];
                            const formats = getCompatibleFormats("curated");
                            return (
                              <div
                                key={`${item.key}-${idx}`}
                                className="grid gap-2.5 rounded-[10px] border border-[#DADFD6] bg-[#FFFEFA] p-3 sm:grid-cols-[1fr_92px_auto] sm:items-start"
                              >
                                <div className="space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      aria-label="Content format"
                                      value={item.format}
                                      onChange={(e) => updateDeliverable(idx, { format: e.target.value as ContentFormat })}
                                      className="h-9 rounded-[8px] border border-[#DADFD6] bg-[#F8F5EE]/60 px-2.5 text-[13px] font-semibold text-[#212A24]"
                                    >
                                      {formats.map((f) => (
                                        <option key={f.id} value={f.id}>{f.label}</option>
                                      ))}
                                    </select>
                                    <span
                                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                        meta.templateStatus === "needs_approval"
                                          ? "bg-[#FBF4E4] text-[#7D5714] border border-[#D8A64B]/50"
                                          : "bg-[#DDE7D9] text-[#173F2D]"
                                      }`}
                                    >
                                      {getTemplateBadgeLabel(meta)}
                                    </span>
                                  </div>
                                  <input
                                    value={item.theme ?? ""}
                                    onChange={(e) => updateDeliverable(idx, { theme: e.target.value })}
                                    placeholder={meta.defaultThemePlaceholder}
                                    className="h-9 w-full rounded-[8px] border border-[#DADFD6] bg-[#FFFEFA] px-3 text-[12.5px]"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label="Decrease guide quantity"
                                    onClick={() => updateDeliverable(idx, { quantity: clampQty(item.quantity - 1, 1, 10) })}
                                    className="grid h-9 w-8 place-items-center rounded-[6px] border border-[#DADFD6] bg-[#F8F5EE]"
                                  >
                                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <span className="hive-mono w-6 text-center text-[15px] font-bold text-[#173F2D]">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Increase guide quantity"
                                    onClick={() => updateDeliverable(idx, { quantity: clampQty(item.quantity + 1, 1, 10) })}
                                    className="grid h-9 w-8 place-items-center rounded-[6px] border border-[#DADFD6] bg-[#F8F5EE]"
                                  >
                                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  aria-label="Remove guide"
                                  onClick={() => removeDeliverable(idx)}
                                  className="grid h-9 w-9 place-items-center rounded-[6px] text-[#8C2F2F] hover:bg-[#F9ECEC]"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {contentMode !== "curated" && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    {[
                      {
                        label: "Event posts",
                        value: eventPosts,
                        set: setEventPosts,
                        icon: Calendar,
                        image: socialAssets.team.lisa.artwork,
                        accent: "bg-[#173F2D] text-[#F8F5EE]"
                      },
                      {
                        label: "Business posts",
                        value: businessPosts,
                        set: setBusinessPosts,
                        icon: Store,
                        image: socialAssets.team.olivia.artwork,
                        accent: "bg-[#42604C] text-[#F8F5EE]"
                      },
                      {
                        label: "Offer posts",
                        value: offerPosts,
                        set: setOfferPosts,
                        icon: Tag,
                        image: socialAssets.team.harper.artwork,
                        accent: "bg-[#D8A64B] text-[#212A24]"
                      }
                    ].map((cat) => {
                      const Icon = cat.icon;
                      return (
                        <div
                          key={cat.label}
                          className="overflow-hidden rounded-[14px] border border-[#DADFD6] bg-[#FFFEFA] shadow-sm"
                        >
                          <div className="relative h-24 overflow-hidden">
                            <img src={cat.image} alt="" aria-hidden="true" className="h-full w-full object-cover" />
                            <span className={`absolute left-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-[8px] shadow ${cat.accent}`}>
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                          <div className="p-3.5">
                            <p className="text-[13.5px] font-semibold text-[#212A24]">{cat.label}</p>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                aria-label={`Decrease ${cat.label}`}
                                onClick={() => cat.set(clampQty(cat.value - 1))}
                                className="grid h-9 w-9 place-items-center rounded-[8px] border border-[#DADFD6] bg-[#F8F5EE] text-[#212A24] hover:bg-[#DDE7D9]"
                              >
                                <Minus className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={50}
                                aria-label={cat.label}
                                value={cat.value}
                                onChange={(e) => cat.set(clampQty(Number(e.target.value)))}
                                className="hive-mono w-14 border-0 bg-transparent text-center text-[24px] font-bold text-[#173F2D] outline-none"
                              />
                              <button
                                type="button"
                                aria-label={`Increase ${cat.label}`}
                                onClick={() => cat.set(clampQty(cat.value + 1))}
                                className="grid h-9 w-9 place-items-center rounded-[8px] border border-[#DADFD6] bg-[#F8F5EE] text-[#212A24] hover:bg-[#DDE7D9]"
                              >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}

                  {/* Dynamic Deliverables Distribution Bar */}
                  <div className="rounded-[14px] border border-[#DADFD6] bg-[#F8F5EE] p-4 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[14px] font-semibold text-[#212A24]">Deliverables per run</p>
                      <p className="hive-mono text-[22px] font-bold text-[#173F2D]">
                        {totalSocial} <span className="text-[13px] font-medium text-[#667069]">posts total</span>
                      </p>
                    </div>
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#E4E7DF]">
                      {totalSocial > 0 && (
                        <>
                          <div
                            className="bg-[#173F2D] transition-all duration-300"
                            style={{ width: `${(eventPosts / totalSocial) * 100}%` }}
                          />
                          <div
                            className="bg-[#42604C] transition-all duration-300"
                            style={{ width: `${(businessPosts / totalSocial) * 100}%` }}
                          />
                          <div
                            className="bg-[#D8A64B] transition-all duration-300"
                            style={{ width: `${(offerPosts / totalSocial) * 100}%` }}
                          />
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-5 text-[12px] font-medium text-[#212A24]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#173F2D]" /> Events: {eventPosts}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#42604C]" /> Businesses: {businessPosts}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#D8A64B]" /> Offers: {offerPosts}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="max-w-xs rounded-[14px] border border-[#DADFD6] bg-[#F8F5EE] p-5">
                  <label htmlFor="nl-editions" className="block text-[14px] font-semibold text-[#212A24]">
                    Newsletter editions per run
                  </label>
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Decrease newsletter editions"
                      onClick={() => setNewsletterEditions(clampQty(newsletterEditions - 1, 1, 10))}
                      className="grid h-10 w-10 place-items-center rounded-[8px] border border-[#DADFD6] bg-[#FFFEFA] hover:bg-[#DDE7D9]"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <input
                      id="nl-editions"
                      type="number"
                      min={1}
                      max={10}
                      value={newsletterEditions}
                      onChange={(e) => setNewsletterEditions(clampQty(Number(e.target.value), 1, 10))}
                      className="hive-mono w-16 bg-transparent text-center text-[26px] font-bold text-[#173F2D] outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Increase newsletter editions"
                      onClick={() => setNewsletterEditions(clampQty(newsletterEditions + 1, 1, 10))}
                      className="grid h-10 w-10 place-items-center rounded-[8px] border border-[#DADFD6] bg-[#FFFEFA] hover:bg-[#DDE7D9]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Platform Selection Cards */}
              <div>
                <p className="mb-2.5 text-[14px] font-semibold text-[#212A24]">Target platforms</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(campaignType === "newsletter"
                    ? [{ id: "newsletter" as const, label: "Email Newsletter", icon: Mail, color: "text-[#173F2D]" }]
                    : [
                        { id: "facebook" as const, label: "Facebook", icon: Facebook, color: "text-[#2D588A]" },
                        { id: "instagram" as const, label: "Instagram", icon: Instagram, color: "text-[#8E3C63]" }
                      ]
                  ).map((plat) => {
                    const Icon = plat.icon;
                    const active = platforms.includes(plat.id);
                    return (
                      <button
                        key={plat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => togglePlatform(plat.id)}
                        className={`flex items-center justify-between gap-3 rounded-[12px] border-2 px-4 py-3.5 transition ${
                          active
                            ? "border-[#173F2D] bg-[#DDE7D9]/40 text-[#173F2D]"
                            : "border-[#DADFD6] bg-[#FFFEFA] text-[#667069] hover:bg-[#F8F5EE]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold">
                          <Icon className={`h-5 w-5 ${plat.color}`} aria-hidden="true" />
                          <span>{plat.label}</span>
                        </span>
                        <span
                          className={`grid h-5 w-5 place-items-center rounded-full border ${
                            active ? "border-[#173F2D] bg-[#173F2D] text-[#F8F5EE]" : "border-[#C5CCC0]"
                          }`}
                        >
                          {active && <Check className="h-3 w-3" aria-hidden="true" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {campaignType === "social" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <ToggleSwitch
                    checked={imageRequired}
                    onChange={setImageRequired}
                    label="Images required"
                    description="Every post includes verified visual media."
                  />
                  <ToggleSwitch
                    checked={carouselAllowed}
                    onChange={setCarouselAllowed}
                    label="Carousels allowed"
                    description="Permit multi-image posts when suited."
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 3 — AUDIENCE & TARGETING */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="hive-serif text-[22px] font-bold text-[#212A24]">Audience &amp; targeting</h2>
                <p className="mt-1 text-[13.5px] text-[#667069]">
                  Choose which suburbs to highlight and how your stories should sound.
                </p>
              </div>

              {/* Searchable Multi-Select Suburbs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="suburb-search" className="text-[14px] font-semibold text-[#212A24]">
                    Target suburbs
                  </label>
                  {suburbs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSuburbs([])}
                      className="text-[12px] font-semibold text-[#42604C] hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667069]" aria-hidden="true" />
                  <input
                    id="suburb-search"
                    value={suburbQuery}
                    onChange={(e) => setSuburbQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && suburbQuery.trim()) {
                        e.preventDefault();
                        addSuburb(suburbQuery);
                      }
                    }}
                    placeholder="Search eligible suburbs or type a suburb and press Enter..."
                    className="h-11 w-full rounded-[10px] border border-[#DADFD6] bg-[#F8F5EE]/50 pl-10 pr-4 text-[14px] focus:border-[#173F2D] focus:bg-[#FFFEFA]"
                  />
                </div>

                {/* Selected Chips */}
                {suburbs.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {suburbs.map((sub) => (
                      <span
                        key={sub}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#42604C]/30 bg-[#DDE7D9] px-3 py-1 text-[12.5px] font-semibold text-[#173F2D]"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>{sub}</span>
                        <button
                          type="button"
                          onClick={() => removeSuburb(sub)}
                          aria-label={`Remove ${sub}`}
                          className="ml-0.5 rounded-full p-0.5 hover:bg-[#173F2D]/15"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12.5px] text-[#667069]">
                    No suburbs selected — all eligible Eastern Suburbs content will be considered.
                  </p>
                )}

                {/* Quick Pick Suggestions */}
                {filteredSuburbs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {filteredSuburbs.slice(0, 12).map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => addSuburb(sub)}
                        className="rounded-full border border-[#DADFD6] bg-[#FFFEFA] px-2.5 py-1 text-[11.5px] font-medium text-[#42604C] transition hover:border-[#173F2D] hover:bg-[#F8F5EE]"
                      >
                        + {sub}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Tone & Voice */}
              <div className="space-y-2">
                <label htmlFor="camp-tone" className="block text-[14px] font-semibold text-[#212A24]">
                  Tone &amp; voice
                </label>
                <div className="flex flex-wrap gap-2">
                  {TONE_SUGGESTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTone(opt)}
                      className={`rounded-full border px-3 py-1 text-[12px] font-medium transition ${
                        tone === opt
                          ? "border-[#173F2D] bg-[#173F2D] text-[#F8F5EE]"
                          : "border-[#DADFD6] bg-[#FFFEFA] text-[#42604C] hover:bg-[#F8F5EE]"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <input
                  id="camp-tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[#DADFD6] bg-[#F8F5EE]/50 px-4 text-[14px] focus:border-[#173F2D] focus:bg-[#FFFEFA]"
                />
              </div>

              {/* Target Audience */}
              <div className="space-y-2">
                <label htmlFor="camp-audience" className="block text-[14px] font-semibold text-[#212A24]">
                  Target audience
                </label>
                <div className="flex flex-wrap gap-2">
                  {AUDIENCE_SUGGESTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTargetAudience(opt)}
                      className={`rounded-full border px-3 py-1 text-[12px] font-medium transition ${
                        targetAudience === opt
                          ? "border-[#173F2D] bg-[#DDE7D9] text-[#173F2D]"
                          : "border-[#DADFD6] bg-[#FFFEFA] text-[#667069] hover:bg-[#F8F5EE]"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <input
                  id="camp-audience"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[#DADFD6] bg-[#F8F5EE]/50 px-4 text-[14px] focus:border-[#173F2D] focus:bg-[#FFFEFA]"
                />
              </div>

              <ToggleSwitch
                checked={allowSourceReuse}
                onChange={setAllowSourceReuse}
                label="Allow previously featured content"
                description="Allow the campaign to feature eligible content that has appeared in previous campaigns."
              />

              <div>
                <label htmlFor="camp-inst" className="block text-[14px] font-semibold text-[#212A24]">
                  Editorial instructions
                </label>
                <textarea
                  id="camp-inst"
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Share any seasonal themes, phrasing rules, or local highlights your AI team should keep in mind."
                  className="mt-1.5 w-full rounded-[10px] border border-[#DADFD6] bg-[#F8F5EE]/50 p-3.5 text-[14px] leading-relaxed focus:border-[#173F2D] focus:bg-[#FFFEFA]"
                />
              </div>
            </div>
          )}

          {/* STEP 4 — REVIEW & SAVE */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="hive-serif text-[22px] font-bold text-[#212A24]">Review &amp; save</h2>
                <p className="mt-1 text-[13.5px] text-[#667069]">
                  Confirm your campaign details before saving.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-[12px] border border-[#DADFD6] bg-[#F8F5EE] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#667069]">Campaign setup</p>
                    <button
                      type="button"
                      onClick={() => setStep(0)}
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#173F2D] hover:underline"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                    </button>
                  </div>
                  <p className="hive-serif mt-2 text-[17px] font-bold text-[#212A24]">{name || "—"}</p>
                  <p className="mt-0.5 text-[12.5px] capitalize text-[#667069]">{campaignType} campaign</p>
                </div>

                <div className="rounded-[12px] border border-[#DADFD6] bg-[#F8F5EE] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#667069]">Deliverables</p>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#173F2D] hover:underline"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                    </button>
                  </div>
                  <p className="hive-mono mt-2 text-[18px] font-bold text-[#173F2D]">
                    {totalDeliverables} {campaignType === "newsletter" ? "edition(s)" : "posts"} / run
                  </p>
                  <p className="mt-0.5 text-[12.5px] capitalize text-[#667069]">
                    {platforms.join(", ") || "—"}
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#DADFD6] bg-[#F8F5EE] p-4 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#667069]">Audience &amp; targeting</p>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#173F2D] hover:underline"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                    </button>
                  </div>
                  <p className="mt-2 text-[13px] text-[#212A24]">
                    <strong>Suburbs:</strong> {suburbs.length > 0 ? suburbs.join(", ") : "All eligible suburbs"}
                  </p>
                  <p className="mt-1 text-[13px] text-[#212A24]">
                    <strong>Audience:</strong> {targetAudience || "—"} · <strong>Tone:</strong> {tone || "—"}
                  </p>
                </div>
              </div>

              {/* AI Employee Workflow */}
              <div className="rounded-[12px] border border-[#DADFD6] bg-[#FFFEFA] p-4">
                <p className="mb-3 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#42604C]">
                  Your AI team workflow
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
                  {campaignType === "social" ? (
                    <>
                      <span className="inline-flex items-center gap-2 rounded-full border border-[#DADFD6] bg-[#F8F5EE] py-1 pl-1 pr-3 font-medium">
                        <img src={socialAssets.team.harper.avatar} alt="Harper" className="h-6 w-6 rounded-full object-cover" />
                        Harper — Campaign planning
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#667069]" aria-hidden="true" />
                      <span className="inline-flex items-center gap-2 rounded-full border border-[#DADFD6] bg-[#F8F5EE] py-1 pl-1 pr-3 font-medium">
                        <img src={socialAssets.team.lisa.avatar} alt="Lisa" className="h-6 w-6 rounded-full object-cover" />
                        Lisa — Content production
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#667069]" aria-hidden="true" />
                      <span className="rounded-full bg-[#DDE7D9] px-3 py-1 font-semibold text-[#173F2D]">
                        Human review
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-2 rounded-full border border-[#DADFD6] bg-[#F8F5EE] py-1 pl-1 pr-3 font-medium">
                        <img src={socialAssets.team.olivia.avatar} alt="Olivia" className="h-6 w-6 rounded-full object-cover" />
                        Olivia — Newsletter planning
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#667069]" aria-hidden="true" />
                      <span className="inline-flex items-center gap-2 rounded-full border border-[#DADFD6] bg-[#F8F5EE] py-1 pl-1 pr-3 font-medium">
                        <img src={socialAssets.team.olivia.avatar} alt="Olivia" className="h-6 w-6 rounded-full object-cover" />
                        Olivia — Newsletter drafting
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#667069]" aria-hidden="true" />
                      <span className="rounded-full bg-[#DDE7D9] px-3 py-1 font-semibold text-[#173F2D]">
                        Human review
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Initial Lifecycle Status */}
              <div>
                <p className="mb-2.5 text-[14px] font-semibold text-[#212A24]">Initial campaign status</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { id: "draft" as const, title: "Draft", desc: "Save this campaign and refine it later." },
                    { id: "active" as const, title: "Active", desc: "Make this campaign available to run." }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatus(opt.id)}
                      className={`rounded-[12px] border-2 p-4 text-left transition ${
                        status === opt.id
                          ? "border-[#173F2D] bg-[#DDE7D9]/40"
                          : "border-[#DADFD6] bg-[#FFFEFA] hover:bg-[#F8F5EE]"
                      }`}
                    >
                      <p className="text-[14px] font-bold text-[#212A24]">{opt.title}</p>
                      <p className="mt-0.5 text-[12.5px] text-[#667069]">{opt.desc}</p>
                    </button>
                  ))}
                </div>
                <p className="mt-3 rounded-[10px] border border-[#D8A64B]/40 bg-[#FBF4E4] px-3.5 py-2.5 text-[12.5px] text-[#6A4A10]">
                  Saving this campaign does not start a run. You can start a run from the campaign page.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Persistent Live Campaign Preview */}
        <LiveCampaignPreview
          step={step}
          name={name}
          description={description}
          campaignType={campaignType}
          platforms={platforms}
          eventPosts={eventPosts}
          businessPosts={businessPosts}
          offerPosts={offerPosts}
          newsletterEditions={newsletterEditions}
          suburbs={suburbs}
          tone={tone}
          targetAudience={targetAudience}
          allowSourceReuse={allowSourceReuse}
          imageRequired={imageRequired}
          carouselAllowed={carouselAllowed}
        />
      </div>

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DADFD6] pt-4">
        <button
          type="button"
          onClick={() => (step === 0 ? router.back() : setStep(step - 1))}
          className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#DADFD6] bg-[#FFFEFA] px-5 text-[14px] font-semibold text-[#212A24] hover:bg-[#F8F5EE]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {step === 0 ? "Cancel" : "Back"}
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={goNext}
            className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#173F2D] px-6 text-[14px] font-semibold text-[#F8F5EE] shadow-sm transition hover:bg-[#1F503A]"
          >
            <span>Next: {STEPS[step + 1]?.label}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void save()}
            className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#173F2D] px-6 text-[14px] font-semibold text-[#F8F5EE] shadow-sm transition hover:bg-[#1F503A] disabled:opacity-60"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Saving..." : mode === "create" ? "Save campaign" : "Save changes"}
          </button>
        )}
      </div>
    </div>
  );
}
