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
        <svg width="116" height="116" viewBox="0 0 64 64" fill="none">
          <path
            d="M32 10L51.0526 21V43L32 54L12.9474 43V21L32 10Z"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M32 10V24M51.0526 43L39 36M12.9474 43L25 36"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M32 23L39.7942 27.5V36.5L32 41L24.2058 36.5V27.5L32 23Z"
            fill="#FFFFFF"
          />
          <circle cx="32" cy="32" r="3" fill="#E34E2F" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
