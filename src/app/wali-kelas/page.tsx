import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default function WaliKelasPage() {
  return (
    <RolePlaceholder
      role="WALI_KELAS"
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
