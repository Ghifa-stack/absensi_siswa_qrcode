import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { StudentsManager } from "@/components/admin/students-manager";

export default async function AdminStudentsPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell roleLabel="Manajemen Data Siswa" currentPath="/admin/siswa" user={user}>
      <StudentsManager />
    </AuthenticatedShell>
  );
}
