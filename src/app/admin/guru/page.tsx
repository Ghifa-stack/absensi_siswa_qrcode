import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { TeachersManager } from "@/components/admin/teachers-manager";

export default async function AdminTeachersPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Manajemen Guru & Wali Kelas"
      currentPath="/admin/guru"
      user={user}
    >
      <TeachersManager />
    </AuthenticatedShell>
  );
}
