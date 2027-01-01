// ============================================================================
// Neighbourhood Voice — B-Series Content Format Registry
// Single shared config for Hive UI & Gemini B1–B5 handoff (no extra DB tables).
// ============================================================================

export const CONTENT_MODES = ["individual", "curated", "mixed"] as const;
export type ContentMode = (typeof CONTENT_MODES)[number];

export const SELECTION_MODES = ["automatic", "manual", "hybrid"] as const;
export type SelectionMode = (typeof SELECTION_MODES)[number];

export const CONTENT_FORMATS = [
  "individual",
  "themed_guide",
  "weekend_planner",
  "magazine_promotion",
  "local_offers",
  "featured_events",
  "daily_planner",
  "business_spotlight"
] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export interface ContentFormatMeta {
  id: ContentFormat;
  label: string;
  shortLabel: string;
  mode: "individual" | "curated";
  description: string;
  sourceTypes: Array<"event" | "business" | "offer" | "magazine">;
  minRecords: number;
  maxRecords: number;
  templateId: string | null;
  templateStatus: "verified" | "adapt_t03" | "needs_approval" | "dynamic";
  multiPage: boolean;
  defaultThemePlaceholder: string;
}

export const CONTENT_FORMAT_REGISTRY: Record<ContentFormat, ContentFormatMeta> = {
  individual: {
    id: "individual",
    label: "Individual Spotlight",
    shortLabel: "Individual",
    mode: "individual",
    description: "One verified event, business, or offer becomes one standalone social post.",
    sourceTypes: ["event", "business", "offer"],
    minRecords: 1,
    maxRecords: 1,
    templateId: null,
    templateStatus: "dynamic",
    multiPage: false,
    defaultThemePlaceholder: "Single record highlight"
  },
  business_spotlight: {
    id: "business_spotlight",
    label: "Business Spotlight",
    shortLabel: "Business spotlight",
    mode: "individual",
    description: "Feature one verified local business with photos, highlights, and location.",
    sourceTypes: ["business"],
    minRecords: 1,
    maxRecords: 1,
    templateId: "T07",
    templateStatus: "verified",
    multiPage: false,
    defaultThemePlaceholder: "Local café or retail highlight"
  },
  magazine_promotion: {
    id: "magazine_promotion",
    label: "Magazine Promotion",
    shortLabel: "Magazine promo",
    mode: "individual",
    description: "Promote a published Neighbourhood Voice magazine edition using its authentic cover.",
    sourceTypes: ["magazine"],
    minRecords: 1,
    maxRecords: 1,
    templateId: "T08",
    templateStatus: "verified",
    multiPage: true,
    defaultThemePlaceholder: "Current issue highlights"
  },
  themed_guide: {
    id: "themed_guide",
    label: "Themed Editorial Guide",
    shortLabel: "Themed guide",
    mode: "curated",
    description: "Combine multiple related records into one themed guide (e.g. school holidays, coastal outings).",
    sourceTypes: ["event", "business", "offer"],
    minRecords: 3,
    maxRecords: 8,
    templateId: "T03",
    templateStatus: "verified",
    multiPage: true,
    defaultThemePlaceholder: "e.g. New Year family activities"
  },
  weekend_planner: {
    id: "weekend_planner",
    label: "Weekend Planner",
    shortLabel: "Weekend planner",
    mode: "curated",
    description: "Verified Saturday & Sunday activities organised into one coordinated weekend guide.",
    sourceTypes: ["event"],
    minRecords: 2,
    maxRecords: 6,
    templateId: "T04",
    templateStatus: "verified",
    multiPage: true,
    defaultThemePlaceholder: "e.g. First weekend of January"
  },
  local_offers: {
    id: "local_offers",
    label: "Local Offers Guide",
    shortLabel: "Local offers",
    mode: "curated",
    description: "Round up valid published local offers with verified terms and expiry dates.",
    sourceTypes: ["offer"],
    minRecords: 2,
    maxRecords: 6,
    templateId: "T05",
    templateStatus: "verified",
    multiPage: true,
    defaultThemePlaceholder: "e.g. Summer local deals"
  },
  featured_events: {
    id: "featured_events",
    label: "Featured Events Roundup",
    shortLabel: "Featured events",
    mode: "curated",
    description: "Group upcoming verified local events by date, category, or suburb.",
    sourceTypes: ["event"],
    minRecords: 3,
    maxRecords: 8,
    templateId: "T03",
    templateStatus: "adapt_t03",
    multiPage: true,
    defaultThemePlaceholder: "e.g. What's on this January"
  },
  daily_planner: {
    id: "daily_planner",
    label: "Daily Activity Planner",
    shortLabel: "Daily planner",
    mode: "curated",
    description: "Curated morning, afternoon, and evening itinerary for a single day (template pending approval).",
    sourceTypes: ["event", "business"],
    minRecords: 3,
    maxRecords: 6,
    templateId: null,
    templateStatus: "needs_approval",
    multiPage: true,
    defaultThemePlaceholder: "e.g. A perfect day in Little Bay"
  }
};

export const CONTENT_FORMAT_LIST: ContentFormatMeta[] = CONTENT_FORMATS.map(
  (id) => CONTENT_FORMAT_REGISTRY[id]
);

export function getContentFormatMeta(format: string | null | undefined): ContentFormatMeta | null {
  if (!format) return null;
  if (format in CONTENT_FORMAT_REGISTRY) {
    return CONTENT_FORMAT_REGISTRY[format as ContentFormat];
  }
  return null;
}

export function getCompatibleFormats(mode: ContentMode): ContentFormatMeta[] {
  if (mode === "individual") return CONTENT_FORMAT_LIST.filter((f) => f.mode === "individual");
  if (mode === "curated") return CONTENT_FORMAT_LIST.filter((f) => f.mode === "curated");
  return CONTENT_FORMAT_LIST;
}

export function getTemplateBadgeLabel(meta: ContentFormatMeta): string {
  if (meta.templateStatus === "verified" && meta.templateId) return `Template ${meta.templateId}`;
  if (meta.templateStatus === "adapt_t03") return "Adapted T03";
  if (meta.templateStatus === "needs_approval") return "Template pending approval";
  return "Dynamic template";
}
