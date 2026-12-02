import { requirePageAuth } from "@/lib/auth/session";
import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default async function OrangTuaPage() {
  const user = await requirePageAuth(["ORANG_TUA"]);

  return (
    <RolePlaceholder
      user={user}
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
