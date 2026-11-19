import type { NextConfig } from "next";

// Host exacto de Supabase Storage tomado del env de build (no secreto).
// Acota /_next/image a nuestro proyecto en vez de a cualquier **.supabase.co.
const supabaseHost = (() => {
  try {
    const h = process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
      : "";
    return h.endsWith("supabase.co") ? h : null;
  } catch {
    return null;
  }
})();

// Cabeceras de seguridad para todas las rutas:
// - frame-ancestors/X-Frame-Options: evitan clickjacking del panel admin.
// - Referrer-Policy no-referrer: no filtra el UUID del pedido (/order/[id]) por Referer.
// - nosniff + HSTS: endurecimiento estándar.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    // Next 16 bloquea optimizar imagenes de IPs locales; solo en dev para el Supabase local (127.0.0.1).
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
    // Supabase Storage (bucket product-images), acotado a objetos públicos.
    remotePatterns: [
      {
        protocol: "https",
        hostname: supabaseHost ?? "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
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
