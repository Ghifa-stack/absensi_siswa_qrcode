import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default function GuruPage() {
  return (
    <RolePlaceholder
      role="GURU"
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
