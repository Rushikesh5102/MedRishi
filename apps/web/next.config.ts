import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const __dirname = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  transpilePackages: ['@medrishi/ui', '@medrishi/types', '@medrishi/shared', '@medrishi/validation'],
  outputFileTracingRoot: resolve(__dirname, '../..'),
};

export default nextConfig;
