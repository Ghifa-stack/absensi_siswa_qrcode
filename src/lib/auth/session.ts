import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { getRoleHomePath, isSessionActiveForUser } from "@/lib/auth/authorization";
import type { UserRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/db/prisma";

export interface VerifiedSessionUser {
  id: string;
  role: UserRole;
  identifier: string;
  name: string;
  email: string | null;
  mustChangePassword: boolean;
  activeSessionId: string;
}

type VerificationResult =
  | { status: "ok"; user: VerifiedSessionUser }
  | { status: "unauthenticated" }
  | { status: "revoked" };

/** Verify the JWT session against the database to enforce single-device active sessions. */
export async function verifyServerSession(): Promise<VerificationResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { status: "unauthenticated" };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      identifier: true,
      name: true,
      email: true,
      isActive: true,
      mustChangePassword: true,
      activeSessionId: true,
    },
  });

  if (!dbUser || !dbUser.isActive) {
    return { status: "revoked" };
  }

  if (!isSessionActiveForUser(session.user.activeSessionId, dbUser.activeSessionId)) {
    return { status: "revoked" };
  }

  return {
    status: "ok",
    user: {
      id: dbUser.id,
      role: dbUser.role as UserRole,
      identifier: dbUser.identifier,
      name: dbUser.name,
      email: dbUser.email,
      mustChangePassword: dbUser.mustChangePassword,
      activeSessionId: dbUser.activeSessionId as string,
    },
  };
}

/** Server Component / Page guard that enforces authentication, single-device session, and role access. */
export async function requirePageAuth(
  allowedRoles?: readonly UserRole[],
  options?: { allowPasswordChangeRequired?: boolean }
): Promise<VerifiedSessionUser> {
  const result = await verifyServerSession();

  if (result.status === "unauthenticated") {
    redirect("/login");
  }
  if (result.status === "revoked") {
    redirect("/login?reason=session-revoked");
  }

  if (result.user.mustChangePassword && !options?.allowPasswordChangeRequired) {
    redirect("/ganti-kata-sandi");
  }

  if (allowedRoles && !allowedRoles.includes(result.user.role)) {
    redirect(getRoleHomePath(result.user.role));
  }

  return result.user;
}

/** API Route Handler guard returning structured 401/403 JSON responses when unauthorized. */
export async function requireApiAuth(
  allowedRoles?: readonly UserRole[],
  options?: { allowPasswordChangeRequired?: boolean }
): Promise<{ user: VerifiedSessionUser } | { response: NextResponse }> {
  const result = await verifyServerSession();

  if (result.status === "unauthenticated") {
    return {
      response: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk kembali.", code: "UNAUTHENTICATED" },
        { status: 401 }
      ),
    };
  }

  if (result.status === "revoked") {
    return {
      response: NextResponse.json(
        {
          error: "Sesi Anda telah berakhir karena akun masuk di perangkat lain.",
          code: "SESSION_REVOKED",
        },
        { status: 401 }
      ),
    };
  }

  if (result.user.mustChangePassword && !options?.allowPasswordChangeRequired) {
    return {
      response: NextResponse.json(
        {
          error: "Anda wajib mengganti kata sandi awal sebelum melanjutkan.",
          code: "MUST_CHANGE_PASSWORD",
        },
        { status: 403 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(result.user.role)) {
    return {
      response: NextResponse.json(
        { error: "Anda tidak memiliki izin untuk mengakses sumber daya ini.", code: "FORBIDDEN" },
        { status: 403 }
      ),
    };
  }

  return { user: result.user };
}
