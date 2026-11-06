import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { adminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { getLocale } from "@/lib/i18n/server";

export const metadata = {
  title: "Admin Login",
};

export default async function AdminLoginPage() {
  const locale = await getLocale();
  const t = adminOrdersMessages[locale].login;

  return <AdminLoginForm t={t} />;
}
