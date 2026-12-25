import type { NextConfig } from 'next';
const config: NextConfig = { reactStrictMode: true, distDir: '.next-output', experimental: { webpackBuildWorker: false } };
export default config;
