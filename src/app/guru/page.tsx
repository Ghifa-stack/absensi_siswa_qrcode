import { requirePageAuth } from "@/lib/auth/session";
import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default async function GuruPage() {
  const user = await requirePageAuth(["GURU", "WALI_KELAS"]);

  return (
    <RolePlaceholder
      user={user}
      title="Portal Guru"
      href="/guru"
      summary="Ruang kerja guru pengajar untuk membuka sesi absensi, menayangkan QR dinamis, dan memantau kehadiran siswa secara real-time."
      plannedModules={[
        "Jadwal Mengajar Hari Ini",
        "Layar QR Dinamis (Rotasi 25 Detik)",
        "Pemantauan Kehadiran Langsung (SSE)",
        "Penutupan Sesi & Absensi Manual",
      ]}
    />
  );
}
