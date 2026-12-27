import type { NextConfig } from "next";

const mediaURL = process.env.NEXT_PUBLIC_WIKI_MEDIA_URL
const mediaHost = mediaURL && /^https:\/\/[a-z0-9.-]+\.neon\.tech\/?$/i.test(mediaURL) ? new URL(mediaURL).hostname : null

const nextConfig: NextConfig = {
  serverExternalPackages: ['pdfkit'],
  outputFileTracingIncludes: { '/api/export/**/*': ['./src/pdf/*.ttf'], '/api/export/characters/*': ['./public/images/characters/**/*'], '/api/export/*/*': ['./public/images/{places,monsters,maps,campaigns}/**/*','./public/world-map.jpg'], '/api/wiki/thaveus': ['./SOUL.md'] },
  experimental: {
    turbopackFileSystemCacheForBuild: true,
  },
  // Vercel SSR deployment - images optimized
  images: {
    maximumRedirects: 0,
    remotePatterns: [
      ...(mediaHost ? [{ protocol: 'https' as const, hostname: mediaHost, port: '', pathname: '/wiki-media/*/*', search: '' }] : []),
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
