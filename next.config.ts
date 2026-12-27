import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['pdfkit'],
  outputFileTracingIncludes: { '/api/export/**/*': ['./src/pdf/*.ttf'], '/api/export/characters/*': ['./public/images/characters/**/*'], '/api/export/*/*': ['./public/images/{places,monsters,maps,campaigns}/**/*','./public/world-map.jpg'], '/api/wiki/thaveus': ['./SOUL.md'] },
  experimental: {
    turbopackFileSystemCacheForBuild: true,
  },
  // Vercel SSR deployment - images optimized
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
    ],
  },
  // Only the build child of scripts/build-vercel.mjs has a separate tsc gate.
  typescript: { ignoreBuildErrors: process.env.ATRIAS_PARALLEL_TSC === '1' },
};

export default nextConfig;
