import { requirePageAuth } from "@/lib/auth/session";
import { RolePlaceholder } from "@/components/layout/role-placeholder";

export default async function PimpinanPage() {
  const user = await requirePageAuth(["PIMPINAN"]);

  return (
    <RolePlaceholder
      user={user}
      title="Portal Pimpinan / BK"
      href="/pimpinan"
      summary="Ruang kerja kepala sekolah dan guru BK untuk memantau tingkat kehadiran lintas kelas serta menindaklanjuti peringatan dini."
      plannedModules={[
        "Dasbor Kehadiran Seluruh Sekolah",
        "Peringatan Alpa Berturut-Turut",
        "Ekspor Laporan Excel & PDF",
        "Jejak Audit Perubahan Data",
      ]}
    />
  );
}
