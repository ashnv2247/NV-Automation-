/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: !process.env.VERCEL && process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" }
    ]
  }
};

export default nextConfig;
