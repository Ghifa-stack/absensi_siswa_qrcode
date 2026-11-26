import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default function OrangTuaPage() {
  return (
    <RolePlaceholder
      role="ORANG_TUA"
      title="Portal Orang Tua"
      href="/orang-tua"
      summary="Ruang kerja orang tua atau wali murid untuk memantau kehadiran harian anak dan riwayat notifikasi ketidakhadiran."
      plannedModules={[
        "Ringkasan Kehadiran Anak",
        "Status Izin & Sakit Terkini",
        "Riwayat Notifikasi Ketidakhadiran",
        "Unduh Rekap Kehadiran Anak",
      ]}
    />
  );
}
