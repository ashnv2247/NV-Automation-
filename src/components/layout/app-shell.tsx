"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileCode2,
  FileEdit,
  Globe,
  Layers,
  Menu,
  Moon,
  Sun,
  X
} from "lucide-react";
import { useState } from "react";
import { useThemeStore } from "@/components/providers/app-providers";

const OPERATION_STAGES = [
  { href: "/operations/screening", label: "Stage 1: Screening", icon: ClipboardCheck },
  { href: "/operations/preparation", label: "Stage 2: Content Preparation", icon: FileEdit },
  { href: "/operations/publishing", label: "Stage 3: Publishing", icon: Globe }
];

const NAV_GROUPS = [
  {
    label: "WORKSPACE",
    items: [
      { href: "/events", label: "Events", icon: Calendar },
      { href: "/businesses", label: "Business Profiles", icon: Building2 }
    ]
  },
  {
    label: "INTEGRATION",
    items: [
      { href: "/agents", label: "Agents & Keys", icon: Bot },
      { href: "/settings/api", label: "Muse API Docs", icon: FileCode2 }
    ]
  }
];

interface SessionPayload {
  active_operator: { id: string; name: string; email: string; role: string };
  profiles: Array<{ id: string; full_name: string; role_name: string }>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [opsOpen, setOpsOpen] = useState(true);
  const { dark, toggle } = useThemeStore();
  const queryClient = useQueryClient();

  const { data: session } = useQuery<SessionPayload>({
    queryKey: ["ops-session"],
    queryFn: async () => {
      const res = await fetch("/api/ops/session");
      const json = await res.json();
      return json.data;
    }
  });

  async function switchOperator(profileId: string) {
    await fetch("/api/ops/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "switch_dev_operator", profile_id: profileId })
    });
    await queryClient.invalidateQueries();
  }

  const SidebarContent = (
    <div className="flex h-full flex-col bg-card border-r">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <Link href="/events" className="flex items-center gap-2 font-semibold text-sm tracking-tight">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-bold">
            NV
          </span>
          <span>NV Automation</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-md p-1 text-muted-foreground hover:bg-muted"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-2 mb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                      active
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {group.label === "WORKSPACE" && (
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setOpsOpen((o) => !o)}
                    aria-expanded={opsOpen}
                    className={`w-full flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors ${
                      pathname.startsWith("/operations")
                        ? "text-foreground font-medium"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Operations</span>
                    </span>
                    {opsOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                    )}
                  </button>

                  {opsOpen && (
                    <div className="mt-0.5 ml-3.5 pl-2.5 border-l space-y-0.5">
                      {OPERATION_STAGES.map((stageItem) => {
                        const stageActive = pathname === stageItem.href || pathname.startsWith(`${stageItem.href}/`);
                        const StageIcon = stageItem.icon;
                        return (
                          <Link
                            key={stageItem.href}
                            href={stageItem.href}
                            onClick={() => setMobileOpen(false)}
                            className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                              stageActive
                                ? "bg-primary/10 text-primary font-medium"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            <StageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{stageItem.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t p-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground truncate">{session?.active_operator?.name ?? "Operator"}</p>
        <p className="capitalize">{session?.active_operator?.role?.replace(/_/g, " ") ?? ""}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <aside className="hidden lg:block w-56 shrink-0">{SidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-56 max-w-[80vw] h-full">{SidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-medium text-muted-foreground hidden sm:inline">
              Centralized Database &amp; 3-Stage Workflow
            </span>
          </div>

          <div className="flex items-center gap-2">
            {session?.profiles && (
              <select
                aria-label="Switch active operator"
                value={session.active_operator.id}
                onChange={(e) => switchOperator(e.target.value)}
                className="rounded-md border bg-background px-2 py-1 text-xs text-foreground"
              >
                {session.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.role_name})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={toggle}
              className="rounded-md border p-1.5 hover:bg-muted"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 w-full max-w-[1600px] mx-auto">{children}</main>
      </div>
    </div>
  );
}
