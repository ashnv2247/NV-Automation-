export function HiveLogo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hive-bg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F26849" />
          <stop offset="100%" stopColor="#D94526" />
        </linearGradient>
        <linearGradient id="hive-sheen" x1="16" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#hive-bg)" />
      <rect x="4.75" y="4.75" width="54.5" height="54.5" rx="15.25" stroke="url(#hive-sheen)" strokeWidth="1.5" />
      {/* Outer Hive hexagon */}
      <path
        d="M32 14L47.5885 23V41L32 50L16.4115 41V23L32 14Z"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Honeycomb spokes */}
      <path
        d="M32 14V25M47.5885 41L38.0622 35.5M16.4115 41L25.9378 35.5"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Inner Hive core hexagon */}
      <path
        d="M32 24.5L38.4952 28.25V35.75L32 39.5L25.5048 35.75V28.25L32 24.5Z"
        fill="#FFFFFF"
      />
      <circle cx="32" cy="32" r="2.6" fill="#E34E2F" />
    </svg>
  );
}
