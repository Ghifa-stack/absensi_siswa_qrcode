import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { SchedulesManager } from "@/components/admin/schedules-manager";

export default async function AdminSchedulesPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Manajemen Jadwal Pelajaran"
      currentPath="/admin/jadwal"
      user={user}
    >
      <SchedulesManager />
    </AuthenticatedShell>
  );
}
