import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { SessionQrBoard } from "@/components/guru/session-qr-board";

export default async function GuruSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageAuth(["GURU", "WALI_KELAS"]);
  const { id } = await params;

  return (
    <AuthenticatedShell roleLabel="Sesi Absensi QR" currentPath="/guru" user={user}>
      <SessionQrBoard sessionId={id} />
    </AuthenticatedShell>
  );
}
