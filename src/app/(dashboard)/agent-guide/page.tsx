"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Check, Copy, KeyRound, Layers, Rocket, ShieldCheck, Upload } from "lucide-react";

function CopyBlock({ title, code }: { title?: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-muted/30">
      <div className="flex items-center justify-between border-b border-border/60 bg-card/70 px-4 py-2.5">
        <span className="text-xs font-semibold text-foreground">{title ?? "Example"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-foreground/90 font-mono">{code}</pre>
    </div>
  );
}

export default function AgentGuidePage() {
  const [origin, setOrigin] = useState("https://nv-automation.vercel.app");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const onboardingPrompt = `You are an AI operations employee for the Neighbourhood Voice Automation Platform.

Connection:
- Base URL: ${origin}
- Auth Header: Authorization: Bearer <YOUR_AGENT_API_KEY>

Onboarding steps (run these first):
1. Fetch your full operating manual from: GET ${origin}/api/v1/agents/me/docs
2. Verify your live permissions via: GET ${origin}/api/v1/agents/me/onboarding
3. Inspect approved records awaiting Stage 2 preparation via: GET ${origin}/api/v1/stage2
4. Summarize your connection status, assigned role, and available records before making any changes.

Rules:
- Follow all workflow, validation, Cloudinary image storage, and security rules in AGENT.md.
- Never fabricate factual event, business, or offer details.
- Never publish automatically during Stage 2.`;

  const samplePrompts = [
    "Connect to Neighbourhood Voice, read AGENT.md, verify your permissions, and tell me what records are waiting.",
    "Show me all approved events in the latest batch and tell me which descriptions and images need improvement.",
    "Rewrite the descriptions for these approved events without inventing facts, upload branded images, and show me the preview.",
    "Commit the prepared events and mark them ready for the Website.",
    "Create a new outreach lead for a Maroubra plumber, add it to the Trades segment, and prepare a campaign template.",
    "List all qualified leads and active contacts, exclude suppressed emails, and check which campaigns are ready."
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-brandSoft px-3 py-1 text-xs font-semibold text-brandSoft-foreground">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Agent Onboarding &amp; Data Interaction Guide</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            How Muse, Dot &amp; Any AI Agent Interacts With Data
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Follow these step-by-step instructions to connect an external AI agent and let it read, screen, prepare,
            upload images, commit, and track records safely.
          </p>
        </div>

        <Link
          href="/agents"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>Issue Agent API Key</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </header>

      {/* Step 1 */}
      <section className="space-y-4 rounded-[22px] border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-xs font-bold text-white">1</span>
          <div>
            <h2 className="text-base font-semibold">Generate an Agent API Key</h2>
            <p className="text-xs text-muted-foreground">Every external agent authenticates using a scoped Bearer token.</p>
          </div>
        </div>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            Open{" "}
            <Link href="/agents" className="font-medium text-primary hover:underline">
              Muse agents (/agents)
            </Link>{" "}
            and select an agent (e.g. <strong>W01</strong> for Research &amp; Stage 2 Preparation, or{" "}
            <strong>W04B</strong> for Stage 3 Publishing).
          </li>
          <li>Click <strong>Create Credential</strong> and copy the generated Bearer secret once.</li>
          <li>
            Always pass it in the header:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">Authorization: Bearer &lt;AGENT_API_KEY&gt;</code>
          </li>
        </ol>
      </section>

      {/* Step 2 */}
      <section className="space-y-4 rounded-[22px] border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-sky-600 text-xs font-bold text-white">2</span>
          <div>
            <h2 className="text-base font-semibold">Give the Agent Full Platform Context</h2>
            <p className="text-xs text-muted-foreground">
              Paste this prompt into Muse, Dot, ChatGPT, or Claude so it automatically downloads <code>AGENT.md</code> and checks its permissions.
            </p>
          </div>
        </div>
        <CopyBlock title="Copy-Paste Onboarding Prompt" code={onboardingPrompt} />
        <CopyBlock
          title="Or Test Connectivity Directly via HTTP"
          code={`# 1. Verify live permissions & storage configuration
curl -H "Authorization: Bearer <AGENT_API_KEY>" ${origin}/api/v1/agents/me/onboarding

# 2. Download the canonical AGENT.md manual
curl -H "Authorization: Bearer <AGENT_API_KEY>" ${origin}/api/v1/agents/me/docs

# 3. Inspect OpenAPI schema
curl ${origin}/api/v1/openapi.json`}
        />
      </section>

      {/* Step 3 */}
      <section className="space-y-4 rounded-[22px] border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-violet-600 text-xs font-bold text-white">3</span>
          <div>
            <h2 className="text-base font-semibold">Stage 1 — Submit &amp; Screen Records</h2>
            <p className="text-xs text-muted-foreground">
              Research agents submit new events/businesses into <code>pending_screening</code>; screening moves them to <code>accepted</code> or <code>rejected</code>.
            </p>
          </div>
        </div>
        <CopyBlock
          title="Stage 1 Canonical API (/api/v1/canonical)"
          code={`# List records (filter by type, stage, status, is_published, search)
curl -H "Authorization: Bearer <AGENT_API_KEY>" \\
  "${origin}/api/v1/canonical?type=event&stage=screening"

# Submit a new event into pending_screening
curl -X POST -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"type":"event","data":{"title":"Coogee Beach Market","suburb":"Coogee","starts_at":"2027-02-15T09:00:00Z","description":"Local makers market."}}' \\
  ${origin}/api/v1/canonical

# Bulk approve records
curl -X PATCH -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"action":"bulk_transition","type":"event","ids":["<RECORD_UUID>"],"target_status":"accepted"}' \\
  ${origin}/api/v1/canonical`}
        />
      </section>

      {/* Step 4 */}
      <section className="space-y-4 rounded-[22px] border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-amber-600 text-xs font-bold text-white">4</span>
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-600" />
              <span>Stage 2 — Assess Readiness, Edit Drafts, Upload Cloudinary Images &amp; Commit</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Agents work on versioned drafts (preserving original data), upload permanent Cloudinary images, and commit ready records without auto-publishing.
            </p>
          </div>
        </div>
        <CopyBlock
          title="Stage 2 Preparation API (/api/v1/stage2 & /api/v1/stage2/assets)"
          code={`# 1. List approved records with deterministic readiness checks
curl -H "Authorization: Bearer <AGENT_API_KEY>" \\
  "${origin}/api/v1/stage2?type=event"

# 2. Check batch-level preparation progress
curl -H "Authorization: Bearer <AGENT_API_KEY>" \\
  "${origin}/api/v1/stage2?mode=batches"

# 3. Update draft copy (with optimistic concurrency expected_version)
curl -X POST -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"action":"update_draft","type":"event","id":"<RECORD_UUID>","expected_version":0,"draft":{"description":"Complete verified description."}}' \\
  ${origin}/api/v1/stage2

# 4. Upload permanent image to Cloudinary (multipart file OR external image_url)
curl -X POST -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"type":"event","id":"<RECORD_UUID>","image_url":"https://example.com/poster.jpg","purpose":"cover"}' \\
  ${origin}/api/v1/stage2/assets

# 5. Commit final content & mark Website ready (never triggers auto-publish)
curl -X POST -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"action":"commit","type":"event","id":"<RECORD_UUID>","channels":{"website":"ready"}}' \\
  ${origin}/api/v1/stage2`}
        />
      </section>

      {/* Step 5 */}
      <section className="space-y-4 rounded-[22px] border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white">5</span>
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Rocket className="h-4 w-4 text-emerald-600" />
              <span>Stage 3 — Publish &amp; Report Outcome</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Once a record is <code>ready_to_publish</code>, the publishing agent publishes to Neighbourhood Voice and records the live URL.
            </p>
          </div>
        </div>
        <CopyBlock
          title="Report Publication Result (/api/v1/canonical)"
          code={`curl -X PATCH -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"action":"report_publication","type":"event","id":"<RECORD_UUID>","success":true,"published_url":"https://www.neighbourhoodvoice.com.au/events/coogee-market"}' \\
  ${origin}/api/v1/canonical`}
        />
      </section>

      {/* Step 6: Outreach */}
      <section className="space-y-4 rounded-[22px] border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-rose-600 text-xs font-bold text-white">6</span>
          <div>
            <h2 className="text-base font-semibold">Outreach — Leads, Contacts, Segments, Templates, Campaigns &amp; Suppressions</h2>
            <p className="text-xs text-muted-foreground">
              Manage outreach pipelines via <code>/api/ops/outreach/&lt;resource&gt;</code> (<code>leads</code>,{" "}
              <code>contacts</code>, <code>segments</code>, <code>templates</code>, <code>campaigns</code>,{" "}
              <code>suppressions</code>).
            </p>
          </div>
        </div>
        <div className="grid gap-3 text-xs text-muted-foreground sm:grid-cols-2">
          <div className="rounded-xl border bg-muted/20 p-3.5 space-y-1">
            <p className="font-semibold text-foreground">Core Resources</p>
            <p><code>leads</code>: business_name, email, suburb, category, lead_status (<code>new</code> → <code>qualified</code> → <code>converted</code>)</p>
            <p><code>contacts</code>: display_name, email, business_id, contact_status, newsletter_subscription_status</p>
            <p><code>segments</code>: segment_name, segment_status (<code>active</code> / <code>archived</code>)</p>
          </div>
          <div className="rounded-xl border bg-muted/20 p-3.5 space-y-1">
            <p className="font-semibold text-foreground">Campaign &amp; Safety Endpoints</p>
            <p><code>templates</code>: template_name, email_subject, html_content, email_template_status</p>
            <p><code>campaigns</code>: campaign_name, campaign_type, email_template_id, start_date, end_date</p>
            <p><code>suppressions</code>: email, suppression_scope (<code>all_email</code> | <code>newsletter</code> | <code>marketing_outreach</code>)</p>
          </div>
        </div>
        <CopyBlock
          title="Agent Outreach API (/api/v1/outreach)"
          code={`# 1. Read ready campaigns & their email templates (subject, html, text)
curl -H "Authorization: Bearer <AGENT_API_KEY>" \\
  "${origin}/api/v1/outreach?mode=campaigns&status=ready"

# 2. Fetch eligible recipients (excludes suppressed/unsubscribed emails)
curl -H "Authorization: Bearer <AGENT_API_KEY>" \\
  "${origin}/api/v1/outreach?mode=audience&campaign_id=<CAMPAIGN_UUID>"

# 3. Mark campaign in_progress while sending, then completed when done
curl -X PATCH -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"action":"update_campaign_status","id":"<CAMPAIGN_UUID>","status":"in_progress"}' \\
  ${origin}/api/v1/outreach

# 4. Update a lead status to contacted after sending an email
curl -X PATCH -H "Authorization: Bearer <AGENT_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"action":"update_lead_status","id":"<LEAD_UUID>","lead_status":"contacted"}' \\
  ${origin}/api/v1/outreach`}
        />
      </section>

      {/* Example Prompts */}
      <section className="space-y-3 rounded-[22px] border border-emerald-200/80 bg-emerald-50/40 p-6 dark:border-emerald-800/40 dark:bg-emerald-950/20">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4" />
          <span>Example Commands You Can Give Muse or Dot</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {samplePrompts.map((p, idx) => (
            <CopyBlock key={idx} title={`Prompt ${idx + 1}`} code={p} />
          ))}
        </div>
        <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
          <Upload className="h-3.5 w-3.5" />
          <span>Full technical contract lives in <code>AGENT.md</code> and <code>GET /api/v1/agents/me/docs</code>.</span>
        </p>
      </section>
    </div>
  );
}
