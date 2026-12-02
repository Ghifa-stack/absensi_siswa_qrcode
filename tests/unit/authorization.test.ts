import { describe, expect, it } from "vitest";
import {
  canRoleAccessPath,
  getRequiredRolesForPath,
  getRoleHomePath,
  isPasswordChangePath,
  isPublicPath,
  isSessionActiveForUser,
} from "@/lib/auth/authorization";
import { checkRateLimit, consumeRateLimit, resetRateLimit } from "@/lib/auth/rate-limit";

describe("Aturan otorisasi berbasis peran dan keamanan sesi", () => {
  it("memetakan beranda yang tepat untuk seluruh 6 peran", () => {
    expect(getRoleHomePath("SISWA")).toBe("/siswa");
    expect(getRoleHomePath("GURU")).toBe("/guru");
    expect(getRoleHomePath("WALI_KELAS")).toBe("/wali-kelas");
    expect(getRoleHomePath("ADMIN")).toBe("/admin");
    expect(getRoleHomePath("PIMPINAN")).toBe("/pimpinan");
    expect(getRoleHomePath("ORANG_TUA")).toBe("/orang-tua");
  });

  it("membatasi akses rute sesuai peran dan mengizinkan wali kelas membuka portal guru", () => {
    expect(canRoleAccessPath("SISWA", "/siswa")).toBe(true);
    expect(canRoleAccessPath("SISWA", "/admin")).toBe(false);
    expect(canRoleAccessPath("SISWA", "/api/admin/students")).toBe(false);

    expect(canRoleAccessPath("GURU", "/guru")).toBe(true);
    expect(canRoleAccessPath("GURU", "/wali-kelas")).toBe(false);

    expect(canRoleAccessPath("WALI_KELAS", "/wali-kelas")).toBe(true);
    expect(canRoleAccessPath("WALI_KELAS", "/guru")).toBe(true);
    expect(canRoleAccessPath("WALI_KELAS", "/admin")).toBe(false);

    expect(canRoleAccessPath("ADMIN", "/admin/siswa")).toBe(true);
    expect(canRoleAccessPath("ADMIN", "/api/admin/settings")).toBe(true);
    expect(canRoleAccessPath("ADMIN", "/pimpinan")).toBe(false);

    expect(getRequiredRolesForPath("/api/admin/classes")).toEqual(["ADMIN"]);
  });

  it("membedakan rute publik dan rute ganti kata sandi wajib", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/lupa-kata-sandi")).toBe(true);
    expect(isPublicPath("/reset-kata-sandi")).toBe(true);
    expect(isPublicPath("/api/auth/callback/credentials")).toBe(true);
    expect(isPublicPath("/api/auth/change-password")).toBe(false);
    expect(isPublicPath("/admin")).toBe(false);

    expect(isPasswordChangePath("/ganti-kata-sandi")).toBe(true);
    expect(isPasswordChangePath("/api/auth/change-password")).toBe(true);
    expect(isPasswordChangePath("/siswa")).toBe(false);
  });

  it("mencabut sesi lama ketika activeSessionId di database berubah", () => {
    expect(isSessionActiveForUser("sess-1", "sess-1")).toBe(true);
    expect(isSessionActiveForUser("sess-1", "sess-2")).toBe(false);
    expect(isSessionActiveForUser("sess-1", null)).toBe(false);
    expect(isSessionActiveForUser(null, "sess-1")).toBe(false);
  });

  it("membatasi percobaan login yang gagal dengan rate limiting dan mereset setelah sukses", () => {
    const key = "test:login:ip:127.0.0.1";
    resetRateLimit(key);
    const baseTime = 1_000_000;

    for (let i = 0; i < 5; i += 1) {
      const attempt = consumeRateLimit(key, { maxAttempts: 5, windowMs: 60_000 }, baseTime + i);
      expect(attempt.allowed).toBe(true);
    }

    const blocked = checkRateLimit(key, { maxAttempts: 5, windowMs: 60_000 }, baseTime + 100);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    resetRateLimit(key);
    expect(checkRateLimit(key, { maxAttempts: 5, windowMs: 60_000 }, baseTime + 200).allowed).toBe(
      true
    );
  });
});
