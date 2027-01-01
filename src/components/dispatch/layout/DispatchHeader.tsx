import type { ReactNode } from "react";

export interface DispatchHeaderProps {
  image: string;
  eyebrow?: string;
  title?: string;
  description?: string;
  variant?: "hero" | "compact" | "photo" | "ribbon" | "split";
  actions?: ReactNode;
  summary?: ReactNode;
  backgroundPosition?: string;
}

export function DispatchHeader({
  image,
  eyebrow = "THE DISPATCH ROOM",
  title,
  description,
  variant = "compact",
  actions,
  summary,
  backgroundPosition
}: DispatchHeaderProps) {
  if (variant === "hero") {
    return (
      <section
        aria-label="Dispatch Room hero"
        className="hive-hero flex min-h-[296px] items-center border-b border-[#3A3D34] px-6 py-9 sm:px-9 sm:py-11"
        style={{
          backgroundImage: `url('${image}')`,
          backgroundPosition: backgroundPosition ?? "center right"
        }}
      >
        <div className="max-w-[460px] space-y-3">
          {eyebrow && (
            <p className="hive-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#D8D1C0]">
              {eyebrow}
            </p>
          )}
          <span className="block h-[2px] w-10 bg-[var(--hive-amber)]" aria-hidden="true" />
          {title && (
            <h1 className="hive-serif text-[clamp(2.1rem,4.1vw,3.45rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#F6F0E5]">
              {title}
            </h1>
          )}
          {description && (
            <p className="text-[15px] font-medium text-[#EAE2D0]/95">{description}</p>
          )}
          {summary && <div className="pt-0.5 text-sm text-[#D8D1C0]">{summary}</div>}
          {actions && <div className="flex flex-wrap items-center gap-3 pt-2">{actions}</div>}
        </div>
      </section>
    );
  }

  if (variant === "photo") {
    return (
      <header
        aria-hidden="true"
        className="hive-banner hive-banner--clean min-h-[128px] border-b border-[#2F332D]"
        style={{
          backgroundImage: `url('${image}')`,
          backgroundPosition: backgroundPosition ?? "center center"
        }}
      />
    );
  }

  if (variant === "ribbon") {
    return (
      <header className="border-b border-[#2F332D]">
        <div className="flex items-center gap-4 border-b border-[var(--hive-rule)] bg-[var(--hive-paper)] px-6 py-2.5 sm:px-8">
          <span className="hive-mono shrink-0 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--hive-text)]">
            {eyebrow}
          </span>
          <span className="h-px flex-1 bg-[var(--hive-rule)]" aria-hidden="true" />
          <span className="hive-mono hidden shrink-0 text-[10px] uppercase tracking-[0.18em] text-[var(--hive-muted)] sm:inline">
            Neighbourhood Voice Operations
          </span>
          <span className="h-2.5 w-2.5 shrink-0 rounded-[1px] bg-[var(--hive-amber)]" aria-hidden="true" />
        </div>
        <div
          aria-hidden="true"
          className="hive-banner hive-banner--clean min-h-[126px]"
          style={{
            backgroundImage: `url('${image}')`,
            backgroundPosition: backgroundPosition ?? "center center"
          }}
        />
      </header>
    );
  }

  if (variant === "split") {
    return (
      <header
        className="hive-banner flex min-h-[132px] flex-wrap items-center gap-6 border-b border-[#2F332D] px-6 py-5 sm:px-8"
        style={{
          backgroundImage: `url('${image}')`,
          backgroundPosition: backgroundPosition ?? "center right"
        }}
      >
        <div className="flex items-center gap-5">
          <p className="hive-serif text-[20px] font-normal leading-[1.08] tracking-[0.04em] text-[#F6F0E5]">
            THE<br />DISPATCH<br />ROOM
          </p>
          <span className="h-12 w-px bg-white/35" aria-hidden="true" />
          <p className="hive-mono text-[9.5px] uppercase leading-[1.45] tracking-[0.18em] text-[#EAE2D0]/90">
            Neighbourhood<br />Voice<br />Operations
          </p>
        </div>
        {actions && <div className="ml-auto flex items-center gap-2.5">{actions}</div>}
      </header>
    );
  }

  return (
    <header
      className="hive-banner flex min-h-[128px] flex-wrap items-center justify-between gap-4 border-b border-[#2F332D] px-6 py-5 sm:px-8"
      style={{
        backgroundImage: `url('${image}')`,
        backgroundPosition: backgroundPosition ?? "center center"
      }}
    >
      <div className="min-w-0">
        <p className="hive-serif text-[19px] font-normal tracking-[0.06em] text-[#F6F0E5]">
          {eyebrow}
        </p>
        <span className="mt-1.5 block h-px w-10 bg-[var(--hive-amber)]/80" aria-hidden="true" />
        <p className="hive-mono mt-1.5 text-[9.5px] uppercase tracking-[0.2em] text-[#E6DEC9]/90">
          Neighbourhood Voice Operations
        </p>
      </div>
      {actions && <div className="flex items-center gap-2.5">{actions}</div>}
    </header>
  );
}
