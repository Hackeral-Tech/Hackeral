import AppShell from "@/app/components/AppShell";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireAdmin();
  return (
    <AppShell
      area="admin"
      isAdmin
      name={profile?.fullName ?? ""}
      email={user?.email ?? ""}
      handle={profile?.handle ?? ""}
      avatarUrl={profile?.avatarUrl ?? ""}
    >
      {children}
    </AppShell>
  );
}
