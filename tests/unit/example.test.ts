import { describe, expect, it } from "vitest";
import { ROLE_PORTALS } from "@/lib/auth/roles";
import {
  DEFAULT_SETTINGS,
  QR_GRACE_PERIOD_SECONDS,
  QR_ROTATION_SECONDS,
} from "@/lib/attendance-rules/constants";

describe("Fondasi konfigurasi sistem absensi", () => {
  it("memiliki daftar seluruh 6 peran pengguna dengan rute yang valid", () => {
    expect(ROLE_PORTALS).toHaveLength(6);
    const paths = ROLE_PORTALS.map((item) => item.href);
    expect(paths).toEqual(["/siswa", "/guru", "/wali-kelas", "/admin", "/pimpinan", "/orang-tua"]);
  });

  it("menggunakan konstanta aturan QR dan toleransi bawaan yang sesuai", () => {
    expect(QR_ROTATION_SECONDS).toBe(25);
    expect(QR_GRACE_PERIOD_SECONDS).toBe(5);
    expect(DEFAULT_SETTINGS.LATE_TOLERANCE_MINUTES).toBe("10");
    expect(DEFAULT_SETTINGS.MIN_ATTENDANCE_PERCENTAGE).toBe("80");
  });
});
