import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { TeacherTodaySchedules } from "@/components/guru/teacher-today-schedules";

export default async function GuruPage() {
  const user = await requirePageAuth(["GURU", "WALI_KELAS"]);

  return (
    <AuthenticatedShell roleLabel="Portal Guru • Jadwal Hari Ini" currentPath="/guru" user={user}>
      <TeacherTodaySchedules />
    </AuthenticatedShell>
  );
}
