"use client";

import { usePathname } from "next/navigation";

export function StoreChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return null;
  }
  return <>{children}</>;
}

export function StoreContentWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return <>{children}</>;
  }
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-8">
      {children}
    </div>
  );
}
