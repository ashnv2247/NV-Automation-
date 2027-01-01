"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Home,
  Inbox,
  Layers,
  LayoutGrid,
  LogOut,
  Mail,
  Menu,
  Megaphone,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Tag,
  Users,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/database/supabase-browser";
import { hiveBrand } from "@/lib/hive/assets";

type SessionPayload = { active_operator: { name: string; email: string; role: string } };

const WEBSITE_SUB_LINKS = [
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/businesses", label: "Businesses", icon: Building2 },
  { href: "/offers", label: "Offers", icon: Tag },
  { href: "/magazines", label: "Magazines", icon: BookOpen }
] as const;

const SOCIAL_SUB_LINKS = [
  { href: "/social-media", label: "Overview", icon: LayoutGrid },
  { href: "/social-media/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/social-media/content-studio", label: "Content Studio", icon: Layers },
  { href: "/social-media/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/social-media/newsletters", label: "Newsletters", icon: Newspaper },
  { href: "/social-media/ai-team", label: "AI Team", icon: Users },
  { href: "/social-media/activity", label: "Activity Logs", icon: ClipboardList }
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [contentExpanded, setContentExpanded] = useState(true);
  const [socialExpanded, setSocialExpanded] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("hive_sidebar_collapsed") === "true") {
        setCollapsed(true);
      }
      if (window.localStorage.getItem("hive_social_expanded") === "true") {
        setSocialExpanded(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isInsideWebsiteContent =
    pathname.startsWith("/website-content") ||
    pathname.startsWith("/events") ||
    pathname.startsWith("/businesses") ||
    pathname.startsWith("/offers") ||
    pathname.startsWith("/magazines");

  const isInsideSocialMedia =
    pathname.startsWith("/social-media") || pathname.startsWith("/division-b");

  useEffect(() => {
    if (isInsideWebsiteContent) setContentExpanded(true);
  }, [isInsideWebsiteContent]);

  useEffect(() => {
    if (isInsideSocialMedia) setSocialExpanded(true);
  }, [isInsideSocialMedia]);

  function toggleSocialExpanded() {
    setSocialExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("hive_social_expanded", String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  function toggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("hive_sidebar_collapsed", String(next));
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

  const { data: reviewSummary } = useQuery<{ metrics?: { items_awaiting_review?: number; batches_awaiting_review?: number } }>({
    queryKey: ["human-review-batches"],
    queryFn: async () => {
      const res = await fetch("/api/ops/human-review/batches", { cache: "no-store" });
      const json = await res.json();
      return json.success ? json.data : {};
    },
    staleTime: 30_000
  });

  const { data: divBPending } = useQuery<{ total_pending?: number }>({
    queryKey: ["divb-pending-reviews-badge"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/pending-reviews", { cache: "no-store" });
      if (!res.ok) return {};
      const json = await res.json();
      return json.success ? json.data : {};
    },
    staleTime: 60_000,
    retry: false
  });

  const pendingReviewCount =
    (reviewSummary?.metrics?.items_awaiting_review ?? 0) + (divBPending?.total_pending ?? 0);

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

  function closeMobile() {
    setMobileOpen(false);
  }

  function NavItem({
    href,
    label,
    icon: Icon,
    active,
    badge,
    nested = false
  }: {
    href: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    badge?: number;
    nested?: boolean;
  }) {
    if (collapsed && !mobileOpen) {
      return (
        <Link
          href={href}
          onClick={closeMobile}
          title={label}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={`group relative mx-auto grid h-10 w-10 place-items-center rounded-[4px] transition-colors ${
            active
              ? "border-l-[3px] border-[var(--hive-amber)] bg-[var(--hive-olive)] text-[#F6F0E5]"
              : "text-[#C8C3B5] hover:bg-white/10 hover:text-[#F6F0E5]"
          }`}
        >
          <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
          {Boolean(badge && badge > 0) && (
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--hive-amber)]" />
          )}
        </Link>
      );
    }

    return (
      <Link
        href={href}
        onClick={closeMobile}
        aria-current={active ? "page" : undefined}
        className={`flex h-9 items-center gap-2.5 rounded-[4px] text-[13px] font-medium transition-colors ${
          nested ? "pl-8 pr-2.5 text-[12.5px]" : "px-2.5"
        } ${
          active
            ? "border-l-[3px] border-[var(--hive-amber)] bg-[var(--hive-olive)] text-[#F6F0E5]"
            : "border-l-[3px] border-transparent text-[#D6D0C2] hover:bg-white/5 hover:text-[#F6F0E5]"
        }`}
      >
        <Icon className="h-[16px] w-[16px] shrink-0 opacity-90" aria-hidden="true" />
        <span className="flex-1 truncate">{label}</span>
        {Boolean(badge && badge > 0) && (
          <span className="hive-mono rounded-full bg-[var(--hive-amber)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#1D170E]">
            {badge}
          </span>
        )}
      </Link>
    );
  }

  function SectionLabel({ children }: { children: string }) {
    if (collapsed && !mobileOpen) {
      return <span className="mx-auto my-2 block h-px w-6 bg-white/15" aria-hidden="true" />;
    }
    return (
      <p className="hive-mono px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8E8B7F]">
        {children}
      </p>
    );
  }

  function SidebarContent() {
    return (
      <div className="flex h-full flex-col">
        {/* Brand */}
        <div className={`flex h-[68px] shrink-0 items-center border-b border-[var(--hive-sidebar-border)] ${collapsed && !mobileOpen ? "justify-center px-2" : "justify-between px-4"}`}>
          <Link href="/dashboard" onClick={closeMobile} className="flex items-center gap-3 min-w-0">
            <img
              src={hiveBrand.mark}
              alt="HIVE"
              className="h-9 w-9 shrink-0 object-contain"
            />
            {(!collapsed || mobileOpen) && (
              <div className="min-w-0">
                <span className="hive-serif block text-[19px] font-bold leading-none tracking-[0.06em] text-[#F5F0E5]">
                  HIVE
                </span>
                <span className="hive-mono mt-1 block text-[9px] font-medium uppercase tracking-[0.2em] text-[#A29E90]">
                  Dispatch Room
                </span>
              </div>
            )}
          </Link>
          {mobileOpen && (
            <button
              type="button"
              onClick={closeMobile}
              aria-label="Close navigation"
              className="grid h-8 w-8 place-items-center rounded-[4px] text-[#D6D0C2] hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav aria-label="Main navigation" className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          <SectionLabel>Workspace</SectionLabel>
          <NavItem
            href="/dashboard"
            label="Home"
            icon={Home}
            active={pathname === "/dashboard" || pathname === "/"}
          />
          <NavItem
            href="/human-review"
            label="Review inbox"
            icon={Inbox}
            active={pathname.startsWith("/human-review")}
            badge={pendingReviewCount}
          />

          <SectionLabel>Departments</SectionLabel>
          <div className="space-y-0.5">
            {(!collapsed || mobileOpen) ? (
              <div className="flex items-center">
                <Link
                  href="/website-content"
                  onClick={closeMobile}
                  aria-current={pathname === "/website-content" ? "page" : undefined}
                  className={`flex h-9 flex-1 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] font-medium transition-colors ${
                    pathname === "/website-content"
                      ? "border-l-[3px] border-[var(--hive-amber)] bg-[var(--hive-olive)] text-[#F6F0E5]"
                      : "border-l-[3px] border-transparent text-[#D6D0C2] hover:bg-white/5 hover:text-[#F6F0E5]"
                  }`}
                >
                  <Layers className="h-[16px] w-[16px] shrink-0 opacity-90" aria-hidden="true" />
                  <span className="truncate">Website &amp; Content</span>
                </Link>
                <button
                  type="button"
                  aria-label={contentExpanded ? "Collapse Website & Content" : "Expand Website & Content"}
                  aria-expanded={contentExpanded}
                  onClick={() => setContentExpanded((v) => !v)}
                  className="grid h-8 w-7 place-items-center rounded-[4px] text-[#A29E90] hover:bg-white/10 hover:text-[#F6F0E5]"
                >
                  {contentExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
              </div>
            ) : (
              <NavItem
                href="/website-content"
                label="Website & Content"
                icon={Layers}
                active={isInsideWebsiteContent}
              />
            )}

            {contentExpanded && (!collapsed || mobileOpen) && (
              <div className="ml-4 space-y-0.5 border-l border-white/15 pl-1">
                {WEBSITE_SUB_LINKS.map((sub) => (
                  <NavItem
                    key={sub.href}
                    href={sub.href}
                    label={sub.label}
                    icon={sub.icon}
                    active={pathname === sub.href || pathname.startsWith(`${sub.href}/`)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="space-y-0.5">
            {(!collapsed || mobileOpen) ? (
              <div className="flex items-center">
                <Link
                  href="/social-media"
                  onClick={() => {
                    closeMobile();
                    setSocialExpanded(true);
                    try {
                      window.localStorage.setItem("hive_social_expanded", "true");
                    } catch {
                      // ignore
                    }
                  }}
                  aria-current={pathname === "/social-media" ? "page" : undefined}
                  className={`flex h-9 flex-1 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] font-medium transition-colors ${
                    isInsideSocialMedia
                      ? "bg-[#2C362B] text-[#F5F0E5]"
                      : "text-[#D6D0C2] hover:bg-white/5 hover:text-[#F6F0E5]"
                  }`}
                >
                  <Megaphone className="h-[16px] w-[16px] shrink-0 opacity-90" aria-hidden="true" />
                  <span className="truncate">Social Media</span>
                </Link>
                <button
                  type="button"
                  aria-label={socialExpanded ? "Collapse Social Media" : "Expand Social Media"}
                  aria-expanded={socialExpanded}
                  onClick={toggleSocialExpanded}
                  className="grid h-8 w-7 place-items-center rounded-[4px] text-[#A29E90] hover:bg-white/10 hover:text-[#F6F0E5]"
                >
                  {socialExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
              </div>
            ) : (
              <NavItem
                href="/social-media"
                label="Social Media"
                icon={Megaphone}
                active={isInsideSocialMedia}
              />
            )}

            {socialExpanded && (!collapsed || mobileOpen) && (
              <div className="ml-4 space-y-0.5 border-l border-white/15 pl-1">
                {SOCIAL_SUB_LINKS.map((sub) => {
                  const isActive =
                    sub.href === "/social-media"
                      ? pathname === "/social-media" || pathname === "/division-b"
                      : pathname === sub.href ||
                        pathname.startsWith(`${sub.href}/`) ||
                        (sub.href === "/social-media/campaigns" && pathname.startsWith("/division-b/campaigns")) ||
                        (sub.href === "/social-media/content-studio" && pathname.startsWith("/division-b/content-studio")) ||
                        (sub.href === "/social-media/calendar" && pathname.startsWith("/division-b/calendar")) ||
                        (sub.href === "/social-media/newsletters" && pathname.startsWith("/division-b/newsletters")) ||
                        (sub.href === "/social-media/ai-team" && pathname.startsWith("/division-b/employees")) ||
                        (sub.href === "/social-media/activity" && pathname.startsWith("/division-b/activity"));
                  return (
                    <NavItem
                      key={sub.href}
                      href={sub.href}
                      label={sub.label}
                      icon={sub.icon}
                      active={isActive}
                    />
                  );
                })}
              </div>
            )}
          </div>
          <NavItem
            href="/outreach"
            label="Outreach"
            icon={Mail}
            active={
              pathname.startsWith("/outreach") ||
              pathname.startsWith("/leads") ||
              pathname.startsWith("/contacts")
            }
          />

          <SectionLabel>Team</SectionLabel>
          <NavItem
            href="/ai-employees"
            label="AI Employees"
            icon={Bot}
            active={pathname.startsWith("/ai-employees")}
          />
          <NavItem
            href="/activity"
            label="Activity"
            icon={Activity}
            active={pathname.startsWith("/activity")}
          />
          <NavItem
            href="/settings"
            label="Settings"
            icon={Settings}
            active={pathname.startsWith("/settings") || pathname.startsWith("/agents") || pathname.startsWith("/agent-guide")}
          />
        </nav>

        {/* Footer: Operator + Collapse + Sign Out */}
        <div className="border-t border-white/10 p-2.5 space-y-1.5">
          {(!collapsed || mobileOpen) && (
            <div className="flex items-center gap-2.5 rounded-[4px] bg-white/5 px-2.5 py-2">
              <span className="hive-mono grid h-7 w-7 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-amber)] text-[11px] font-bold text-[#1D170E]">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#F6F0E5]">
                  {operator?.name ?? "Operator"}
                </p>
                <p className="hive-mono truncate text-[10px] capitalize text-[#A29E90]">
                  {operator?.role.replaceAll("_", " ") ?? "Active session"}
                </p>
              </div>
              <button
                type="button"
                onClick={signOut}
                title="Sign out"
                aria-label="Sign out"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-[3px] text-[#C8C3B5] hover:bg-white/10 hover:text-[#F6F0E5]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!mobileOpen && (
            <button
              type="button"
              onClick={toggleCollapse}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden h-8 w-full items-center justify-center gap-2 rounded-[4px] text-[11px] text-[#A29E90] hover:bg-white/5 hover:text-[#F6F0E5] lg:flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <>
                  <PanelLeftClose className="h-3.5 w-3.5" />
                  <span>Collapse sidebar</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  const isFullBleedRoute =
    pathname === "/" ||
    pathname === "/dashboard" ||
    pathname === "/website-content" ||
    pathname === "/events" ||
    pathname === "/businesses" ||
    pathname === "/offers" ||
    pathname === "/magazines" ||
    pathname === "/human-review" ||
    (pathname.startsWith("/human-review/") && pathname.split("/").length >= 5) ||
    pathname === "/social-media" ||
    pathname.startsWith("/social-media/") ||
    pathname === "/outreach" ||
    pathname === "/ai-employees" ||
    pathname === "/activity" ||
    pathname === "/settings";

  return (
    <div className="hive-dispatch flex h-dvh w-full flex-col overflow-hidden lg:flex-row">
      {/* Mobile Compact Header */}
      <div className="hive-sidebar flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="grid h-9 w-9 place-items-center rounded-[4px] border border-white/15 text-[#F6F0E5]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <img src={hiveBrand.mark} alt="HIVE" className="h-7 w-7 object-contain" />
          <span className="hive-serif text-base font-bold tracking-[0.06em] text-[#F6F0E5]">
            HIVE
          </span>
        </div>
        {pendingReviewCount > 0 && (
          <Link
            href="/human-review"
            className="hive-mono rounded-full bg-[var(--hive-amber)] px-2.5 py-1 text-[11px] font-bold text-[#1D170E]"
          >
            {pendingReviewCount} review
          </Link>
        )}
      </div>

      {/* Persistent Desktop Charcoal Sidebar */}
      <aside
        className={`hive-sidebar nv-sidebar hidden h-full shrink-0 border-r border-[var(--hive-sidebar-border)] lg:block ${
          collapsed ? "w-[64px]" : "w-[228px]"
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            onClick={closeMobile}
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
          />
          <aside className="hive-sidebar nv-drawer-left relative h-full w-[264px] max-w-[85vw] shadow-2xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Archival Ivory Working Surface */}
      <main
        className={`min-w-0 flex-1 overflow-y-auto overscroll-contain ${
          isFullBleedRoute ? "" : "px-5 py-6 sm:px-8"
        }`}
      >
        {children}
      </main>
    </div>
  );
}
