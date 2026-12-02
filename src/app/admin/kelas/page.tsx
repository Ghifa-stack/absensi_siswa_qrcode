import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ClassesManager } from "@/components/admin/classes-manager";

export default async function AdminClassesPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Manajemen Kelas & Wali Kelas"
      currentPath="/admin/kelas"
      user={user}
    >
      <ClassesManager />
    </AuthenticatedShell>
  );
}
