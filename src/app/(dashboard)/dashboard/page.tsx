"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ColDef } from "ag-grid-community";
import { ArrowRight, ArrowUpRight, Building2, CalendarDays, ContactRound, Megaphone, RefreshCw, Search, Send, Tag, UserRoundSearch } from "lucide-react";
import { OpsGrid } from "@/components/ui/ops-grid";
import { StatusBadge } from "@/components/ui/status-badge";

type RecentRecord = { id: string; title: string; type: string; status: string; updated_at: string; href: string };
type Overview = { operator: { name: string; role: string }; counts: Record<string, number>; recent: RecentRecord[] };

const contentTypes = [
  { key: "events", label: "Events", href: "/events", icon: CalendarDays, color: "bg-primary", dot: "bg-primary" },
  { key: "businesses", label: "Businesses", href: "/businesses", icon: Building2, color: "bg-sky-500", dot: "bg-sky-500" },
  { key: "offers", label: "Offers", href: "/offers", icon: Tag, color: "bg-emerald-500", dot: "bg-emerald-500" }
] as const;

type MetricTone = "coral" | "sky" | "violet" | "emerald";

const METRIC_TONE_CLASSES: Record<MetricTone, { card: string; label: string; iconWrap: string; arrow: string }> = {
  coral: {
    card: "border-primary bg-gradient-to-br from-[#F1663A] to-[#EA580C] text-white shadow-md shadow-orange-500/15",
    label: "text-white/90",
    iconWrap: "bg-white/20 text-white",
    arrow: "text-white/85"
  },
  sky: {
    card: "border-sky-200/80 bg-sky-50/75 text-foreground hover:border-sky-300 dark:border-sky-800/50 dark:bg-sky-950/30",
    label: "text-sky-900/75 dark:text-sky-200/80",
    iconWrap: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
    arrow: "text-sky-600 dark:text-sky-300"
  },
  violet: {
    card: "border-violet-200/80 bg-violet-50/75 text-foreground hover:border-violet-300 dark:border-violet-800/50 dark:bg-violet-950/30",
    label: "text-violet-900/75 dark:text-violet-200/80",
    iconWrap: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
    arrow: "text-violet-600 dark:text-violet-300"
  },
  emerald: {
    card: "border-emerald-200/80 bg-emerald-50/75 text-foreground hover:border-emerald-300 dark:border-emerald-800/50 dark:bg-emerald-950/30",
    label: "text-emerald-900/75 dark:text-emerald-200/80",
    iconWrap: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    arrow: "text-emerald-600 dark:text-emerald-300"
  }
};

function MetricCard({ label, value, href, icon: Icon, tone = "sky" }: { label: string; value: number; href: string; icon: typeof Megaphone; tone?: MetricTone }) {
  const t = METRIC_TONE_CLASSES[tone];
  return <Link href={href} className={`group flex min-h-36 flex-col justify-between rounded-[20px] border p-5 transition-transform hover:-translate-y-0.5 focus-visible:ring-2 ${t.card}`}>
    <div className="flex items-center justify-between gap-3"><span className={`text-sm font-medium ${t.label}`}>{label}</span><span className={`grid h-9 w-9 place-items-center rounded-full ${t.iconWrap}`}><Icon className="h-[18px] w-[18px]" /></span></div>
    <div className="flex items-end justify-between"><strong className="text-[34px] font-semibold leading-none tracking-tight tabular-nums">{value.toLocaleString("en-AU")}</strong><ArrowUpRight className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${t.arrow}`} /></div>
  </Link>;
}

export default function DashboardPage() {
  const [search, setSearch] = useState("");
  const { data, isLoading, error, refetch, isFetching } = useQuery<Overview>({
    queryKey: ["ops-dashboard"],
    queryFn: async () => {
      const response = await fetch("/api/ops/dashboard", { cache: "no-store" });
      const body = await response.json();
      if (!body.success) throw new Error(body.error?.message ?? "Unable to load overview.");
      return body.data;
    }
  });
  const counts = data?.counts ?? {};
  const contentTotal = (counts.events ?? 0) + (counts.businesses ?? 0) + (counts.offers ?? 0);
  const firstName = data?.operator.name.split(" ")[0] ?? "there";
  const mobileRecent = (data?.recent ?? []).filter(row => `${row.title} ${row.type} ${row.status}`.toLowerCase().includes(search.toLowerCase()));
  const columns = useMemo<ColDef<RecentRecord>[]>(() => [
    { headerName: "Record", field: "title", minWidth: 210, flex: 2,
      cellRenderer: (p: { data?: RecentRecord }) => p.data ? <Link href={p.data.href} className="font-medium text-foreground hover:text-primary hover:underline">{p.data.title}</Link> : null },
    { headerName: "Type", field: "type", minWidth: 125, flex: 0.8,
      cellRenderer: (p: { data?: RecentRecord }) => {
        if (!p.data) return null;
        const t = p.data.type.toLowerCase();
        const badge =
          t.includes("event")
            ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60"
            : t.includes("business")
              ? "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60"
              : t.includes("offer")
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60"
                : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
        return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${badge}`}>{p.data.type}</span>;
      }
    },
    { headerName: "Status", field: "status", minWidth: 165, flex: 1,
      cellRenderer: (p: { data?: RecentRecord }) => p.data ? <StatusBadge status={p.data.status} /> : null },
    { headerName: "Updated", field: "updated_at", minWidth: 160, flex: 1,
      valueFormatter: p => p.value ? new Date(String(p.value)).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "" }
  ], []);

  return <div className="space-y-5 lg:space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4 pb-1">
      <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Operations overview</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] text-foreground sm:text-[38px]">Welcome back, {firstName}</h1><p className="mt-2 text-sm text-muted-foreground sm:text-[15px]">Keep your community content and outreach moving from one place.</p></div>
      <button type="button" onClick={() => refetch()} disabled={isFetching} className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-sm hover:bg-muted disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh</button>
    </header>

    {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error.message}</div>}
    <div className="grid gap-4 xl:grid-cols-[1.05fr_1fr]">
      <section className="flex min-h-[306px] flex-col justify-between rounded-[22px] border bg-card p-6 shadow-sm shadow-black/5 sm:p-7">
        <div><div className="mb-7 inline-flex items-center gap-2 rounded-full bg-brandSoft px-3 py-1.5 text-xs font-semibold text-brandSoft-foreground dark:bg-orange-950/40 dark:text-orange-200"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Canonical repository</div><p className="text-sm text-muted-foreground">Content records</p><div className="mt-2 flex items-end gap-3"><strong className="text-[52px] font-semibold leading-none tracking-[-0.065em] tabular-nums sm:text-[64px]">{contentTotal.toLocaleString("en-AU")}</strong><span className="pb-1.5 text-sm text-muted-foreground">across events, businesses and offers</span></div><p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">Review the local stories, places and offers being prepared for Neighbourhood Voice.</p></div>
        <div className="mt-7 flex flex-wrap gap-2"><Link href="/events" className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90">Explore content <ArrowRight className="h-4 w-4" /></Link><Link href="/operations/screening" className="inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary">Screening queue</Link></div>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <MetricCard label="Leads" value={counts.leads ?? 0} href="/leads" icon={UserRoundSearch} tone="coral" />
        <MetricCard label="Contacts" value={counts.contacts ?? 0} href="/contacts" icon={ContactRound} tone="sky" />
        <MetricCard label="Campaigns" value={counts.campaigns ?? 0} href="/outreach/campaigns" icon={Megaphone} tone="violet" />
        <MetricCard label="Ready for Muse" value={counts.ready_campaigns ?? 0} href="/outreach/campaigns" icon={Send} tone="emerald" />
      </div>
    </div>

    <div className="grid gap-4 xl:grid-cols-[0.72fr_1.55fr]">
      <div className="space-y-4">
        <section className="rounded-[22px] border bg-card p-6 shadow-sm shadow-black/5"><div className="mb-5 flex items-center justify-between"><h2 className="text-base font-semibold tracking-tight">Content mix</h2><span className="text-xs text-muted-foreground">{contentTotal} total</span></div><div className="space-y-4">{contentTypes.map(item => { const Icon = item.icon; const value = counts[item.key] ?? 0; return <Link href={item.href} key={item.key} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring"><div className="mb-2 flex items-center gap-2 text-sm"><Icon className="h-4 w-4 text-muted-foreground" /><span className="flex-1">{item.label}</span><strong className="tabular-nums">{value}</strong></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${item.color}`} style={{ width: `${contentTotal ? value / contentTotal * 100 : 0}%` }} /></div></Link>; })}</div></section>
        <section className="rounded-[22px] bg-ink p-6 text-white dark:bg-ink"><p className="text-xs font-semibold uppercase tracking-wider text-white/55">Next step</p><h2 className="mt-3 text-xl font-semibold tracking-tight">Build your audience</h2><p className="mt-2 text-sm leading-6 text-white/65">Organize leads and contacts into segments before preparing a campaign.</p><Link href="/outreach/segments" className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-white/90">Open segments <ArrowRight className="h-4 w-4" /></Link></section>
      </div>
      <section className="min-w-0 rounded-[22px] border bg-card p-5 shadow-sm shadow-black/5 sm:p-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold tracking-tight">Recent records</h2><p className="mt-1 text-xs text-muted-foreground">Latest updates across content and outreach</p></div><label className="flex h-10 min-w-44 items-center gap-2 rounded-full border bg-background px-3 text-muted-foreground"><Search className="h-4 w-4" /><input aria-label="Search recent records" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search records" className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground" /></label></div>
        {isLoading ? <div className="grid h-72 place-items-center text-sm text-muted-foreground">Loading recent records…</div> : data?.recent.length ? <><div className="hidden sm:block"><OpsGrid rows={data.recent} columns={columns} height={386} quickFilterText={search} /></div><div className="space-y-2 sm:hidden">{mobileRecent.length ? mobileRecent.map(row => <Link href={row.href} key={`${row.type}-${row.id}`} className="block rounded-xl border bg-background/70 p-3.5 hover:border-primary/50"><div className="flex items-start justify-between gap-2"><span className="min-w-0 truncate text-sm font-semibold">{row.title}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" /></div><div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{row.type}</span><StatusBadge status={row.status} /><span className="ml-auto text-xs text-muted-foreground">{new Date(row.updated_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</span></div></Link>) : <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">No records match your search.</p>}</div></> : <div className="grid h-72 place-items-center rounded-2xl border border-dashed bg-background/70 px-6 text-center"><div><p className="font-medium">No records yet</p><p className="mt-1 text-sm text-muted-foreground">New content and outreach updates will appear here.</p><Link href="/leads" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Explore leads <ArrowRight className="h-4 w-4" /></Link></div></div>}
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground"><span>{data?.recent.length ?? 0} recent records</span><Link href="/activity" className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary">View activity <ArrowUpRight className="h-3.5 w-3.5" /></Link></div>
      </section>
    </div>
  </div>;
}
