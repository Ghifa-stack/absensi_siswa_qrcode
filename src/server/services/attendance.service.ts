import { AttendanceMethod, AttendanceStatus, Prisma, SessionStatus } from "@prisma/client";
import { z } from "zod";
import {
  checkNetworkValidationRule,
  resolveScanAttendanceStatus,
} from "@/lib/attendance-rules/scan-rules";
import { getSchoolLocalClock } from "@/lib/attendance-rules/time";
import { prisma } from "@/lib/db/prisma";
import { verifyQrToken } from "@/lib/qr-token";
import { emitSessionAttendanceEvent } from "@/server/events/attendance-events";
import { recordAuditLog } from "@/server/services/audit.service";
import { getSchoolSettings } from "@/server/services/settings.service";

export const scanRequestSchema = z.object({
  token: z.string().trim().min(10, "Kode QR tidak valid atau kosong."),
});

export const manualCorrectionSchema = z.object({
  studentId: z.string().trim().min(1, "Siswa wajib dipilih."),
  status: z.enum(["HADIR", "TERLAMBAT", "IZIN", "SAKIT", "ALPA"]),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan koreksi manual wajib diisi minimal 3 karakter.")
    .max(300),
});

export type StudentScanResult =
  | {
      ok: true;
      data: {
        attendanceId: string;
        sessionId: string;
        status: "HADIR" | "TERLAMBAT";
        scannedAt: string;
        subjectName: string;
        className: string;
        timezone: string;
        inGracePeriod: boolean;
      };
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

/** Format a UTC Date into HH:mm:ss string using the school timezone. */
export function formatSchoolTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

/** Return today's schedules and open sessions for the logged-in student's class. */
export async function listStudentTodaySchedules(userId: string) {
  const [student, settings] = await Promise.all([
    prisma.student.findUnique({
      where: { userId },
      include: {
        class: { select: { id: true, name: true } },
      },
    }),
    getSchoolSettings(),
  ]);

  if (!student) {
    throw new Error("Profil siswa tidak ditemukan untuk akun ini.");
  }

  const clock = getSchoolLocalClock(settings.schoolTimezone);

  const schedules = await prisma.schedule.findMany({
    where: {
      classId: student.classId,
      dayOfWeek: clock.dayOfWeek,
      class: { academicYear: { isActive: true } },
    },
    orderBy: { startTime: "asc" },
    include: {
      subject: { select: { id: true, name: true, code: true } },
      teacher: { include: { user: { select: { name: true } } } },
      sessions: {
        where: { date: clock.sessionDateUtc },
        select: {
          id: true,
          status: true,
          openedAt: true,
          closedAt: true,
          lateToleranceMinutes: true,
          attendances: {
            where: { studentId: student.id },
            select: {
              id: true,
              status: true,
              scannedAt: true,
              method: true,
            },
          },
        },
      },
    },
  });

  return {
    student: {
      id: student.id,
      nis: student.nis,
      className: student.class.name,
    },
    clock: {
      dateString: clock.dateString,
      dayOfWeek: clock.dayOfWeek,
      timeString: clock.timeString,
      timezone: settings.schoolTimezone,
    },
    items: schedules.map((schedule) => {
      const session = schedule.sessions[0] ?? null;
      const attendance = session?.attendances[0] ?? null;

      return {
        scheduleId: schedule.id,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        subject: schedule.subject,
        teacherName: schedule.teacher.user.name,
        session: session
          ? {
              id: session.id,
              status: session.status,
              openedAt: session.openedAt.toISOString(),
              closedAt: session.closedAt?.toISOString() ?? null,
              lateToleranceMinutes: session.lateToleranceMinutes,
            }
          : null,
        myAttendance: attendance
          ? {
              id: attendance.id,
              status: attendance.status,
              scannedAt: attendance.scannedAt?.toISOString() ?? null,
              method: attendance.method,
            }
          : null,
      };
    }),
  };
}

/** Validate and record a student's QR code attendance scan following core business rules. */
export async function recordStudentQrScan(params: {
  userId: string;
  token: string;
  deviceInfo: string;
  clientIp: string;
  now?: Date;
}): Promise<StudentScanResult> {
  const now = params.now ?? new Date();

  // 1. Validate QR token signature & expiry (with 5-second grace period)
  const verified = await verifyQrToken(params.token, { nowMs: now.getTime() });
  if (!verified.valid) {
    if (verified.reason === "EXPIRED") {
      return {
        ok: false,
        status: 400,
        code: "TOKEN_EXPIRED",
        error: "Kode QR sudah kedaluwarsa. Arahkan kamera ke kode QR terbaru di layar guru.",
      };
    }
    return {
      ok: false,
      status: 400,
      code: "TOKEN_INVALID",
      error: "Kode QR tidak valid atau tidak dikenali oleh sistem.",
    };
  }

  // 2. Load student profile, session, and network validation setting
  const [student, session, networkSetting, schoolSettings] = await Promise.all([
    prisma.student.findUnique({
      where: { userId: params.userId },
      select: { id: true, nis: true, classId: true },
    }),
    prisma.attendanceSession.findUnique({
      where: { id: verified.payload.sessionId },
      include: {
        schedule: {
          include: {
            class: { select: { id: true, name: true } },
            subject: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.setting.findUnique({ where: { key: "NETWORK_VALIDATION_ENABLED" } }),
    getSchoolSettings(),
  ]);

  if (!student) {
    return {
      ok: false,
      status: 403,
      code: "STUDENT_NOT_FOUND",
      error: "Profil siswa tidak ditemukan untuk akun Anda.",
    };
  }

  if (!session) {
    return {
      ok: false,
      status: 404,
      code: "SESSION_NOT_FOUND",
      error: "Sesi absensi tidak ditemukan.",
    };
  }

  if (verified.payload.version !== session.qrSecretVersion) {
    return {
      ok: false,
      status: 400,
      code: "TOKEN_VERSION_MISMATCH",
      error: "Kode QR sudah diperbarui oleh guru. Silakan pindai kode terbaru.",
    };
  }

  // 3. Session must be OPEN
  if (session.status !== SessionStatus.OPEN) {
    return {
      ok: false,
      status: 400,
      code: "SESSION_CLOSED",
      error: "Sesi absensi sudah ditutup dan tidak lagi menerima scan QR.",
    };
  }

  // 4. Student must belong to the session's class
  if (student.classId !== session.schedule.classId) {
    return {
      ok: false,
      status: 403,
      code: "WRONG_CLASS",
      error: `Anda tidak terdaftar di kelas ${session.schedule.class.name}.`,
    };
  }

  // 5. Prevent duplicate attendance in the same session
  const existing = await prisma.attendance.findUnique({
    where: {
      sessionId_studentId: {
        sessionId: session.id,
        studentId: student.id,
      },
    },
    select: { id: true, status: true },
  });

  if (existing) {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_RECORDED",
      error: `Anda sudah tercatat absen pada sesi ini dengan status ${existing.status}.`,
    };
  }

  // 6. Optional network/geofence validation
  const networkEnabled = networkSetting?.value === "true";
  const networkCheck = checkNetworkValidationRule({
    enabled: networkEnabled,
    clientIp: params.clientIp,
  });
  if (!networkCheck.allowed) {
    return {
      ok: false,
      status: 403,
      code: "NETWORK_REJECTED",
      error: networkCheck.message,
    };
  }

  // 7. Resolve HADIR vs TERLAMBAT based on session openedAt + lateToleranceMinutes
  const attendanceStatus = resolveScanAttendanceStatus({
    openedAt: session.openedAt,
    lateToleranceMinutes: session.lateToleranceMinutes,
    scannedAt: now,
  });

  try {
    const created = await prisma.attendance.create({
      data: {
        sessionId: session.id,
        studentId: student.id,
        status: attendanceStatus,
        scannedAt: now,
        method: AttendanceMethod.QR,
        deviceInfo: params.deviceInfo.slice(0, 120),
        ip: params.clientIp,
      },
    });

    emitSessionAttendanceEvent({
      sessionId: session.id,
      type: "SCAN",
      timestamp: now.toISOString(),
    });

    return {
      ok: true,
      data: {
        attendanceId: created.id,
        sessionId: session.id,
        status: attendanceStatus,
        scannedAt: now.toISOString(),
        subjectName: session.schedule.subject.name,
        className: session.schedule.class.name,
        timezone: schoolSettings.schoolTimezone,
        inGracePeriod: verified.inGracePeriod,
      },
    };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false,
        status: 409,
        code: "ALREADY_RECORDED",
        error: "Anda sudah tercatat absen pada sesi ini.",
      };
    }
    throw error;
  }
}

/** Load live attendance roster and counts for a teacher's session. */
export async function getSessionAttendanceRoster(params: { userId: string; sessionId: string }) {
  const [teacher, settings, session] = await Promise.all([
    prisma.teacher.findUnique({ where: { userId: params.userId }, select: { id: true } }),
    getSchoolSettings(),
    prisma.attendanceSession.findUnique({
      where: { id: params.sessionId },
      include: {
        schedule: {
          include: {
            class: {
              include: {
                students: {
                  orderBy: { user: { name: "asc" } },
                  include: {
                    user: { select: { name: true, isActive: true } },
                  },
                },
              },
            },
          },
        },
        attendances: true,
      },
    }),
  ]);

  if (!teacher) {
    throw new Error("Profil guru tidak ditemukan.");
  }
  if (!session) {
    return null;
  }
  if (session.schedule.teacherId !== teacher.id) {
    throw new Error("Anda tidak memiliki akses ke daftar hadir sesi ini.");
  }

  const attendanceByStudent = new Map(session.attendances.map((a) => [a.studentId, a]));

  const summary = {
    totalStudents: session.schedule.class.students.length,
    hadir: 0,
    terlambat: 0,
    izin: 0,
    sakit: 0,
    alpa: 0,
    belumAbsen: 0,
  };

  const students = session.schedule.class.students.map((student) => {
    const record = attendanceByStudent.get(student.id) ?? null;

    if (!record) {
      summary.belumAbsen += 1;
    } else if (record.status === AttendanceStatus.HADIR) {
      summary.hadir += 1;
    } else if (record.status === AttendanceStatus.TERLAMBAT) {
      summary.terlambat += 1;
    } else if (record.status === AttendanceStatus.IZIN) {
      summary.izin += 1;
    } else if (record.status === AttendanceStatus.SAKIT) {
      summary.sakit += 1;
    } else if (record.status === AttendanceStatus.ALPA) {
      summary.alpa += 1;
    }

    return {
      studentId: student.id,
      nis: student.nis,
      name: student.user.name,
      attendance: record
        ? {
            id: record.id,
            status: record.status,
            scannedAt: record.scannedAt?.toISOString() ?? null,
            method: record.method,
          }
        : null,
    };
  });

  return {
    sessionId: session.id,
    status: session.status,
    timezone: settings.schoolTimezone,
    summary,
    students,
    updatedAt: new Date().toISOString(),
  };
}

/** Manually correct or record a student's attendance status with mandatory reason and AuditLog. */
export async function correctStudentAttendance(params: {
  actorUserId: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  reason: string;
}) {
  const teacher = await prisma.teacher.findUnique({
    where: { userId: params.actorUserId },
    select: { id: true },
  });
  if (!teacher) {
    throw new Error("Profil guru tidak ditemukan.");
  }

  const session = await prisma.attendanceSession.findUnique({
    where: { id: params.sessionId },
    include: {
      schedule: { select: { teacherId: true, classId: true } },
    },
  });
  if (!session) {
    throw new Error("Sesi absensi tidak ditemukan.");
  }
  if (session.schedule.teacherId !== teacher.id) {
    throw new Error("Anda tidak berhak mengoreksi absensi pada sesi guru lain.");
  }

  const student = await prisma.student.findUnique({
    where: { id: params.studentId },
    include: { user: { select: { name: true } } },
  });
  if (!student || student.classId !== session.schedule.classId) {
    throw new Error("Siswa tidak terdaftar pada kelas sesi ini.");
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const before = await tx.attendance.findUnique({
      where: {
        sessionId_studentId: {
          sessionId: session.id,
          studentId: student.id,
        },
      },
    });

    const record = await tx.attendance.upsert({
      where: {
        sessionId_studentId: {
          sessionId: session.id,
          studentId: student.id,
        },
      },
      update: {
        status: params.status,
        method: AttendanceMethod.MANUAL,
        scannedAt:
          before?.scannedAt ??
          (params.status === AttendanceStatus.HADIR || params.status === AttendanceStatus.TERLAMBAT
            ? now
            : null),
      },
      create: {
        sessionId: session.id,
        studentId: student.id,
        status: params.status,
        method: AttendanceMethod.MANUAL,
        scannedAt:
          params.status === AttendanceStatus.HADIR || params.status === AttendanceStatus.TERLAMBAT
            ? now
            : null,
      },
    });

    await recordAuditLog(
      {
        entity: "Attendance",
        entityId: record.id,
        action: before ? "UPDATE" : "CREATE",
        actorId: params.actorUserId,
        before: before ? { status: before.status, method: before.method } : null,
        after: { status: record.status, method: record.method, studentName: student.user.name },
        reason: params.reason,
      },
      tx
    );

    return record;
  });

  emitSessionAttendanceEvent({
    sessionId: session.id,
    type: "MANUAL_CORRECTION",
    timestamp: now.toISOString(),
  });

  return updated;
}
