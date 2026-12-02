import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { SubjectsManager } from "@/components/admin/subjects-manager";

export default async function AdminSubjectsPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell roleLabel="Manajemen Mata Pelajaran" currentPath="/admin/mapel" user={user}>
      <SubjectsManager />
    </AuthenticatedShell>
  );
}
