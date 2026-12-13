import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #F26849 0%, #D94526 100%)",
          borderRadius: 42
        }}
      >
        <svg width="112" height="112" viewBox="0 0 64 64" fill="none">
          <path
            d="M17 20H39C42.866 20 46 23.134 46 27V31M47 44H25C21.134 44 18 40.866 18 37V33"
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17" cy="20" r="6" fill="#FFFFFF" />
          <circle cx="47" cy="44" r="6" fill="#FFFFFF" />
          <rect x="26" y="26" width="12" height="12" rx="3.5" fill="#FFFFFF" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
