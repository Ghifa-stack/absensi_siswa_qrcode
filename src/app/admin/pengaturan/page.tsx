import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { SettingsManager } from "@/components/admin/settings-manager";

export default async function AdminSettingsPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell roleLabel="Pengaturan Sekolah" currentPath="/admin/pengaturan" user={user}>
      <SettingsManager />
    </AuthenticatedShell>
  );
}
