import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@citisphere/ui', '@citisphere/contracts'],
  output: 'standalone',
  async rewrites() {
    const target = process.env.API_PROXY_TARGET;
    return target ? [{ source: '/api/citisphere/:path*', destination: `${target.replace(/\/$/, '')}/:path*` }] : [];
  },
};

export default nextConfig;
