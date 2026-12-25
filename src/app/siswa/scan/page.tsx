import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { QrScannerPanel } from "@/components/siswa/qr-scanner-panel";

export default async function SiswaScanPage() {
  const user = await requirePageAuth(["SISWA"]);

  return (
    <AuthenticatedShell roleLabel="Scan QR Absensi" currentPath="/siswa/scan" user={user}>
      <QrScannerPanel />
    </AuthenticatedShell>
  );
}
