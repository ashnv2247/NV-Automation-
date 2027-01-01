"use client";

import Link from "next/link";
import {
  Bell,
  ChevronRight,
  LampDesk,
  Plug,
  Users,
  Wrench
} from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import { hiveHeaders } from "@/lib/hive/assets";

const SETTINGS_ROWS = [
  {
    href: "/dashboard",
    icon: LampDesk,
    title: "Workspace",
    description: "Review your publication overview, timezone (Australia/Sydney), and active workflows."
  },
  {
    href: "/settings/users",
    icon: Users,
    title: "People & permissions",
    description: "View operator accounts, roles, and access authenticated through Supabase Auth."
  },
  {
    href: "/activity",
    icon: Bell,
    title: "Notifications",
    description: "Inspect recorded operational alerts and Division B Gmail notification outcomes."
  },
  {
    href: "/agents",
    icon: Plug,
    title: "Integrations",
    description: "Manage Division A Muse agent credentials and inspect connected platform channels."
  },
  {
    href: "/settings/api",
    icon: Wrench,
    title: "Advanced tools",
    description: "API documentation, onboarding guide, and technical administration references."
  }
] as const;

export default function SettingsControlPanelPage() {
  return (
    <div className="min-h-full">
      <DispatchHeader variant="split" image={hiveHeaders.settings} backgroundPosition="center right" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        <div className="border-b border-[var(--hive-rule)] pb-5">
          <p className="hive-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--hive-muted)]">
            Settings
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-6">
            <h1 className="hive-serif text-[34px] font-bold tracking-[-0.03em]">Settings</h1>
            <span className="hidden h-8 w-px bg-[var(--hive-rule)] sm:block" aria-hidden="true" />
            <p className="hive-mono text-[11px] uppercase tracking-[0.12em] text-[var(--hive-muted)]">
              Configure your dispatch room workspace, team, and tools.
            </p>
          </div>
        </div>

        <div className="divide-y divide-[var(--hive-rule)] border-b border-[var(--hive-rule)]">
          {SETTINGS_ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <Link
                key={row.title}
                href={row.href}
                className="group grid grid-cols-[44px_minmax(0,1fr)_24px] items-center gap-5 py-6 transition hover:bg-[var(--hive-paper-light)]/50 sm:grid-cols-[48px_220px_minmax(0,1fr)_24px]"
              >
                <span className="grid h-11 w-11 place-items-center rounded-[5px] bg-[var(--hive-olive)] text-[#F6F0E5]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-semibold text-[16px] text-[var(--hive-text)]">
                  {row.title}
                </span>
                <span className="col-span-2 text-sm text-[var(--hive-muted)] sm:col-span-1">
                  {row.description}
                </span>
                <ChevronRight className="h-5 w-5 text-[var(--hive-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--hive-text)]" />
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/agent-guide" className="hive-btn-paper !min-h-[36px] !px-4 !text-xs">
            Open Agent Guide
          </Link>
          <Link href="/agents" className="hive-btn-paper !min-h-[36px] !px-4 !text-xs">
            Muse Agents &amp; Keys
          </Link>
          <Link href="/settings/api" className="hive-btn-paper !min-h-[36px] !px-4 !text-xs">
            API Reference
          </Link>
        </div>
      </div>
    </div>
  );
}
