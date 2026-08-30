import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@citisphere/ui', '@citisphere/contracts'],
  output: 'standalone',
};

export default nextConfig;

