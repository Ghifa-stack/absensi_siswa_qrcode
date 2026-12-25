import type { UserRole } from "@/lib/auth/roles";

export const ROLE_HOME_PATHS: Record<UserRole, string> = {
  SISWA: "/siswa",
  GURU: "/guru",
  WALI_KELAS: "/wali-kelas",
  ADMIN: "/admin",
  PIMPINAN: "/pimpinan",
  ORANG_TUA: "/orang-tua",
};

const ROUTE_ROLE_RULES: ReadonlyArray<{ prefix: string; roles: readonly UserRole[] }> = [
  { prefix: "/siswa", roles: ["SISWA"] },
  { prefix: "/api/siswa", roles: ["SISWA"] },
  { prefix: "/guru", roles: ["GURU", "WALI_KELAS"] },
  { prefix: "/api/guru", roles: ["GURU", "WALI_KELAS"] },
  { prefix: "/wali-kelas", roles: ["WALI_KELAS"] },
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/api/admin", roles: ["ADMIN"] },
  { prefix: "/pimpinan", roles: ["PIMPINAN"] },
  { prefix: "/orang-tua", roles: ["ORANG_TUA"] },
];

const PUBLIC_PATH_PREFIXES = [
  "/login",
  "/lupa-kata-sandi",
  "/reset-kata-sandi",
  "/api/auth",
  "/api/files",
] as const;

const PASSWORD_CHANGE_PATHS = ["/ganti-kata-sandi", "/api/auth/change-password"] as const;

/** Return the default dashboard route for a given user role. */
export function getRoleHomePath(role: UserRole): string {
  return ROLE_HOME_PATHS[role];
}

/** Return the allowed roles for a protected route prefix, or null if no role restriction applies. */
export function getRequiredRolesForPath(pathname: string): readonly UserRole[] | null {
  for (const rule of ROUTE_ROLE_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return rule.roles;
    }
  }
  return null;
}

/** Determine whether a role is authorized to access the given path. */
export function canRoleAccessPath(role: UserRole, pathname: string): boolean {
  const requiredRoles = getRequiredRolesForPath(pathname);
  if (!requiredRoles) {
    return true;
  }
  return requiredRoles.includes(role);
}

/** Determine whether a path is publicly accessible without authentication. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/api/auth/change-password") {
    return false;
  }
  return PUBLIC_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Determine whether a path belongs to the mandatory password change flow. */
export function isPasswordChangePath(pathname: string): boolean {
  return PASSWORD_CHANGE_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Validate that a session's activeSessionId matches the user's current activeSessionId in DB. */
export function isSessionActiveForUser(
  sessionActiveId: string | null | undefined,
  dbActiveSessionId: string | null | undefined
): boolean {
  if (!sessionActiveId || !dbActiveSessionId) {
    return false;
  }
  return sessionActiveId === dbActiveSessionId;
}
