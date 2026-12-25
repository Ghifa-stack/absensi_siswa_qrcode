import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  checkNetworkValidationRule,
  resolveScanAttendanceStatus,
} from "@/lib/attendance-rules/scan-rules";
import { signQrToken } from "@/lib/qr-token";

const TEST_SECRET = "test-qr-secret-for-scan-integration-suite";

const mockPrisma = {
  student: { findUnique: vi.fn() },
  attendanceSession: { findUnique: vi.fn() },
  setting: { findUnique: vi.fn() },
  attendance: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  teacher: { findUnique: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("@/lib/db/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/server/services/settings.service", () => ({
  getSchoolSettings: vi.fn(async () => ({
    schoolName: "SMA Negeri 1 Nusantara",
    schoolLogoUrl: "",
    schoolTimezone: "Asia/Jakarta",
    lateToleranceMinutes: 10,
    minAttendancePercentage: 80,
  })),
}));

vi.mock("@/server/events/attendance-events", () => ({
  emitSessionAttendanceEvent: vi.fn(),
}));

describe("Aturan status scan dan validasi jaringan", () => {
  it("menetapkan HADIR sebelum/tepat batas toleransi dan TERLAMBAT sesudahnya", () => {
    const openedAt = new Date("2026-12-25T00:00:00.000Z");

    expect(
      resolveScanAttendanceStatus({
        openedAt,
        lateToleranceMinutes: 10,
        scannedAt: new Date("2026-12-25T00:10:00.000Z"),
      })
    ).toBe("HADIR");

    expect(
      resolveScanAttendanceStatus({
        openedAt,
        lateToleranceMinutes: 10,
        scannedAt: new Date("2026-12-25T00:10:01.000Z"),
      })
    ).toBe("TERLAMBAT");
  });

  it("meloloskan validasi jaringan jika dinonaktifkan dan menolak IP kosong jika diaktifkan", () => {
    expect(checkNetworkValidationRule({ enabled: false, clientIp: "unknown" })).toEqual({
      allowed: true,
    });
    const blocked = checkNetworkValidationRule({ enabled: true, clientIp: "unknown" });
    expect(blocked.allowed).toBe(false);
  });
});

describe("Integrasi layanan recordStudentQrScan (semua skenario penolakan & sukses)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.QR_TOKEN_SECRET = TEST_SECRET;
    mockPrisma.setting.findUnique.mockResolvedValue({
      key: "NETWORK_VALIDATION_ENABLED",
      value: "false",
    });
  });

  it("menolak token QR tidak valid atau dimanipulasi", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const result = await recordStudentQrScan({
      userId: "usr-student-1",
      token: "not.a.valid.jwt.token",
      deviceInfo: "VitestAgent",
      clientIp: "127.0.0.1",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("TOKEN_INVALID");
      expect(result.status).toBe(400);
    }
  });

  it("menolak token QR yang sudah kedaluwarsa melewati grace period 5 detik", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const issuedAtMs = 1_700_000_000_000;
    const { token } = await signQrToken({
      sessionId: "sess-1",
      qrSecretVersion: 1,
      nowMs: issuedAtMs,
      secret: TEST_SECRET,
    });

    const result = await recordStudentQrScan({
      userId: "usr-student-1",
      token,
      deviceInfo: "VitestAgent",
      clientIp: "127.0.0.1",
      now: new Date(issuedAtMs + 31_000),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("TOKEN_EXPIRED");
      expect(result.status).toBe(400);
    }
  });

  it("menolak scan ketika versi token tidak cocok dengan sesi", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const now = new Date();
    const { token } = await signQrToken({
      sessionId: "sess-1",
      qrSecretVersion: 1,
      nowMs: now.getTime(),
      secret: TEST_SECRET,
    });

    mockPrisma.student.findUnique.mockResolvedValue({
      id: "stu-1",
      nis: "2026001",
      classId: "cls-1",
    });
    mockPrisma.attendanceSession.findUnique.mockResolvedValue({
      id: "sess-1",
      status: "OPEN",
      openedAt: now,
      lateToleranceMinutes: 10,
      qrSecretVersion: 2,
      schedule: {
        classId: "cls-1",
        class: { id: "cls-1", name: "X-IPA-1" },
        subject: { id: "sub-1", name: "Matematika" },
      },
    });

    const result = await recordStudentQrScan({
      userId: "usr-student-1",
      token,
      deviceInfo: "VitestAgent",
      clientIp: "127.0.0.1",
      now,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("TOKEN_VERSION_MISMATCH");
    }
  });

  it("menolak scan ketika sesi sudah CLOSED", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const now = new Date();
    const { token } = await signQrToken({
      sessionId: "sess-closed",
      qrSecretVersion: 1,
      nowMs: now.getTime(),
      secret: TEST_SECRET,
    });

    mockPrisma.student.findUnique.mockResolvedValue({
      id: "stu-1",
      nis: "2026001",
      classId: "cls-1",
    });
    mockPrisma.attendanceSession.findUnique.mockResolvedValue({
      id: "sess-closed",
      status: "CLOSED",
      openedAt: now,
      lateToleranceMinutes: 10,
      qrSecretVersion: 1,
      schedule: {
        classId: "cls-1",
        class: { id: "cls-1", name: "X-IPA-1" },
        subject: { id: "sub-1", name: "Matematika" },
      },
    });

    const result = await recordStudentQrScan({
      userId: "usr-student-1",
      token,
      deviceInfo: "VitestAgent",
      clientIp: "127.0.0.1",
      now,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("SESSION_CLOSED");
    }
  });

  it("menolak scan jika siswa bukan anggota kelas sesi", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const now = new Date();
    const { token } = await signQrToken({
      sessionId: "sess-1",
      qrSecretVersion: 1,
      nowMs: now.getTime(),
      secret: TEST_SECRET,
    });

    mockPrisma.student.findUnique.mockResolvedValue({
      id: "stu-2",
      nis: "2026016",
      classId: "cls-2",
    });
    mockPrisma.attendanceSession.findUnique.mockResolvedValue({
      id: "sess-1",
      status: "OPEN",
      openedAt: now,
      lateToleranceMinutes: 10,
      qrSecretVersion: 1,
      schedule: {
        classId: "cls-1",
        class: { id: "cls-1", name: "X-IPA-1" },
        subject: { id: "sub-1", name: "Matematika" },
      },
    });

    const result = await recordStudentQrScan({
      userId: "usr-student-2",
      token,
      deviceInfo: "VitestAgent",
      clientIp: "127.0.0.1",
      now,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("WRONG_CLASS");
      expect(result.status).toBe(403);
    }
  });

  it("menolak absen ganda pada sesi yang sama", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const now = new Date();
    const { token } = await signQrToken({
      sessionId: "sess-1",
      qrSecretVersion: 1,
      nowMs: now.getTime(),
      secret: TEST_SECRET,
    });

    mockPrisma.student.findUnique.mockResolvedValue({
      id: "stu-1",
      nis: "2026001",
      classId: "cls-1",
    });
    mockPrisma.attendanceSession.findUnique.mockResolvedValue({
      id: "sess-1",
      status: "OPEN",
      openedAt: now,
      lateToleranceMinutes: 10,
      qrSecretVersion: 1,
      schedule: {
        classId: "cls-1",
        class: { id: "cls-1", name: "X-IPA-1" },
        subject: { id: "sub-1", name: "Matematika" },
      },
    });
    mockPrisma.attendance.findUnique.mockResolvedValue({
      id: "att-1",
      status: "HADIR",
    });

    const result = await recordStudentQrScan({
      userId: "usr-student-1",
      token,
      deviceInfo: "VitestAgent",
      clientIp: "127.0.0.1",
      now,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ALREADY_RECORDED");
      expect(result.status).toBe(409);
    }
  });

  it("mencatat TERLAMBAT bila melewati batas toleransi dan menyimpan deviceInfo serta ip", async () => {
    const { recordStudentQrScan } = await import("@/server/services/attendance.service");
    const openedAt = new Date("2026-12-25T00:00:00.000Z");
    const scannedAt = new Date("2026-12-25T00:15:00.000Z");
    const { token } = await signQrToken({
      sessionId: "sess-1",
      qrSecretVersion: 1,
      nowMs: scannedAt.getTime(),
      secret: TEST_SECRET,
    });

    mockPrisma.student.findUnique.mockResolvedValue({
      id: "stu-1",
      nis: "2026001",
      classId: "cls-1",
    });
    mockPrisma.attendanceSession.findUnique.mockResolvedValue({
      id: "sess-1",
      status: "OPEN",
      openedAt,
      lateToleranceMinutes: 10,
      qrSecretVersion: 1,
      schedule: {
        classId: "cls-1",
        class: { id: "cls-1", name: "X-IPA-1" },
        subject: { id: "sub-1", name: "Matematika" },
      },
    });
    mockPrisma.attendance.findUnique.mockResolvedValue(null);
    mockPrisma.attendance.create.mockResolvedValue({ id: "att-new" });

    const result = await recordStudentQrScan({
      userId: "usr-student-1",
      token,
      deviceInfo: "PlaywrightMobile/1.0",
      clientIp: "10.0.0.12",
      now: scannedAt,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe("TERLAMBAT");
    }
    expect(mockPrisma.attendance.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "TERLAMBAT",
          method: "QR",
          deviceInfo: "PlaywrightMobile/1.0",
          ip: "10.0.0.12",
        }),
      })
    );
  });

  it("mewajibkan alasan minimal 3 karakter pada skema koreksi manual", async () => {
    const { manualCorrectionSchema } = await import("@/server/services/attendance.service");
    const invalid = manualCorrectionSchema.safeParse({
      studentId: "stu-1",
      status: "HADIR",
      reason: "ok",
    });
    expect(invalid.success).toBe(false);

    const valid = manualCorrectionSchema.safeParse({
      studentId: "stu-1",
      status: "HADIR",
      reason: "Kamera siswa bermasalah",
    });
    expect(valid.success).toBe(true);
  });
});
