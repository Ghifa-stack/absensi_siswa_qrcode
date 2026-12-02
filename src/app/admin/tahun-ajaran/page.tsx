import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { AcademicYearsManager } from "@/components/admin/academic-years-manager";

export default async function AdminAcademicYearsPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Manajemen Tahun Ajaran"
      currentPath="/admin/tahun-ajaran"
      user={user}
    >
      <AcademicYearsManager />
    </AuthenticatedShell>
  );
}
