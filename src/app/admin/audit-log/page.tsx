import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { AuditLogViewer } from "@/components/admin/audit-log-viewer";

export default async function AdminAuditLogPage() {
  const user = await requirePageAuth(["ADMIN"]);

  return (
    <AuthenticatedShell
      roleLabel="Audit Log Data Master"
      currentPath="/admin/audit-log"
      user={user}
    >
      <AuditLogViewer />
    </AuthenticatedShell>
  );
}
