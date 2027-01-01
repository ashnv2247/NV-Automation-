"use client";

import { Calendar, Facebook, Instagram, Mail, MapPin, Sparkles, Store, Tag } from "lucide-react";
import { hiveBrand } from "@/lib/hive/assets";
import { socialAssets } from "@/lib/hive/social-media-assets";
import type { CampaignPlatform, CampaignType } from "@/types/division-b";

export interface CampaignPreviewProps {
  step: number;
  name: string;
  description: string;
  campaignType: CampaignType;
  platforms: CampaignPlatform[];
  eventPosts: number;
  businessPosts: number;
  offerPosts: number;
  newsletterEditions: number;
  suburbs: string[];
  tone: string;
  targetAudience: string;
  allowSourceReuse: boolean;
  imageRequired: boolean;
  carouselAllowed: boolean;
}

const MAX_GRID_CARDS = 9;

export function LiveCampaignPreview(props: CampaignPreviewProps) {
  const {
    step,
    name,
    description,
    campaignType,
    platforms,
    eventPosts,
    businessPosts,
    offerPosts,
    newsletterEditions,
    suburbs,
    tone,
    targetAudience,
    allowSourceReuse
  } = props;

  const displayName = name.trim() || "Weekly Eastern Suburbs Guide";
  const displayDesc =
    description.trim() ||
    "A weekly round-up of local events, businesses and offers across Sydney's Eastern Suburbs.";
  const totalSocial = eventPosts + businessPosts + offerPosts;

  // Build representative preview tiles for Step 2 (Social Media)
  const gridItems: Array<{ kind: "event" | "business" | "offer"; label: string; image: string; badgeCls: string }> = [];
  for (let i = 0; i < eventPosts; i++) {
    gridItems.push({
      kind: "event",
      label: `Event ${i + 1}`,
      image: socialAssets.team.lisa.artwork,
      badgeCls: "bg-[#173F2D] text-[#F8F5EE]"
    });
  }
  for (let i = 0; i < businessPosts; i++) {
    gridItems.push({
      kind: "business",
      label: `Business ${i + 1}`,
      image: socialAssets.team.olivia.artwork,
      badgeCls: "bg-[#42604C] text-[#F8F5EE]"
    });
  }
  for (let i = 0; i < offerPosts; i++) {
    gridItems.push({
      kind: "offer",
      label: `Offer ${i + 1}`,
      image: socialAssets.team.harper.artwork,
      badgeCls: "bg-[#D8A64B] text-[#212A24]"
    });
  }
  const visibleGrid = gridItems.slice(0, MAX_GRID_CARDS);
  const remainingGrid = Math.max(0, gridItems.length - MAX_GRID_CARDS);

  return (
    <aside
      aria-label="Live campaign preview"
      className="sticky top-5 overflow-hidden rounded-[16px] border border-[#DADFD6] bg-[#FFFEFA] shadow-[0_6px_24px_rgba(23,63,45,0.06)]"
    >
      <div className="flex items-center justify-between border-b border-[#DADFD6] bg-[#F8F5EE] px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#42604C]">
          <Sparkles className="h-3.5 w-3.5 text-[#D8A64B]" aria-hidden="true" />
          Live preview
        </span>
        <span className="rounded-full border border-[#DADFD6] bg-[#FFFEFA] px-2.5 py-0.5 text-[10px] font-medium text-[#667069]">
          Illustrative only
        </span>
      </div>

      <div className="p-4 space-y-4">
        {/* Step 2 Social Deliverables Grid */}
        {step === 1 && campaignType === "social" ? (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <p className="text-[13px] font-semibold text-[#212A24]">Deliverables per run</p>
              <span className="hive-mono text-[13px] font-bold text-[#173F2D]">{totalSocial} posts</span>
            </div>
            {totalSocial === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[#DADFD6] bg-[#F8F5EE] px-4 py-8 text-center text-xs text-[#667069]">
                Increase a content quantity to preview your deliverable mix.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {visibleGrid.map((tile, idx) => (
                  <div
                    key={`${tile.kind}-${idx}`}
                    className="group relative overflow-hidden rounded-[8px] border border-[#DADFD6] bg-[#F8F5EE]"
                  >
                    <img
                      src={tile.image}
                      alt=""
                      aria-hidden="true"
                      className="aspect-square w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                    />
                    <span
                      className={`absolute inset-x-1 bottom-1 truncate rounded-[4px] px-1.5 py-0.5 text-center text-[9.5px] font-bold ${tile.badgeCls}`}
                    >
                      {tile.label}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {remainingGrid > 0 && (
              <p className="text-center text-[11.5px] font-medium text-[#667069]">
                +{remainingGrid} more deliverable{remainingGrid === 1 ? "" : "s"} in this run
              </p>
            )}
          </div>
        ) : campaignType === "newsletter" ? (
          /* Newsletter Mockup Preview */
          <div className="overflow-hidden rounded-[12px] border border-[#DADFD6] bg-[#F8F5EE]">
            <div className="border-b border-[#212A24]/15 bg-[#FFFEFA] px-4 py-3 text-center">
              <p className="hive-serif text-[18px] font-bold tracking-[-0.02em] text-[#173F2D]">
                Neighbourhood Voice
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#667069]">
                {newsletterEditions} {newsletterEditions === 1 ? "edition" : "editions"} per run
              </p>
            </div>
            <img
              src={socialAssets.team.olivia.artwork}
              alt=""
              aria-hidden="true"
              className="aspect-[16/9] w-full object-cover"
            />
            <div className="space-y-2 p-4">
              <p className="hive-serif text-[15px] font-bold leading-snug text-[#212A24]">
                {displayName}
              </p>
              <p className="line-clamp-2 text-[12px] leading-relaxed text-[#667069]">
                {displayDesc}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {["Introduction", "Events", "Businesses", "Offers"].map((sec) => (
                  <span
                    key={sec}
                    className="rounded-[6px] border border-[#DADFD6] bg-[#FFFEFA] px-2 py-0.5 text-[10px] font-medium text-[#42604C]"
                  >
                    {sec}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Social Post Mockup Preview */
          <div className="overflow-hidden rounded-[12px] border border-[#DADFD6] bg-[#FFFEFA]">
            <div className="flex items-center justify-between border-b border-[#EEF0EA] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <img src={hiveBrand.mark} alt="Neighbourhood Voice" className="h-6 w-6 rounded-full bg-[#173F2D] p-1 object-contain" />
                <div className="leading-tight">
                  <p className="text-[11.5px] font-bold text-[#212A24]">Neighbourhood Voice</p>
                  <p className="text-[10px] text-[#667069]">
                    {suburbs.length > 0 ? suburbs.slice(0, 2).join(", ") : "Eastern Suburbs"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {platforms.includes("instagram") && <Instagram className="h-3.5 w-3.5 text-[#8E3C63]" aria-label="Instagram" />}
                {platforms.includes("facebook") && <Facebook className="h-3.5 w-3.5 text-[#2D588A]" aria-label="Facebook" />}
                {platforms.includes("newsletter") && <Mail className="h-3.5 w-3.5 text-[#173F2D]" aria-label="Newsletter" />}
              </div>
            </div>
            <img
              src={socialAssets.team.lisa.artwork}
              alt=""
              aria-hidden="true"
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="space-y-1.5 p-3.5">
              <p className="hive-serif text-[14.5px] font-bold leading-snug text-[#212A24]">
                {displayName}
              </p>
              <p className="line-clamp-3 text-[12px] leading-relaxed text-[#667069]">
                {displayDesc}
              </p>
            </div>
          </div>
        )}

        {/* Audience & Configuration Summary Strip */}
        <div className="space-y-2 rounded-[12px] border border-[#DADFD6] bg-[#F8F5EE] p-3 text-[12px]">
          <div className="flex items-start gap-2 text-[#212A24]">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#42604C]" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <strong className="font-semibold">Area:</strong>{" "}
              <span className="text-[#667069]">
                {suburbs.length > 0 ? suburbs.join(", ") : "All eligible suburbs"}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-[#DADFD6]/70 pt-2 text-[11.5px]">
            <span className="truncate text-[#667069]">
              <strong className="font-semibold text-[#212A24]">Audience:</strong> {targetAudience || "Locals"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="truncate text-[#667069]">
              <strong className="font-semibold text-[#212A24]">Tone:</strong> {tone || "Australian English"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {campaignType === "social" ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#DDE7D9] px-2 py-0.5 text-[10.5px] font-semibold text-[#173F2D]">
                  <Calendar className="h-3 w-3" aria-hidden="true" /> {eventPosts} Events
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#DDE7D9] px-2 py-0.5 text-[10.5px] font-semibold text-[#173F2D]">
                  <Store className="h-3 w-3" aria-hidden="true" /> {businessPosts} Biz
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#F5E7C6] px-2 py-0.5 text-[10.5px] font-semibold text-[#6A4A10]">
                  <Tag className="h-3 w-3" aria-hidden="true" /> {offerPosts} Offers
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#DDE7D9] px-2 py-0.5 text-[10.5px] font-semibold text-[#173F2D]">
                <Mail className="h-3 w-3" aria-hidden="true" /> {newsletterEditions} Newsletter
              </span>
            )}
            {allowSourceReuse && (
              <span className="rounded-[6px] border border-[#DADFD6] bg-[#FFFEFA] px-2 py-0.5 text-[10px] font-medium text-[#667069]">
                Reuse enabled
              </span>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
