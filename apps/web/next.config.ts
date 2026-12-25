import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const config: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: resolve(process.cwd(), '../..'),
  serverExternalPackages: ['@eproc/api', '@eproc/database'],
  experimental: { webpackBuildWorker: false },
};
export default config;
