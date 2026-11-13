import { AdminNav } from "@/components/admin/AdminNav";
import { getPendingOrdersCount } from "@/lib/admin-orders";
import { getAdminUser } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { adminNavMessages } from "@/lib/i18n/messages/admin-nav";
import { getLocale } from "@/lib/i18n/server";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const t = adminNavMessages[locale];
  const adminUser = await getAdminUser();
  const isAdmin = Boolean(adminUser);

  let pendingOrdersCount = 0;
  if (isAdmin) {
    const db = getDb();
    pendingOrdersCount = await getPendingOrdersCount(db);
  }

  return (
    <div className="min-h-screen bg-white text-ink">
      <AdminNav
        locale={locale}
        t={t}
        isAdmin={isAdmin}
        pendingOrdersCount={pendingOrdersCount}
      />
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </div>
    </div>
  );
}
