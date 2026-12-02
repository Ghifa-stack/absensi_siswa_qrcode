import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth/auth.config";
import {
  canRoleAccessPath,
  getRoleHomePath,
  isPasswordChangePath,
  isPublicPath,
} from "@/lib/auth/authorization";
import type { UserRole } from "@/lib/auth/roles";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const sessionUser = req.auth?.user;

  if (isPublicPath(pathname)) {
    const isAuthPage =
      pathname === "/login" || pathname === "/lupa-kata-sandi" || pathname === "/reset-kata-sandi";

    // Allow /login?reason=session-revoked so revoked clients can sign in again cleanly.
    const hasReason = req.nextUrl.searchParams.has("reason");
    if (isAuthPage && sessionUser && !hasReason) {
      const destination = sessionUser.mustChangePassword
        ? "/ganti-kata-sandi"
        : getRoleHomePath(sessionUser.role as UserRole);
      return NextResponse.redirect(new URL(destination, req.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/") {
    if (!sessionUser) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    const destination = sessionUser.mustChangePassword
      ? "/ganti-kata-sandi"
      : getRoleHomePath(sessionUser.role as UserRole);
    return NextResponse.redirect(new URL(destination, req.url));
  }

  if (!sessionUser) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sesi tidak ditemukan" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (sessionUser.mustChangePassword && !isPasswordChangePath(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Wajib mengganti kata sandi awal terlebih dahulu" },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL("/ganti-kata-sandi", req.url));
  }

  const role = sessionUser.role as UserRole;
  if (!canRoleAccessPath(role, pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }
    return NextResponse.redirect(new URL(getRoleHomePath(role), req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
