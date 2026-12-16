/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow the Google AI Studio preview origin to request Next.js dev assets.
  // This is a development-only setting and does not change production access.
  allowedDevOrigins: [
    'ais-dev-ltasuvaw3cslxakyhxsedp-376115771137.europe-west2.run.app',
  ],
  images: {
    unoptimized: true,
  },
}

export default nextConfig
