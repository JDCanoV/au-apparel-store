import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Next 16 bloquea optimizar imagenes de IPs locales; solo en dev para el Supabase local (127.0.0.1).
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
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
