import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Supabase Storage (bucket product-images)
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      {
        protocol: "http",
        hostname: "127.0.0.1",
        port: "55321",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  // Las funciones corren cerca de los usuarios y de la DB (Sídney).
  // En Vercel Pro definir la región del proyecto como syd1.
};

export default nextConfig;
