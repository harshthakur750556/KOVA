import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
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
  output: 'standalone',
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
