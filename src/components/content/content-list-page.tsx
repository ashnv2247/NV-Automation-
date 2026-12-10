"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
  ColumnDef
} from "@tanstack/react-table";
import { Plus, Search } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { ContentType } from "@/types/domain";

const NV_SUBURBS = [
  "Maroubra",
  "Malabar",
  "Little Bay",
  "Chifley",
  "Phillip Bay",
  "La Perouse",
  "Matraville",
  "Coogee",
  "Randwick",
  "Clovelly",
  "Kingsford",
  "Kensington"
];

const NV_EVENT_CATEGORIES = [
  { slug: "family", label: "Family" },
  { slug: "food-and-drink", label: "Food & Drink" },
  { slug: "kids-and-family", label: "Kids & Family" },
  { slug: "market", label: "Market" },
  { slug: "music", label: "Music" },
  { slug: "trivia", label: "Trivia" },
  { slug: "arts-and-culture", label: "Arts & Culture" },
  { slug: "community", label: "Community" },
  { slug: "sports-fitness", label: "Sports & Fitness" },
  { slug: "workshops", label: "Workshops" }
];

const NV_EVENT_TYPES = [
  "community-event",
  "market",
  "festival",
  "workshop",
  "exhibition",
  "entertainment-event",
  "educational-event",
  "charity-event",
  "networking-event",
  "business-event"
];

const NV_BIZ_CATEGORIES = [
  { slug: "eats", label: "Food & Hospitality" },
  { slug: "tradies", label: "Trades & Services" },
  { slug: "wellness", label: "Health & Wellness" },
  { slug: "classes", label: "Education & Kids" },
  { slug: "property", label: "Property & Real Estate" },
  { slug: "charities", label: "Community & Non-Profit" },
  { slug: "retail", label: "Local Retail" },
  { slug: "professional-services", label: "Professional Services" }
];

const NV_DEAL_TYPES = [
  { slug: "discount", label: "Discount" },
  { slug: "offer", label: "Offer" },
  { slug: "coupon", label: "Coupon" },
  { slug: "voucher", label: "Voucher" },
  { slug: "bundle", label: "Bundle" },
  { slug: "freebie", label: "Freebie" },
  { slug: "happy-hour", label: "Happy Hour" }
];

interface ContentRow {
  item: {
    id: string;
    content_type: ContentType;
    review_status: string;
    updated_at: string;
    created_by_agent_id: string | null;
  };
  title: string;
  publication_status: string | null;
  current_revision: {
    event_data?: { starts_at?: string; locality?: string | null; event_type_slug?: string };
    business_data?: { category_slug?: string; locality?: string | null; official_website?: string | null };
    offer_data?: { offer_type_slug?: string; expires_at?: string | null; business_content_item_id?: string };
  } | null;
}

export function ContentListPage({
  contentType,
  title,
  subtitle
}: {
  contentType: ContentType;
  title: string;
  subtitle: string;
}) {
  const [search, setSearch] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [page, setPage] = useState(1);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Shared & NV-aligned form fields
  const [fTitle, setFTitle] = useState("");
  const [fCategory, setFCategory] = useState(contentType === "event" ? "community" : contentType === "business" ? "eats" : "discount");
  const [fEventType, setFEventType] = useState("community-event");
  const [fSubcategory, setFSubcategory] = useState("");
  const [fLocality, setFLocality] = useState("Maroubra");
  const [fDescription, setFDescription] = useState("");
  const [fShortDesc, setFShortDesc] = useState("");
  const [fStartsAt, setFStartsAt] = useState("");
  const [fEndsAt, setFEndsAt] = useState("");
  const [fVenueName, setFVenueName] = useState("");
  const [fAddress1, setFAddress1] = useState("");
  const [fAddress2, setFAddress2] = useState("");
  const [fOrganiser, setFOrganiser] = useState("");
  const [fWebsite, setFWebsite] = useState("");
  const [fIsFree, setFIsFree] = useState(true);
  const [fPrice, setFPrice] = useState("");
  const [fHowToBook, setFHowToBook] = useState("");
  const [fImageUrl, setFImageUrl] = useState("");
  const [fLogoUrl, setFLogoUrl] = useState("");
  const [fTags, setFTags] = useState("");
  const [fContactName, setFContactName] = useState("");
  const [fPhone, setFPhone] = useState("");
  const [fEmail, setFEmail] = useState("");
  const [fFacebook, setFFacebook] = useState("");
  const [fInstagram, setFInstagram] = useState("");
  const [fLinkedin, setFLinkedin] = useState("");
  const [fBusinessId, setFBusinessId] = useState("");
  const [fPromoCode, setFPromoCode] = useState("");
  const [fTerms, setFTerms] = useState("");
  const [fSourceUrl, setFSourceUrl] = useState("https://www.neighbourhoodvoice.com.au");

  const routeBase = contentType === "business" ? "businesses" : `${contentType}s`;

  const { data, isLoading, error } = useQuery<{ items: ContentRow[]; total: number; page: number; pageSize: number }>({
    queryKey: ["ops-content", contentType, reviewStatus, search, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        content_type: contentType,
        page: String(page),
        page_size: "15"
      });
      if (reviewStatus) params.set("review_status", reviewStatus);
      if (search) params.set("search", search);
      const res = await fetch(`/api/ops/content?${params.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to load");
      return json.data;
    }
  });

  const columns: ColumnDef<ContentRow>[] = [
    {
      accessorKey: "title",
      header: "Title",
      cell: ({ row }) => (
        <Link href={`/${routeBase}/${row.original.item.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
          {row.original.title}
        </Link>
      )
    },
    {
      id: "meta",
      header: contentType === "event" ? "Type / Suburb" : contentType === "business" ? "Category / Suburb" : "Offer Type",
      cell: ({ row }) => {
        const rev = row.original.current_revision;
        if (contentType === "event") {
          return (
            <span className="text-xs text-muted-foreground">
              {rev?.event_data?.event_type_slug} • {rev?.event_data?.locality ?? "Online/TBD"}
            </span>
          );
        }
        if (contentType === "business") {
          return (
            <span className="text-xs text-muted-foreground">
              {rev?.business_data?.category_slug} • {rev?.business_data?.locality ?? "TBD"}
            </span>
          );
        }
        return <span className="text-xs text-muted-foreground">{rev?.offer_data?.offer_type_slug}</span>;
      }
    },
    {
      id: "review_status",
      header: "Review Status",
      cell: ({ row }) => <StatusBadge status={row.original.item.review_status} />
    },
    {
      id: "publication_status",
      header: "Publication",
      cell: ({ row }) =>
        row.original.publication_status ? (
          <StatusBadge status={row.original.publication_status} />
        ) : (
          <span className="text-xs text-muted-foreground">Not queued</span>
        )
    },
    {
      id: "updated_at",
      header: "Updated",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.original.item.updated_at).toLocaleDateString()}
        </span>
      )
    }
  ];

  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel()
  });

  function toIsoWithOffset(localDt: string): string | null {
    if (!localDt) return null;
    const d = new Date(localDt);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedTags = fTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    let payload: Record<string, unknown> = {};
    if (contentType === "event") {
      const startsIso = toIsoWithOffset(fStartsAt) ?? new Date(Date.now() + 7 * 86_400_000).toISOString();
      const endsIso = toIsoWithOffset(fEndsAt);
      payload = {
        title: fTitle,
        event_type: fEventType,
        category: fCategory || null,
        description: fDescription || null,
        starts_at: startsIso,
        ends_at: endsIso,
        timezone: "Australia/Sydney",
        venue: {
          name: fVenueName || null,
          address_line: fAddress1 || null,
          locality: fLocality || null,
          city: "Sydney",
          state_region: "NSW",
          country: "Australia"
        },
        organizer: {
          name: fOrganiser || null,
          website: fWebsite || null
        },
        is_free: fIsFree,
        ticket_price: !fIsFree && fPrice ? Number(fPrice) : null,
        currency: "AUD",
        registration_url: fWebsite || null,
        booking_info: fHowToBook || null,
        image_url: fImageUrl || null,
        tags: parsedTags,
        sources: [{ url: fSourceUrl, title: "Operator submission" }]
      };
    } else if (contentType === "business") {
      payload = {
        business_name: fTitle,
        category: fCategory || "eats",
        subcategory: fSubcategory || null,
        locality: fLocality || null,
        city: "Sydney",
        state_region: "NSW",
        country: "Australia",
        address_line_1: fAddress1 || null,
        address_line_2: fAddress2 || null,
        public_contact_name: fContactName || null,
        public_phone: fPhone || null,
        public_email: fEmail || null,
        official_website: fWebsite || null,
        facebook_url: fFacebook || null,
        instagram_url: fInstagram || null,
        linkedin_url: fLinkedin || null,
        logo_url: fLogoUrl || null,
        cover_image_url: fImageUrl || null,
        description: fDescription || null,
        tags: parsedTags,
        sources: [{ url: fSourceUrl, title: "Operator submission" }]
      };
    } else {
      payload = {
        business_id: fBusinessId,
        title: fTitle,
        offer_type: fCategory || "discount",
        short_description: fShortDesc || null,
        description: fDescription || null,
        promo_code: fPromoCode || null,
        starts_at: toIsoWithOffset(fStartsAt),
        expires_at: toIsoWithOffset(fEndsAt),
        redemption_url: fWebsite || null,
        image_url: fImageUrl || null,
        terms_and_conditions: fTerms || null,
        sources: [{ url: fSourceUrl, title: "Operator submission" }]
      };
    }

    const res = await fetch("/api/ops/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content_type: contentType, payload })
    });
    const json = await res.json();
    if (!json.success) {
      setFormError(json.error?.message || "Failed to create record");
      return;
    }
    setCreateOpen(false);
    setFTitle("");
    setFDescription("");
    setFShortDesc("");
    setFVenueName("");
    setFAddress1("");
    setFAddress2("");
    setFHowToBook("");
    setFImageUrl("");
    setFLogoUrl("");
    setFTags("");
    await queryClient.invalidateQueries({ queryKey: ["ops-content", contentType] });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          <span>New {contentType}</span>
        </button>
      </div>

      {createOpen && (
        <form onSubmit={handleCreate} className="rounded-lg border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <h2 className="text-sm font-semibold capitalize">Create {contentType} (Neighbourhood Voice Schema)</h2>
            <button type="button" onClick={() => setCreateOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">
              Close
            </button>
          </div>
          {formError && <p className="text-xs text-rose-600">{formError}</p>}

          {contentType === "event" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Event Name *</span>
                <input required value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="e.g. Maroubra Beach Markets" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Event Category (NV) *</span>
                <select value={fCategory} onChange={(e) => setFCategory(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {NV_EVENT_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Event Type *</span>
                <select value={fEventType} onChange={(e) => setFEventType(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {NV_EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>{t.replace(/-/g, " ")}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Suburb (NV) *</span>
                <select value={fLocality} onChange={(e) => setFLocality(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {NV_SUBURBS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Venue Name</span>
                <input value={fVenueName} onChange={(e) => setFVenueName(e.target.value)} placeholder="e.g. Broadarrow Reserve" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Venue Address</span>
                <input value={fAddress1} onChange={(e) => setFAddress1(e.target.value)} placeholder="e.g. 1 Marine Parade, Maroubra NSW 2035" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Start Date &amp; Time *</span>
                <input required type="datetime-local" value={fStartsAt} onChange={(e) => setFStartsAt(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">End Date &amp; Time</span>
                <input type="datetime-local" value={fEndsAt} onChange={(e) => setFEndsAt(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Organiser Name</span>
                <input value={fOrganiser} onChange={(e) => setFOrganiser(e.target.value)} placeholder="e.g. Randwick City Council" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Event Website URL</span>
                <input type="url" value={fWebsite} onChange={(e) => setFWebsite(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Image URL</span>
                <input type="url" value={fImageUrl} onChange={(e) => setFImageUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Source Reference URL *</span>
                <input required type="url" value={fSourceUrl} onChange={(e) => setFSourceUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <div className="space-y-1 flex flex-col justify-end">
                <label className="inline-flex items-center gap-2 py-2 cursor-pointer">
                  <input type="checkbox" checked={fIsFree} onChange={(e) => setFIsFree(e.target.checked)} />
                  <span className="font-medium">Free Event</span>
                </label>
              </div>
              {!fIsFree && (
                <label className="space-y-1">
                  <span className="font-medium">Ticket Price (AUD)</span>
                  <input type="number" step="0.01" min="0" value={fPrice} onChange={(e) => setFPrice(e.target.value)} placeholder="25.00" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
              )}
              <label className="space-y-1">
                <span className="font-medium">How to Book</span>
                <input value={fHowToBook} onChange={(e) => setFHowToBook(e.target.value)} placeholder="e.g. Register online via Humanitix" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Tags (comma-separated)</span>
                <input value={fTags} onChange={(e) => setFTags(e.target.value)} placeholder="maroubra, market, family" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1 md:col-span-2 lg:col-span-3">
                <span className="font-medium">Description</span>
                <textarea rows={3} value={fDescription} onChange={(e) => setFDescription(e.target.value)} placeholder="Full event description..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
            </div>
          )}

          {contentType === "business" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Business Name *</span>
                <input required value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="e.g. Pavilion Beachfront" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Business Category (NV) *</span>
                <select value={fCategory} onChange={(e) => setFCategory(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {NV_BIZ_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Subcategory Slug</span>
                <input value={fSubcategory} onChange={(e) => setFSubcategory(e.target.value)} placeholder="e.g. cafe, bakery, pilates" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Suburb (NV) *</span>
                <select value={fLocality} onChange={(e) => setFLocality(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {NV_SUBURBS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Address Line 1</span>
                <input value={fAddress1} onChange={(e) => setFAddress1(e.target.value)} placeholder="Street address" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Address Line 2</span>
                <input value={fAddress2} onChange={(e) => setFAddress2(e.target.value)} placeholder="Suite / Level (optional)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Contact Name</span>
                <input value={fContactName} onChange={(e) => setFContactName(e.target.value)} placeholder="Public contact name" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Phone / Mobile</span>
                <input value={fPhone} onChange={(e) => setFPhone(e.target.value)} placeholder="(02) 9000 0000" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Public Email</span>
                <input type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} placeholder="hello@business.com.au" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Website URL</span>
                <input type="url" value={fWebsite} onChange={(e) => setFWebsite(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Logo URL</span>
                <input type="url" value={fLogoUrl} onChange={(e) => setFLogoUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Cover Image URL</span>
                <input type="url" value={fImageUrl} onChange={(e) => setFImageUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Facebook URL</span>
                <input type="url" value={fFacebook} onChange={(e) => setFFacebook(e.target.value)} placeholder="https://facebook.com/..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Instagram URL</span>
                <input type="url" value={fInstagram} onChange={(e) => setFInstagram(e.target.value)} placeholder="https://instagram.com/..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">LinkedIn URL</span>
                <input type="url" value={fLinkedin} onChange={(e) => setFLinkedin(e.target.value)} placeholder="https://linkedin.com/..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Tags (comma-separated)</span>
                <input value={fTags} onChange={(e) => setFTags(e.target.value)} placeholder="cafe, beachfront, maroubra" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Source Reference URL *</span>
                <input required type="url" value={fSourceUrl} onChange={(e) => setFSourceUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1 md:col-span-2 lg:col-span-3">
                <span className="font-medium">Description</span>
                <textarea rows={3} value={fDescription} onChange={(e) => setFDescription(e.target.value)} placeholder="Business description..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
            </div>
          )}

          {contentType === "offer" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Associated Business UUID *</span>
                <input required value={fBusinessId} onChange={(e) => setFBusinessId(e.target.value)} placeholder="Business UUID" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Offer Title *</span>
                <input required value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="e.g. 10% Off Coffee" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Deal Type (NV) *</span>
                <select value={fCategory} onChange={(e) => setFCategory(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {NV_DEAL_TYPES.map((d) => (
                    <option key={d.slug} value={d.slug}>{d.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Offer Text / Short Summary</span>
                <input value={fShortDesc} onChange={(e) => setFShortDesc(e.target.value)} placeholder="e.g. Show code NV10 at counter" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Coupon / Promo Code</span>
                <input value={fPromoCode} onChange={(e) => setFPromoCode(e.target.value)} placeholder="e.g. NV10" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Redemption URL</span>
                <input type="url" value={fWebsite} onChange={(e) => setFWebsite(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Start Date &amp; Time</span>
                <input type="datetime-local" value={fStartsAt} onChange={(e) => setFStartsAt(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Expiry Date &amp; Time</span>
                <input type="datetime-local" value={fEndsAt} onChange={(e) => setFEndsAt(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Image URL</span>
                <input type="url" value={fImageUrl} onChange={(e) => setFImageUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Source Reference URL *</span>
                <input required type="url" value={fSourceUrl} onChange={(e) => setFSourceUrl(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="font-medium">Terms &amp; Conditions</span>
                <input value={fTerms} onChange={(e) => setFTerms(e.target.value)} placeholder="Validity conditions..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="space-y-1 md:col-span-2 lg:col-span-3">
                <span className="font-medium">Full Description</span>
                <textarea rows={3} value={fDescription} onChange={(e) => setFDescription(e.target.value)} placeholder="Offer details..." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button type="submit" className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground">
              Submit for Review
            </button>
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border px-4 py-2 text-xs">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={`Search ${title.toLowerCase()}...`}
            className="w-full rounded-md border bg-card pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Filter by review status"
          value={reviewStatus}
          onChange={(e) => {
            setReviewStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-md border bg-card px-3 py-2 text-sm"
        >
          <option value="">All review statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="under_review">Under Review</option>
          <option value="changes_requested">Changes Requested</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border bg-card overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading {title.toLowerCase()}...</div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-600">Error loading records.</div>
        ) : (data?.items.length ?? 0) === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No matching records found.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th key={header.id} className="px-4 py-3 font-medium">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y">
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Showing page {data.page} ({data.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-md border px-3 py-1 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * data.pageSize >= data.total}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border px-3 py-1 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
