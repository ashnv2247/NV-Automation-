#!/usr/bin/env node
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));
const execute = args.has("--execute");
const typeArg = [...args].find((a) => a.startsWith("--type="))?.split("=")[1] ?? "all";
const batchArg = Number([...args].find((a) => a.startsWith("--batch-size="))?.split("=")[1] ?? 25);
const batchSize = Number.isFinite(batchArg) && batchArg > 0 ? Math.min(100, batchArg) : 25;

// Load .env.local if present
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
const types = typeArg === "all" ? ["event", "business", "offer"] : [typeArg];

function tableName(t) {
  return t === "event" ? "events" : t === "business" ? "businesses" : "offers";
}

function sha256(str) {
  return createHash("sha256").update(str).digest("hex");
}

async function main() {
  const summary = {
    mode: execute ? "EXECUTE" : "DRY_RUN",
    total_inspected: 0,
    eligible: 0,
    already_valid_cloudinary: 0,
    duplicate_urls: 0,
    missing_image_url: 0,
    excluded_rejected: 0,
    estimated_new_uploads: 0,
    enqueued_jobs: 0
  };

  const seenHashes = new Set();
  const candidates = [];

  for (const t of types) {
    const { data: rows, error } = await sb
      .from(tableName(t))
      .select("id, image_url, permanent_image_url, image_storage_provider, status, preparation_version")
      .order("created_at", { ascending: true });

    if (error) throw new Error(`Failed reading ${tableName(t)}: ${error.message}`);

    for (const r of rows ?? []) {
      summary.total_inspected++;
      if (r.status === "rejected") {
        summary.excluded_rejected++;
        continue;
      }
      const rawUrl = (r.image_url ?? "").trim();
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
        summary.missing_image_url++;
        continue;
      }
      if (r.permanent_image_url && r.image_storage_provider === "cloudinary") {
        summary.already_valid_cloudinary++;
        continue;
      }

      summary.eligible++;
      const hash = sha256(rawUrl);
      if (seenHashes.has(hash)) {
        summary.duplicate_urls++;
      } else {
        seenHashes.add(hash);
        summary.estimated_new_uploads++;
      }

      candidates.push({
        record_id: r.id,
        content_type: t,
        source_field: "image_url",
        source_url: rawUrl,
        source_url_hash: hash,
        source_version: r.preparation_version ?? 0,
        status: "pending"
      });
    }
  }

  if (execute && candidates.length > 0) {
    for (let i = 0; i < candidates.length; i += batchSize) {
      const slice = candidates.slice(i, i + batchSize);
      const { data, error } = await sb
        .from("media_upload_jobs")
        .upsert(slice, {
          onConflict: "content_type,record_id,source_field,source_url_hash,source_version",
          ignoreDuplicates: true
        })
        .select("id");
      if (error) throw new Error(`Batch enqueue failed: ${error.message}`);
      summary.enqueued_jobs += (data ?? []).length;
    }
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
