import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: process.env.NEXT_OUTPUT_STANDALONE === 'true' ? 'standalone' : undefined,
  transpilePackages: ['@gso/ui', '@gso/shared', '@gso/validations'],
};

export default nextConfig;
