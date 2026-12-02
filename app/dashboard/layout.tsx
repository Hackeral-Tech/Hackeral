import AppShell from "@/app/components/AppShell";
import { requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireSession("/dashboard");
  return (
    <AppShell
      area="dashboard"
      isAdmin={profile?.role === "admin"}
      name={profile?.fullName ?? ""}
      email={user?.email ?? ""}
      handle={profile?.handle ?? ""}
      avatarUrl={profile?.avatarUrl ?? ""}
    >
      {children}
    </AppShell>
  );
}
