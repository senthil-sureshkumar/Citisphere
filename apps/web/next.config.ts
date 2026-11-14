import type { NextConfig } from 'next';

function assertHostedConfiguration() {
  if (process.env.NODE_ENV !== 'production' || process.env.VERCEL !== '1') return;
  if (process.env.NEXT_PUBLIC_API_URL !== '/api/citisphere')
    throw new Error('NEXT_PUBLIC_API_URL must be /api/citisphere for the production first-party proxy');
  for (const name of ['API_PROXY_TARGET', 'NEXT_PUBLIC_SITE_URL']) {
    const value = process.env[name];
    if (!value || !value.startsWith('https://')) throw new Error(`${name} must be a configured HTTPS URL`);
  }
}

assertHostedConfiguration();

function contentSecurityPolicy() {
  const connectSources = ["'self'"];
  const scriptSources = ["'self'", "'unsafe-inline'"];
  if (process.env.NODE_ENV !== 'production') connectSources.push('http://localhost:4000');
  if (process.env.NODE_ENV !== 'production') scriptSources.push("'unsafe-eval'");
  try {
    if (process.env.NEXT_PUBLIC_API_URL) connectSources.push(new URL(process.env.NEXT_PUBLIC_API_URL).origin);
  } catch {
    /* Invalid values fail at request time without weakening CSP. */
  }
  return [
    `default-src 'self'`,
    `base-uri 'self'`,
    `object-src 'none'`,
    `frame-ancestors 'none'`,
    `form-action 'self'`,
    `img-src 'self' data: blob:`,
    `font-src 'self' data:`,
    `style-src 'self' 'unsafe-inline'`,
    `script-src ${scriptSources.join(' ')}`,
    `connect-src ${[...new Set(connectSources)].join(' ')}`,
    process.env.NODE_ENV === 'production' ? 'upgrade-insecure-requests' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  transpilePackages: ['@citisphere/ui', '@citisphere/contracts'],
  output: 'standalone',
  // Next buffers a proxied request body and cuts it off at 10 MB by default. Document uploads go through the
  // /api/citisphere rewrite and may be 25 MB, so allow a little more than that; the API enforces the real limit.
  experimental: { proxyClientMaxBodySize: '26mb' },
  async rewrites() {
    const target = process.env.API_PROXY_TARGET;
    return target ? [{ source: '/api/citisphere/:path*', destination: `${target.replace(/\/$/, '')}/:path*` }] : [];
  },
  async headers() {
    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Content-Security-Policy', value: contentSecurityPolicy() },
    ];
    if (process.env.NODE_ENV === 'production')
      securityHeaders.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' });
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
