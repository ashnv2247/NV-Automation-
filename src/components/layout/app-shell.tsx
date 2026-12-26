"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { HiveLogo } from "@/components/brand/hive-logo";
import {
  Activity,
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ContactRound,
  FileCode2,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Share2,
  Sun,
  Tag,
  UserRoundSearch,
  Users,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { useThemeStore } from "@/components/providers/app-providers";
import { getSupabaseBrowserClient } from "@/lib/database/supabase-browser";

const mainLinks = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/human-review", label: "Human Review", icon: ClipboardCheck },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/businesses", label: "Businesses", icon: Building2 },
  { href: "/magazines", label: "Magazines", icon: BookOpen },
  { href: "/offers", label: "Offers", icon: Tag },
  { href: "/social-media", label: "Social Media", icon: Share2 },
  { href: "/leads", label: "Leads", icon: UserRoundSearch },
  { href: "/contacts", label: "Contacts", icon: ContactRound },
  { href: "/outreach/segments", label: "Segments", icon: Users },
  { href: "/outreach/templates", label: "Templates", icon: Mail },
  { href: "/outreach/campaigns", label: "Campaigns", icon: Megaphone }
] as const;

const workflowLinks: Array<{ href: string; label: string; icon: typeof LayoutDashboard }> = [];

const utilityLinks = [
  { href: "/agent-guide", label: "Agent guide", icon: BookOpen },
  { href: "/agents", label: "Muse agents", icon: Bot },
  { href: "/settings/api", label: "API docs", icon: FileCode2 },
  { href: "/settings/users", label: "Operators", icon: Users }
] as const;

const topLinks = [
  { href: "/dashboard", label: "Overview", match: (path: string) => path === "/dashboard" },
  { href: "/human-review", label: "Human Review", match: (path: string) => path.startsWith("/human-review") },
  { href: "/events", label: "Content", match: (path: string) => ["/events", "/businesses", "/magazines", "/offers", "/social-media"].some((p) => path.startsWith(p)) },
  { href: "/leads", label: "Outreach", match: (path: string) => ["/leads", "/contacts", "/outreach"].some((p) => path.startsWith(p)) },
  { href: "/agents", label: "Agents", match: (path: string) => ["/agents", "/agent-guide", "/settings"].some((p) => path.startsWith(p)) }
];

type SessionPayload = { active_operator: { name: string; email: string; role: string } };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const { dark, toggle } = useThemeStore();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("nv_sidebar_expanded");
      if (saved === "false") setSidebarExpanded(false);
    } catch {
      // Ignore storage errors
    }
  }, []);

  function toggleSidebar() {
    setSidebarExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("nv_sidebar_expanded", String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  const { data: session } = useQuery<SessionPayload>({
    queryKey: ["ops-session"],
    queryFn: async () => {
      const response = await fetch("/api/ops/session", { cache: "no-store" });
      const body = await response.json();
      if (!body.success) throw new Error(body.error?.message ?? "Session unavailable.");
      return body.data;
    }
  });

  const { data: reviewSummary } = useQuery<{ metrics?: { batches_awaiting_review?: number } }>({
    queryKey: ["human-review-batches"],
    queryFn: async () => {
      const res = await fetch("/api/ops/human-review/batches", { cache: "no-store" });
      const json = await res.json();
      return json.success ? json.data : {};
    },
    staleTime: 30_000
  });
  const pendingReviewCount = reviewSummary?.metrics?.batches_awaiting_review ?? 0;

  const operator = session?.active_operator;
  const initials =
    operator?.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() ?? "NV";

  async function signOut() {
    await getSupabaseBrowserClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  function closeMenu() {
    setMobileOpen(false);
  }

  function SidebarLink({
    href,
    label,
    icon: Icon
  }: {
    href: string;
    label: string;
    icon: typeof Activity;
  }) {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    if (!sidebarExpanded) {
      return (
        <Link
          href={href}
          onClick={closeMenu}
          title={label}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={`group relative grid h-11 w-11 place-items-center rounded-2xl transition-colors ${
            active
              ? "bg-ink text-white shadow-sm"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="pointer-events-none absolute left-full z-30 ml-2.5 hidden whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-white shadow-lg group-hover:block group-focus-visible:block">
            {label}
          </span>
        </Link>
      );
    }

    const badgeCount = href === "/human-review" && pendingReviewCount > 0 ? pendingReviewCount : 0;

    return (
      <Link
        href={href}
        onClick={closeMenu}
        aria-current={active ? "page" : undefined}
        className={`flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors ${
          active
            ? "bg-ink text-white shadow-sm"
            : "text-muted-foreground hover:bg-muted/90 hover:text-foreground"
        }`}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate">{label}</span>
        {badgeCount > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
              active ? "bg-white/20 text-white" : "bg-[var(--hr-forest)] text-white"
            }`}
          >
            {badgeCount}
          </span>
        )}
      </Link>
    );
  }

  function GroupLabel({ children: label }: { children: string }) {
    if (!sidebarExpanded) {
      return <span className="my-2 block h-px w-7 bg-border/80" aria-hidden="true" />;
    }
    return (
      <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
        {label}
      </p>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      <header className="z-20 flex h-[68px] shrink-0 items-center justify-between gap-4 border-b border-border/70 bg-card/95 px-4 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="grid h-10 w-10 place-items-center rounded-xl border bg-card hover:bg-muted lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={sidebarExpanded}
            aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            title={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            className="hidden h-9 w-9 place-items-center rounded-xl border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:grid"
          >
            {sidebarExpanded ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>

          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 pl-0.5">
            <HiveLogo className="h-9 w-9 shrink-0 shadow-sm rounded-xl" />
            <span className="hidden min-w-0 text-sm font-semibold tracking-tight text-foreground sm:block">
              Hive - NV Operator
              <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                Neighbourhood Voice
              </span>
            </span>
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden min-w-0 items-center gap-1 rounded-full border border-border/60 bg-muted/80 p-1 xl:flex"
        >
          {topLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.match(pathname) ? "page" : undefined}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                link.match(pathname)
                  ? "bg-ink text-white shadow-sm"
                  : "text-muted-foreground hover:bg-card hover:text-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/activity"
            title="Activity"
            aria-label="Activity"
            className="grid h-9 w-9 place-items-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Activity className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            title={dark ? "Use light theme" : "Use dark theme"}
            className="grid h-9 w-9 place-items-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="ml-1 hidden items-center gap-2.5 rounded-full border bg-card py-1 pl-1 pr-3.5 sm:flex">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brandSoft text-xs font-bold text-brandSoft-foreground dark:bg-orange-950 dark:text-orange-200">
              {initials}
            </span>
            <span className="max-w-36 truncate text-xs font-semibold">
              {operator?.name ?? "Operator"}
              <span className="block truncate text-[10px] font-normal capitalize text-muted-foreground">
                {operator?.role.replaceAll("_", " ") ?? ""}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="grid h-9 w-9 place-items-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={`nv-sidebar hidden h-full shrink-0 flex-col overflow-hidden border-r border-border/70 bg-card lg:flex ${
            sidebarExpanded ? "w-[252px] px-3 py-4" : "w-[76px] items-center px-2 py-4"
          }`}
        >
          <nav
            aria-label="Section navigation"
            className={`flex flex-1 flex-col overflow-y-auto overscroll-contain ${
              sidebarExpanded ? "gap-0.5" : "items-center gap-1.5"
            }`}
          >
            {mainLinks.slice(0, 6).map((link) => (
              <SidebarLink key={link.href} {...link} />
            ))}

            <GroupLabel>Outreach</GroupLabel>
            {mainLinks.slice(6).map((link) => (
              <SidebarLink key={link.href} {...link} />
            ))}

            <GroupLabel>System</GroupLabel>
            {utilityLinks
              .filter((link) => link.href !== "/settings/users" || operator?.role === "super_admin")
              .map((link) => (
                <SidebarLink key={link.href} {...link} />
              ))}
          </nav>

          <div className={`mt-3 border-t border-border/60 pt-3 ${sidebarExpanded ? "" : "flex justify-center"}`}>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={sidebarExpanded}
              className={`flex items-center rounded-xl text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${
                sidebarExpanded ? "h-9 w-full gap-2.5 px-3" : "h-10 w-10 justify-center"
              }`}
              title={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            >
              {sidebarExpanded ? (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span>Collapse sidebar</span>
                </>
              ) : (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              )}
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain bg-background p-4 sm:p-6 lg:p-7">{children}</main>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            onClick={closeMenu}
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
          />
          <aside className="nv-drawer-left relative flex h-full w-[290px] max-w-[85vw] flex-col bg-card p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b pb-3">
              <span className="text-sm font-semibold">Navigation</span>
              <button
                type="button"
                onClick={closeMenu}
                aria-label="Close navigation"
                className="grid h-9 w-9 place-items-center rounded-xl border hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="space-y-1 overflow-y-auto overscroll-contain">
              {[
                ...mainLinks,
                ...workflowLinks,
                ...utilityLinks.filter((link) => link.href !== "/settings/users" || operator?.role === "super_admin")
              ].map((link) => {
                const Icon = link.icon;
                const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={closeMenu}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      active ? "bg-ink text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}
    </div>
  );
}
