"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { hiveSprites } from "@/lib/hive/assets";
import {
  getDispatchWorkflowPresentation,
  TONE_CLASSES
} from "@/lib/hive/status-mapping";

export function DispatchStatusLabel({
  status,
  overrideLabel
}: {
  status: string;
  overrideLabel?: string;
}) {
  const pres = getDispatchWorkflowPresentation(status);
  return (
    <span
      title={pres.explanation}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${TONE_CLASSES[pres.tone]}`}
    >
      {overrideLabel ?? pres.shortLabel}
    </span>
  );
}

export function DispatchEmptyState({
  title,
  description,
  action,
  showTray = false
}: {
  title: string;
  description: string;
  action?: ReactNode;
  showTray?: boolean;
}) {
  return (
    <div className="hive-card flex flex-col items-center justify-center px-6 py-12 text-center">
      {showTray && (
        <img
          src={hiveSprites.tray}
          alt=""
          aria-hidden="true"
          className="mb-3 h-20 w-auto object-contain opacity-90"
        />
      )}
      <p className="hive-serif text-lg font-bold text-[var(--hive-text)]">{title}</p>
      <p className="mt-1.5 max-w-md text-sm text-[var(--hive-muted)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function DispatchErrorState({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-[5px] border border-[#C99B92] bg-[#F1D7D1] px-4 py-3.5 text-sm text-[#6E261F]"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-semibold">Couldn&apos;t load this information</p>
          <p className="mt-0.5 text-xs opacity-90">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="hive-btn-paper !min-h-[34px] !px-3 !text-xs">
          Try again
        </button>
      )}
    </div>
  );
}

export function DispatchSkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="hive-card flex h-24 animate-pulse items-center gap-4 px-4"
        >
          <div className="h-14 w-28 rounded-[3px] bg-[var(--hive-paper-deep)]" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/5 rounded bg-[var(--hive-paper-deep)]" />
            <div className="h-3 w-1/4 rounded bg-[var(--hive-paper-deep)]" />
          </div>
          <div className="h-8 w-24 rounded bg-[var(--hive-paper-deep)]" />
        </div>
      ))}
    </div>
  );
}
