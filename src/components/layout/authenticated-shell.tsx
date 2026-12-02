import * as React from "react";
import type { VerifiedSessionUser } from "@/lib/auth/session";
import { getSchoolSettings } from "@/server/services/settings.service";
import { AppShell } from "@/components/layout/app-shell";

interface AuthenticatedShellProps {
  roleLabel: string;
  currentPath: string;
  user: VerifiedSessionUser;
  children: React.ReactNode;
}

/** Server wrapper that injects current school branding settings into AppShell. */
export async function AuthenticatedShell({
  roleLabel,
  currentPath,
  user,
  children,
}: AuthenticatedShellProps) {
  const settings = await getSchoolSettings();

  return (
    <AppShell
      roleLabel={roleLabel}
      currentPath={currentPath}
      userName={user.name}
      userRole={user.role}
      userIdentifier={user.identifier}
      schoolName={settings.schoolName}
      schoolLogoUrl={settings.schoolLogoUrl}
    >
      {children}
    </AppShell>
  );
}
