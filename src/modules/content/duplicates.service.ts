import { getOpsStore } from "@/lib/database/store";
import { extractDomain, normalizeText } from "@/lib/security/url";
import { ContentType, DuplicateCandidate } from "@/types/domain";

function tokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeText(a).split(" ").filter(Boolean));
  const tokensB = new Set(normalizeText(b).split(" ").filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  return (2 * intersection) / (tokensA.size + tokensB.size);
}

export interface DuplicateCheckInput {
  content_type: ContentType;
  title: string;
  website_url?: string | null;
  phone?: string | null;
  address?: string | null;
  starts_at?: string | null;
  venue_name?: string | null;
  business_id?: string | null;
  promo_code?: string | null;
  exclude_content_item_id?: string;
}

export function findDuplicateCandidates(input: DuplicateCheckInput): DuplicateCandidate[] {
  const store = getOpsStore();
  const candidates: DuplicateCandidate[] = [];
  const normQuery = normalizeText(input.title);
  const queryDomain = extractDomain(input.website_url);

  for (const item of store.state.contentItems) {
    if (item.archived_at) continue;
    if (item.content_type !== input.content_type) continue;
    if (input.exclude_content_item_id && item.id === input.exclude_content_item_id) continue;

    const rev = store.state.revisions.find((r) => r.id === item.current_revision_id);
    if (!rev) continue;

    const mapping = store.state.externalMappings.find((m) => m.content_item_id === item.id);

    if (item.content_type === "business" && rev.business_data) {
      const b = rev.business_data;
      const bNorm = normalizeText(b.business_name);
      const bDomain = extractDomain(b.official_website);
      const reasons: string[] = [];
      let confidence: DuplicateCandidate["confidence"] | null = null;

      if (bNorm === normQuery) {
        reasons.push("Exact normalized business name match");
        confidence = "exact";
      } else if (tokenSimilarity(bNorm, normQuery) >= 0.7) {
        reasons.push("Similar business name");
        confidence = "high";
      }

      if (queryDomain && bDomain && queryDomain === bDomain) {
        reasons.push(`Matching website domain (${queryDomain})`);
        confidence = confidence === "exact" ? "exact" : "high";
      }

      if (input.phone && b.public_phone && normalizeText(input.phone) === normalizeText(b.public_phone)) {
        reasons.push("Matching phone number");
        confidence = confidence ?? "high";
      }

      if (reasons.length > 0 && confidence) {
        candidates.push({
          content_item_id: item.id,
          content_type: "business",
          title: b.business_name,
          match_reason: reasons.join("; "),
          confidence,
          review_status: item.review_status,
          external_record_id: mapping?.external_record_id ?? null
        });
      }
    }

    if (item.content_type === "event" && rev.event_data) {
      const e = rev.event_data;
      const eNorm = normalizeText(e.title);
      const sameDate =
        input.starts_at &&
        e.starts_at &&
        input.starts_at.slice(0, 10) === e.starts_at.slice(0, 10);

      if (eNorm === normQuery && sameDate) {
        candidates.push({
          content_item_id: item.id,
          content_type: "event",
          title: e.title,
          match_reason: "Exact event title and date match",
          confidence: "exact",
          review_status: item.review_status,
          external_record_id: mapping?.external_record_id ?? null
        });
      } else if (tokenSimilarity(eNorm, normQuery) >= 0.75 && (sameDate || !input.starts_at)) {
        candidates.push({
          content_item_id: item.id,
          content_type: "event",
          title: e.title,
          match_reason: sameDate ? "Similar event title on same date" : "Similar event title",
          confidence: "possible",
          review_status: item.review_status,
          external_record_id: mapping?.external_record_id ?? null
        });
      }
    }

    if (item.content_type === "offer" && rev.offer_data) {
      const o = rev.offer_data;
      const oNorm = normalizeText(o.title);
      const sameBiz = !input.business_id || o.business_content_item_id === input.business_id;
      if (sameBiz && oNorm === normQuery) {
        candidates.push({
          content_item_id: item.id,
          content_type: "offer",
          title: o.title,
          match_reason: "Matching offer title for business",
          confidence: "exact",
          review_status: item.review_status,
          external_record_id: mapping?.external_record_id ?? null
        });
      } else if (sameBiz && input.promo_code && o.promo_code && input.promo_code === o.promo_code) {
        candidates.push({
          content_item_id: item.id,
          content_type: "offer",
          title: o.title,
          match_reason: `Matching promo code (${o.promo_code})`,
          confidence: "high",
          review_status: item.review_status,
          external_record_id: mapping?.external_record_id ?? null
        });
      }
    }
  }

  return candidates;
}
