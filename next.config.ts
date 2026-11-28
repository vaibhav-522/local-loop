import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    // Seed posters live in public/images/events (local, no paid image APIs).
    // Remote hosts are listed here if a seed ever needs one; local fallbacks
    // are always rendered via <EventPoster>.
  },
};

export default nextConfig;
