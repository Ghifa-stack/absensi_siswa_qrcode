import { requirePageAuth } from "@/lib/auth/session";
import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default async function WaliKelasPage() {
  const user = await requirePageAuth(["WALI_KELAS"]);

  return (
    <RolePlaceholder
      user={user}
      title="Portal Wali Kelas"
      href="/wali-kelas"
      summary="Ruang kerja wali kelas untuk meninjau pengajuan izin/sakit, melakukan koreksi absensi beralasan, dan memantau rekap kelas."
      plannedModules={[
        "Persetujuan Pengajuan Izin & Sakit",
        "Rekap Kehadiran Kelas Harian & Bulanan",
        "Koreksi Absensi dengan Audit Log",
        "Daftar Siswa di Bawah Ambang Kehadiran",
      ]}
    />
  );
}
