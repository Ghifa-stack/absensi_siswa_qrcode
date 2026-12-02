import { requirePageAuth } from "@/lib/auth/session";
import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default async function SiswaPage() {
  const user = await requirePageAuth(["SISWA"]);

  return (
    <RolePlaceholder
      user={user}
      title="Portal Siswa"
      href="/siswa"
      summary="Ruang kerja siswa untuk memindai QR absensi kelas, melihat riwayat kehadiran, dan mengajukan izin atau sakit."
      plannedModules={[
        "Pemindai QR Code Absensi",
        "Riwayat Kehadiran Pribadi",
        "Pengajuan Izin & Sakit",
        "Status Persentase Kehadiran",
      ]}
    />
  );
}
