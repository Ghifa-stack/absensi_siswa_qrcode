import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default function AdminPage() {
  return (
    <RolePlaceholder
      role="ADMIN"
      title="Portal Admin / Tata Usaha"
      href="/admin"
      summary="Ruang kerja tata usaha untuk mengelola data master pengguna, siswa, guru, kelas, jadwal, tahun ajaran, dan pengaturan sistem."
      plannedModules={[
        "Manajemen Pengguna & Perangkat Siswa",
        "Data Master Kelas, Mapel & Tahun Ajaran",
        "Pengaturan Jadwal Pelajaran",
        "Konfigurasi Aturan & Zona Waktu Sekolah",
      ]}
    />
  );
}
