import { requirePageAuth } from "@/lib/auth/session";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ChangePasswordForm } from "@/components/auth/change-password-form";

export default async function ChangePasswordPage() {
  const user = await requirePageAuth(undefined, { allowPasswordChangeRequired: true });

  return (
    <AuthenticatedShell roleLabel="Ganti Kata Sandi" currentPath="/ganti-kata-sandi" user={user}>
      <ChangePasswordForm mustChangePassword={user.mustChangePassword} role={user.role} />
    </AuthenticatedShell>
  );
}
