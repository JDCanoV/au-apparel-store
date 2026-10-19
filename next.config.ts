import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Supabase Storage (bucket product-images)
    remotePatterns: [{ protocol: "https", hostname: "**.supabase.co" }],
  },
  // Las funciones corren cerca de los usuarios y de la DB (Sídney).
  // En Vercel Pro definir la región del proyecto como syd1.
};

export default nextConfig;
