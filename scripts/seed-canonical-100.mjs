import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const envPath = path.resolve(process.cwd(), ".env.local");
const envText = fs.readFileSync(envPath, "utf8");
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const SUBURBS = ["Maroubra", "Malabar", "Little Bay", "Chifley", "Phillip Bay", "La Perouse", "Coogee", "Randwick"];
const EVENT_CATS = ["family", "food-and-drink", "kids-and-family", "market", "music", "trivia", "arts-and-culture", "community"];
const BIZ_CATS = ["eats", "tradies", "wellness", "classes", "property", "charities", "retail", "professional-services"];

async function main() {
  // Clear existing synthetic canonical test records before re-seeding
  await sb.from("events").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await sb.from("businesses").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  // 1. Seed 70 Events: 25 pending_screening, 10 rejected, 10 accepted, 10 preparing, 10 ready_to_publish, 5 published
  const eventStatuses = [
    ...Array(25).fill("pending_screening"),
    ...Array(10).fill("rejected"),
    ...Array(10).fill("accepted"),
    ...Array(10).fill("preparing"),
    ...Array(10).fill("ready_to_publish"),
    ...Array(5).fill("ready_to_publish_pub")
  ];

  const eventRows = eventStatuses.map((rawStatus, idx) => {
    const isPub = rawStatus === "ready_to_publish_pub";
    const status = isPub ? "ready_to_publish" : rawStatus;
    const suburb = SUBURBS[idx % SUBURBS.length];
    const category = EVENT_CATS[idx % EVENT_CATS.length];
    const id = randomUUID();
    const longTitle =
      idx % 5 === 0
        ? `[DEV] ${suburb} Coastal Community Twilight Gathering, Artisan Market & Live Acoustic Showcase #${idx + 1}`
        : `[DEV] ${suburb} ${category.replace(/-/g, " ")} Event #${idx + 1}`;
    const startsAt = new Date(Date.now() + (idx + 2) * 86_400_000).toISOString();
    const endsAt = new Date(Date.now() + (idx + 2) * 86_400_000 + 3 * 3600_000).toISOString();

    return {
      id,
      title: longTitle,
      slug: `dev-event-${idx + 1}-${id.slice(0, 6)}`,
      description: idx % 3 === 0 ? null : `Realistic synthetic test event #${idx + 1} in ${suburb} for bulk screening and AG Grid testing.`,
      category,
      event_type: "community-event",
      event_date: startsAt.slice(0, 10),
      start_time: startsAt.slice(11, 16),
      end_time: endsAt.slice(11, 16),
      starts_at: startsAt,
      ends_at: endsAt,
      venue: idx % 4 === 0 ? null : `${suburb} Community Hall`,
      address: `${10 + idx} Marine Parade, ${suburb} NSW 2035`,
      suburb,
      organizer: `${suburb} Community Network`,
      is_free: idx % 2 === 0,
      ticket_price: idx % 2 === 0 ? null : 20,
      source_url: idx % 6 === 0 ? null : `https://example.com/events/dev-${idx + 1}`,
      image_url: idx % 2 === 0 ? "https://www.neighbourhoodvoice.com.au/local-buzz/event-livemusic.jpg" : null,
      status,
      review_notes: status === "rejected" ? "Duplicate or out of scope [DEV]" : null,
      approved_at: status === "accepted" || status === "preparing" || status === "ready_to_publish" ? new Date().toISOString() : null,
      approved_by: status === "accepted" || status === "preparing" || status === "ready_to_publish" ? "Seed Reviewer" : null,
      is_published: isPub,
      published_url: isPub ? `https://simulator.neighbourhoodvoice.example/events/dev-event-${idx + 1}` : null,
      published_at: isPub ? new Date().toISOString() : null,
      created_by: "MUSE-W01"
    };
  });

  const { error: evtErr } = await sb.from("events").insert(eventRows);
  if (evtErr) throw evtErr;

  // 2. Seed 30 Businesses: 10 pending_screening, 5 rejected, 5 accepted, 5 preparing, 3 ready_to_publish, 2 published
  const bizStatuses = [
    ...Array(10).fill("pending_screening"),
    ...Array(5).fill("rejected"),
    ...Array(5).fill("accepted"),
    ...Array(5).fill("preparing"),
    ...Array(3).fill("ready_to_publish"),
    ...Array(2).fill("ready_to_publish_pub")
  ];

  const bizRows = bizStatuses.map((rawStatus, idx) => {
    const isPub = rawStatus === "ready_to_publish_pub";
    const status = isPub ? "ready_to_publish" : rawStatus;
    const suburb = SUBURBS[idx % SUBURBS.length];
    const cat = BIZ_CATS[idx % BIZ_CATS.length];
    const id = randomUUID();
    const name =
      idx % 4 === 0
        ? `[DEV] ${suburb} Coastal Artisan Kitchen, Espresso Bar & Providore #${idx + 1}`
        : `[DEV] ${suburb} Local ${cat} #${idx + 1}`;

    return {
      id,
      business_name: name,
      slug: `dev-biz-${idx + 1}-${id.slice(0, 6)}`,
      description: idx % 3 === 0 ? null : `Synthetic business fixture #${idx + 1} in ${suburb} (${cat}).`,
      business_category: cat,
      address: `${20 + idx} Anzac Parade, ${suburb} NSW 2035`,
      suburb,
      phone: idx % 2 === 0 ? `(02) 9300 00${String(idx).padStart(2, "0")}` : null,
      email: `contact${idx + 1}@example.com`,
      website_url: `https://example.com/biz-${idx + 1}`,
      operating_hours: "Mon-Sun 08:00-17:00",
      source_url: `https://example.com/directory/biz-${idx + 1}`,
      image_url: idx % 2 === 0 ? "https://www.neighbourhoodvoice.com.au/hero-sydney.jpg" : null,
      status,
      review_notes: status === "rejected" ? "Permanently closed [DEV]" : null,
      approved_at: status === "accepted" || status === "preparing" || status === "ready_to_publish" ? new Date().toISOString() : null,
      approved_by: status === "accepted" || status === "preparing" || status === "ready_to_publish" ? "Seed Reviewer" : null,
      is_published: isPub,
      published_url: isPub ? `https://simulator.neighbourhoodvoice.example/business/dev-biz-${idx + 1}` : null,
      published_at: isPub ? new Date().toISOString() : null,
      created_by: "MUSE-W01"
    };
  });

  const { error: bizErr } = await sb.from("businesses").insert(bizRows);
  if (bizErr) throw bizErr;

  console.log(`SEEDED: ${eventRows.length} events + ${bizRows.length} businesses = ${eventRows.length + bizRows.length} total records.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
