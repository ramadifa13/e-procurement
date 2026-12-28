import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
      ],
    }];
  },
  reactStrictMode: true,
  outputFileTracingRoot: resolve(process.cwd(), '../..'),
  serverExternalPackages: ['@eproc/api', '@eproc/database'],
  experimental: { webpackBuildWorker: false },
  webpack(config, { isServer }) {
    if (isServer) {
      config.externals.push(({ request }: { request?: string }, callback: (error?: Error | null, result?: string) => void) => {
        if (request && (request === '@eproc/api' || /^@nestjs\//.test(request) || request === 'class-transformer' || request === 'class-validator')) {
          callback(null, `commonjs ${request}`);
          return;
        }
        callback();
      });
    }
    return config;
  },
};
export default config;
