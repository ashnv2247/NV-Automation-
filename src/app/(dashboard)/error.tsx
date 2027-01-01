"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function DashboardError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <div
        role="alert"
        className="rounded-[6px] border border-[#C99B92] bg-[#F6ECE9] p-6 text-[#5E221B] shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="hive-serif text-[20px] font-bold">Something went wrong loading this page</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed opacity-90">
              {error.message || "An unexpected error occurred. Your saved records are safe."}
            </p>
            <button
              type="button"
              onClick={reset}
              className="hive-btn-olive mt-4 !min-h-[38px] !px-4 !text-[13px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
