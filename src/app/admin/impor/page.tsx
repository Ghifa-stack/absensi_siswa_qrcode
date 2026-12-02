import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ImportManager } from "@/components/admin/import-manager";

export default async function AdminImportPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Impor Massal Siswa & Guru"
      currentPath="/admin/impor"
      user={user}
    >
      <ImportManager />
    </AuthenticatedShell>
  );
}
