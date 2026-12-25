import type { NextConfig } from 'next';
const config: NextConfig = { reactStrictMode: true, experimental: { webpackBuildWorker: false } };
export default config;
