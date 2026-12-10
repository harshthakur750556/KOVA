import type { NextConfig } from 'next';

const isMobileStaticExport = process.env.KOVA_MOBILE_EXPORT === '1';

const nextConfig: NextConfig = {
  devIndicators: false,
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  experimental: {
    webpackMemoryOptimizations: true,
    // Lucide ships ~1600 icon modules and `motion` re-exports its whole runtime;
    // rewriting imports to per-file paths lets the bundler drop everything unused.
    optimizePackageImports: ['lucide-react', 'motion', '@google/genai'],
  },
  // Smaller HTML/JS payload on first load; Next compresses responses by default.
  compress: true,
  images: {
    ...(isMobileStaticExport ? { unoptimized: true } : {}),
    remotePatterns: [
      { protocol: 'https', hostname: 'picsum.photos', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.mzstatic.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.dzcdn.net', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.scdn.co', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.spotifycdn.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.ytimg.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.googleusercontent.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'avatars.githubusercontent.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: 'github.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.saavncdn.com', port: '', pathname: '/**' },
      { protocol: 'https', hostname: '**.audius.co', port: '', pathname: '/**' },
    ],
  },
  output: isMobileStaticExport ? 'export' : 'standalone',
  ...(isMobileStaticExport ? { trailingSlash: true } : {}),
  ...(!isMobileStaticExport
    ? {
        async headers() {
          return [
            {
              source: '/api/:path*',
              headers: [
                { key: 'Access-Control-Allow-Origin', value: '*' },
                { key: 'Access-Control-Allow-Methods', value: 'GET, POST, PUT, DELETE, OPTIONS' },
                { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
              ],
            },
          ];
        },
      }
    : {}),
  webpack: (config, { dev }) => {
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
