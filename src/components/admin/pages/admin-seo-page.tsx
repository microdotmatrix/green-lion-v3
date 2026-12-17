import { SeoPage } from "@/components/admin/seo/seo-page";
import { AdminPageShell } from "@/components/admin/pages/admin-page-shell";

export function AdminSeoPage({ initialPage }: { initialPage?: string }) {
  return (
    <AdminPageShell>
      <SeoPage initialPage={initialPage} />
    </AdminPageShell>
  );
}
