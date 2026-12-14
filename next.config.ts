import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Each Vercel release gets its own id, so a page left open across a release reloads on its next navigation
  // instead of calling buttons (server actions) the new release no longer has.
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID || undefined,
  // Photos are served through signed URLs from the private Supabase bucket (phase 2).
};

export default nextConfig;
