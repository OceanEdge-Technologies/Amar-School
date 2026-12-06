/** @type {import('next').NextConfig} */
const devApiProxy = process.env.NEXT_DEV_API_PROXY;

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Django URLs end with a trailing slash. Without this, Next.js redirects
  // /api/v1/.../ to /api/v1/... and POST bodies are lost on the redirect.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    // Optional local-development proxy (set NEXT_DEV_API_PROXY in .env.local).
    // Production builds leave this unset and talk to the API through the
    // reverse proxy instead.
    if (!devApiProxy) return [];
    const target = devApiProxy.replace(/\/+$/, '');
    const mediaTarget = target.replace(/\/api\/v1$/, '');
    return [
      {
        source: '/api/v1/:path*/',
        destination: `${target}/:path*/`,
      },
      {
        source: '/api/v1/:path*',
        destination: `${target}/:path*`,
      },
      {
        source: '/media/:path*',
        destination: `${mediaTarget}/media/:path*`,
      },
    ];
  },
};

export default nextConfig;
