import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Libre_Baskerville } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/app-providers";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
const libreBaskerville = Libre_Baskerville({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif"
});
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  title: "HIVE — The Dispatch Room",
  description: "Neighbourhood Voice AI Operations Platform — Editorial newsroom and publishing dispatch.",
  icons: {
    icon: "/hive/brand/hive-favicon.png",
    apple: "/hive/brand/hive-mark.png"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${libreBaskerville.variable} ${ibmPlexMono.variable}`}
    >
      <body className={inter.className}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
