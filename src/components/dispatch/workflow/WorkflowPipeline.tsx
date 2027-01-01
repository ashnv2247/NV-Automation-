"use client";

import Link from "next/link";

export interface WorkflowStageNode {
  key: string;
  step?: string;
  label: string;
  count: number | null;
  href?: string;
  tooltip?: string;
  active?: boolean;
}

export function WorkflowPipeline({
  stages,
  variant = "plates",
  loading = false,
  onSelect
}: {
  stages: WorkflowStageNode[];
  variant?: "plates" | "chevrons";
  loading?: boolean;
  onSelect?: (key: string) => void;
}) {
  if (variant === "chevrons") {
    return (
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[680px] grid-cols-6 gap-1">
          {stages.map((stage, idx) => {
            const posClass =
              idx === 0
                ? "hive-chevron-first pl-4 pr-5"
                : idx === stages.length - 1
                  ? "hive-chevron-last pl-6 pr-4"
                  : "hive-chevron pl-6 pr-5";
            const activeClass = stage.active
              ? "bg-[var(--hive-amber)] text-[#1D170E]"
              : "bg-[#DFD7C4] text-[var(--hive-text)] hover:bg-[#D4CBB4] dark:bg-[#262B27] dark:text-[#F2ECE0] dark:hover:bg-[#313832]";

            const inner = (
              <>
                <span className="hive-mono block text-[10px] font-semibold tracking-wider opacity-75">
                  {stage.step ?? String(idx + 1).padStart(2, "0")}
                </span>
                <span className="mt-0.5 block truncate text-[13px] font-bold">
                  {stage.label}
                </span>
                <span className="hive-mono mt-0.5 block text-base font-semibold">
                  {loading ? "—" : stage.count === null ? "—" : stage.count}
                </span>
              </>
            );

            if (onSelect) {
              return (
                <button
                  key={stage.key}
                  type="button"
                  title={stage.tooltip ?? stage.label}
                  onClick={() => onSelect(stage.key)}
                  className={`${posClass} ${activeClass} py-3 text-left`}
                >
                  {inner}
                </button>
              );
            }
            return (
              <Link
                key={stage.key}
                href={stage.href ?? "#"}
                title={stage.tooltip ?? stage.label}
                className={`${posClass} ${activeClass} block py-3 text-left`}
              >
                {inner}
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative grid grid-cols-2 gap-3 py-1 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4 xl:gap-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-10 right-10 top-1/2 hidden h-[1.5px] -translate-y-1/2 bg-[#55564A] lg:block"
        />
        {stages.map((stage) => {
          const content = (
            <>
              <span className="hive-plate-head">{stage.label}</span>
              <span className="hive-plate-count">
                {loading ? "—" : stage.count === null ? "—" : stage.count}
              </span>
            </>
          );

          if (onSelect) {
            return (
              <button
                key={stage.key}
                type="button"
                data-stage={stage.key}
                data-active={stage.active ? "true" : "false"}
                aria-label={`${stage.label}: ${stage.count ?? "loading"} items`}
                title={stage.tooltip ?? stage.label}
                onClick={() => onSelect(stage.key)}
                className="hive-plate relative z-10 w-full cursor-pointer text-center"
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={stage.key}
              href={stage.href ?? "#"}
              data-stage={stage.key}
              data-active={stage.active ? "true" : "false"}
              aria-label={`${stage.label}: ${stage.count ?? "loading"} items`}
              title={stage.tooltip ?? stage.label}
              className="hive-plate relative z-10 block w-full text-center"
            >
              {content}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
