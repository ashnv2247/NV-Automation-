"use client";

import type { ReactNode } from "react";
import { hiveHeaders } from "@/lib/hive/assets";

function getSydneyDateStampParts(date = new Date()) {
  const day = date.toLocaleDateString("en-AU", { day: "2-digit", timeZone: "Australia/Sydney" });
  const month = date
    .toLocaleDateString("en-AU", { month: "short", timeZone: "Australia/Sydney" })
    .toUpperCase();
  const year = date.toLocaleDateString("en-AU", { year: "numeric", timeZone: "Australia/Sydney" });
  return { day, month, year };
}

export function DispatchHomeHero({
  eyebrow,
  title,
  description,
  actions,
  meta
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  const stamp = getSydneyDateStampParts();

  return (
    <section
      aria-label="Dispatch Room hero"
      className="relative min-h-[264px] w-full overflow-hidden border-b border-[#3A3D34] bg-[#111310] md:h-[clamp(278px,26vw,356px)]"
    >
      {/* Right-anchored exact 3:1 photographic stage so overlays stay pixel-locked to folders, plaque & stamp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-full select-none max-md:w-full md:aspect-[3/1]"
      >
        <img
          src={hiveHeaders.home}
          alt=""
          className="h-full w-full object-cover object-right md:object-fill"
        />

        {/* Seamless left-edge fade into hero background so ultra-wide screens show zero seam */}
        <div
          className="absolute inset-y-0 left-0 w-[32%]"
          style={{
            background:
              "linear-gradient(90deg, #111310 0%, rgba(17,19,16,0.72) 26%, rgba(17,19,16,0.22) 64%, transparent 100%)"
          }}
        />

        {/* Percentage-locked physical surface labels (desktop/tablet matching 2172x724 coordinates) */}
        <div className="absolute inset-0 hidden md:block">
          {/* Back Folder: READY (TO PUBLISH) */}
          <div
            className="hive-mono absolute flex flex-col items-center justify-center text-center leading-[1.15] text-[#2B241A]/85"
            style={{
              left: "72.0%",
              top: "8.2%",
              width: "13.0%",
              height: "8.8%",
              transform: "rotate(2.8deg)"
            }}
          >
            <span className="text-[clamp(7px,0.74vw,10.5px)] font-bold tracking-[0.06em]">READY</span>
            <span className="text-[clamp(6px,0.58vw,8.5px)] font-semibold tracking-[0.04em] opacity-85">
              (TO PUBLISH)
            </span>
          </div>

          {/* Middle Folder: IN PRODUCTION */}
          <div
            className="hive-mono absolute flex items-center justify-center text-center leading-none text-[#2B241A]/85"
            style={{
              left: "64.8%",
              top: "16.5%",
              width: "17.0%",
              height: "9.5%",
              transform: "rotate(2.6deg)"
            }}
          >
            <span className="text-[clamp(7px,0.76vw,11px)] font-bold tracking-[0.06em]">
              IN PRODUCTION
            </span>
          </div>

          {/* Front Folder: STORIES (TO REVIEW) */}
          <div
            className="hive-mono absolute flex flex-col items-center justify-center text-center leading-[1.2] text-[#251E15]/90"
            style={{
              left: "58.0%",
              top: "32.5%",
              width: "18.2%",
              height: "15.0%",
              transform: "rotate(2.6deg)"
            }}
          >
            <span className="text-[clamp(8px,0.92vw,13.5px)] font-bold tracking-[0.06em]">
              STORIES
            </span>
            <span className="mt-0.5 text-[clamp(7px,0.7vw,10px)] font-semibold tracking-[0.04em] opacity-85">
              (TO REVIEW)
            </span>
          </div>

          {/* Engraved Brass Plaque: HIVE */}
          <div
            className="hive-serif absolute flex items-center justify-center text-center font-bold tracking-[0.14em] text-[#2A1F12]/82"
            style={{
              left: "54.7%",
              top: "65.5%",
              width: "6.4%",
              height: "9.2%",
              transform: "rotate(4deg) skewY(2deg)",
              textShadow: "0 1px 0 rgba(255,235,190,0.45)"
            }}
          >
            <span className="text-[clamp(8px,0.92vw,14px)]">HIVE</span>
          </div>

          {/* Mechanical Date Stamp — Live Australia/Sydney Date */}
          <div
            className="hive-mono absolute flex items-center justify-center gap-[3%] rounded-[2px] border border-[#3B3226]/35 bg-[#F2EADA] px-[0.3%] text-[#16130E] shadow-[inset_0_1px_1.5px_rgba(30,22,12,0.18)]"
            style={{
              left: "84.0%",
              top: "61.8%",
              width: "6.4%",
              height: "8.2%",
              transform: "rotate(2deg)"
            }}
          >
            <span className="text-[clamp(6.5px,0.68vw,10px)] font-bold leading-none">{stamp.day}</span>
            <span className="h-[60%] w-px bg-[#3A3125]/45" />
            <span className="text-[clamp(6px,0.64vw,9.2px)] font-bold leading-none">{stamp.month}</span>
            <span className="h-[60%] w-px bg-[#3A3125]/45" />
            <span className="text-[clamp(6px,0.62vw,9px)] font-bold leading-none">{stamp.year}</span>
          </div>
        </div>
      </div>

      {/* Left-hand readability scrim leaving tray/stamp/lamp unobstructed on desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 max-md:bg-[#0F100C]/68"
        style={{
          background:
            "linear-gradient(90deg, rgba(15,16,12,0.88) 0%, rgba(15,16,12,0.68) 32%, rgba(15,16,12,0.18) 58%, transparent 76%)"
        }}
      />

      {/* Left-hand Accessible Live Content */}
      <div className="hive-home-enter relative z-10 flex h-full flex-col justify-center px-6 py-7 sm:px-9 md:max-w-[54%] lg:max-w-[50%] md:py-6">
        <p className="hive-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#E6DEC9]">
          {eyebrow}
        </p>
        <span className="mt-2 block h-[2px] w-10 bg-[var(--hive-amber)]" aria-hidden="true" />
        <h1 className="hive-serif mt-2.5 text-[clamp(2rem,3.3vw,3.55rem)] font-bold leading-[1.06] tracking-[-0.025em] text-[#F5F0E5]">
          {title}
        </h1>
        <p className="mt-2 text-[clamp(13.5px,1.05vw,15.5px)] font-normal text-[#EAE2D0]/95">
          {description}
        </p>
        {actions && <div className="mt-5 flex flex-wrap items-center gap-3">{actions}</div>}
        {meta && <div className="mt-3">{meta}</div>}
      </div>
    </section>
  );
}
