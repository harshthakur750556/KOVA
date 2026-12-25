import path from 'node:path';
import type { NextConfig } from 'next';

const isMobileStaticExport = process.env.KOVA_MOBILE_EXPORT === '1';
const isStandaloneBuild = !isMobileStaticExport;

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
    webpackBuildWorker: false,
    cpus: 1,
  },
  images: {
    unoptimized: true,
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
  ...(isMobileStaticExport
    ? { output: 'export' as const, trailingSlash: true }
    : isStandaloneBuild
      ? { output: 'standalone' as const }
      : {}),
  ...(!isMobileStaticExport
    ? {
        async headers() {
          return [
            {
              source: '/api/:path*',
              headers: [
                { key: 'Access-Control-Allow-Origin', value: '*' },
                { key: 'Access-Control-Allow-Methods', value: 'GET, POST, PUT, DELETE, OPTIONS' },
                { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization, x-trace-id' },
                { key: 'Access-Control-Expose-Headers', value: 'x-trace-id' },
              ],
            },
          ];
        },
      }
    : {}),
  webpack: (config, { dev, isServer }) => {
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    if (isServer) {
      const firestoreEsmEntry = path.resolve(
        process.cwd(),
        'node_modules/@firebase/firestore/dist/index.esm.js',
      );
      config.resolve = config.resolve || {};
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        // Prevent Node gRPC / proto-loader / protobufjs (which uses `new Function()`
        // and throws EvalError in Cloudflare Workers `workerd`) from ever entering SSR bundles.
        '@firebase/firestore$': firestoreEsmEntry,
        '@grpc/grpc-js': false,
        '@grpc/proto-loader': false,
        protobufjs: false,
        '@protobufjs/codegen': false,
      };
    }
    return config;
  },
};

export default nextConfig;
