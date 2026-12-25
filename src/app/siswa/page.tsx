import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { StudentTodayDashboard } from "@/components/siswa/student-today-dashboard";

export default async function SiswaPage() {
  const user = await requirePageAuth(["SISWA"]);

  return (
    <AuthenticatedShell roleLabel="Portal Siswa" currentPath="/siswa" user={user}>
      <StudentTodayDashboard />
    </AuthenticatedShell>
  );
}
