import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ParentsManager } from "@/components/admin/parents-manager";

export default async function AdminParentsPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Manajemen Orang Tua & Relasi Siswa"
      currentPath="/admin/orang-tua"
      user={user}
    >
      <ParentsManager />
    </AuthenticatedShell>
  );
}
