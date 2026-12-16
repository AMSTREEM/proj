/** @type {import('next').NextConfig} */
const nextConfig = {
  // Google AI Studio serves the local Next.js preview through this origin.
  // Explicitly allow it so Next.js does not warn about cross-origin dev assets.
  allowedDevOrigins: [
    'ais-dev-ltasuvaw3cslxakyhxsedp-376115771137.europe-west2.run.app',
  ],
  images: {
    unoptimized: true,
  },
}

export default nextConfig
