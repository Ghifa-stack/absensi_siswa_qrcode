import { AttendanceMethod, AttendanceStatus, Prisma, SessionStatus } from "@prisma/client";
import { QR_ROTATION_SECONDS } from "@/lib/attendance-rules/constants";
import { evaluateSessionOpenEligibility } from "@/lib/attendance-rules/session-rules";
import { getSchoolLocalClock, schoolLocalDateTimeToUtc } from "@/lib/attendance-rules/time";
import { prisma } from "@/lib/db/prisma";
import { signQrToken } from "@/lib/qr-token";
import { emitSessionAttendanceEvent } from "@/server/events/attendance-events";
import { scheduleSessionAutoClose } from "@/server/jobs/boss";
import { recordAuditLog } from "@/server/services/audit.service";
import { getSchoolSettings } from "@/server/services/settings.service";

async function getTeacherForUser(userId: string) {
  const teacher = await prisma.teacher.findUnique({
    where: { userId },
    select: { id: true, nip: true, user: { select: { name: true } } },
  });
  if (!teacher) {
    throw new Error("Profil guru tidak ditemukan untuk akun ini.");
  }
  return teacher;
}

/** Return today's teaching schedules for the logged-in teacher along with session status. */
export async function listTeacherTodaySchedules(userId: string) {
  const [teacher, settings] = await Promise.all([getTeacherForUser(userId), getSchoolSettings()]);

  const clock = getSchoolLocalClock(settings.schoolTimezone);

  const schedules = await prisma.schedule.findMany({
    where: {
      teacherId: teacher.id,
      dayOfWeek: clock.dayOfWeek,
      class: { academicYear: { isActive: true } },
    },
    orderBy: { startTime: "asc" },
    include: {
      class: {
        select: {
          id: true,
          name: true,
          _count: { select: { students: true } },
        },
      },
      subject: { select: { id: true, name: true, code: true } },
      sessions: {
        where: { date: clock.sessionDateUtc },
        select: {
          id: true,
          status: true,
          openedAt: true,
          closedAt: true,
          lateToleranceMinutes: true,
        },
      },
    },
  });

  const items = schedules.map((schedule) => {
    const todaySession = schedule.sessions[0] ?? null;
    const eligibility = evaluateSessionOpenEligibility({
      scheduleTeacherId: schedule.teacherId,
      requestingTeacherId: teacher.id,
      scheduleDayOfWeek: schedule.dayOfWeek,
      currentDayOfWeek: clock.dayOfWeek,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      currentMinutesSinceMidnight: clock.minutesSinceMidnight,
      existingSessionStatus: todaySession?.status ?? null,
    });

    return {
      id: schedule.id,
      dayOfWeek: schedule.dayOfWeek,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      class: schedule.class,
      subject: schedule.subject,
      todaySession,
      canOpenOrResume: eligibility.allowed,
      actionType: eligibility.allowed ? eligibility.action : null,
      blockedReason: eligibility.allowed ? null : eligibility.reason,
    };
  });

  return {
    clock: {
      dateString: clock.dateString,
      dayOfWeek: clock.dayOfWeek,
      timeString: clock.timeString,
      timezone: settings.schoolTimezone,
    },
    defaultLateToleranceMinutes: settings.lateToleranceMinutes,
    items,
  };
}

/** Open (or resume if already OPEN) today's attendance session for a teacher's schedule. */
export async function openAttendanceSession(params: {
  userId: string;
  scheduleId: string;
  lateToleranceMinutes?: number;
}) {
  const [teacher, settings, schedule] = await Promise.all([
    getTeacherForUser(params.userId),
    getSchoolSettings(),
    prisma.schedule.findUnique({
      where: { id: params.scheduleId },
      include: {
        class: { include: { academicYear: { select: { isActive: true } } } },
        subject: { select: { name: true } },
      },
    }),
  ]);

  if (!schedule) {
    throw new Error("Jadwal pelajaran tidak ditemukan.");
  }
  if (!schedule.class.academicYear.isActive) {
    throw new Error("Jadwal tidak berada pada tahun ajaran aktif.");
  }

  const clock = getSchoolLocalClock(settings.schoolTimezone);

  const existing = await prisma.attendanceSession.findUnique({
    where: {
      scheduleId_date: {
        scheduleId: schedule.id,
        date: clock.sessionDateUtc,
      },
    },
  });

  const eligibility = evaluateSessionOpenEligibility({
    scheduleTeacherId: schedule.teacherId,
    requestingTeacherId: teacher.id,
    scheduleDayOfWeek: schedule.dayOfWeek,
    currentDayOfWeek: clock.dayOfWeek,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    currentMinutesSinceMidnight: clock.minutesSinceMidnight,
    existingSessionStatus: existing?.status ?? null,
  });

  if (!eligibility.allowed) {
    throw new Error(eligibility.reason);
  }

  if (existing && existing.status === SessionStatus.OPEN) {
    return existing;
  }

  const tolerance =
    params.lateToleranceMinutes !== undefined
      ? params.lateToleranceMinutes
      : settings.lateToleranceMinutes;

  let created;
  try {
    created = await prisma.attendanceSession.create({
      data: {
        scheduleId: schedule.id,
        date: clock.sessionDateUtc,
        status: SessionStatus.OPEN,
        lateToleranceMinutes: tolerance,
        qrSecretVersion: 1,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const concurrent = await prisma.attendanceSession.findUnique({
        where: {
          scheduleId_date: {
            scheduleId: schedule.id,
            date: clock.sessionDateUtc,
          },
        },
      });
      if (concurrent && concurrent.status === SessionStatus.OPEN) {
        return concurrent;
      }
      throw new Error("Sesi untuk jadwal dan tanggal ini sudah dibuat atau ditutup.");
    }
    throw error;
  }

  const closeAtUtc = schoolLocalDateTimeToUtc(
    clock.dateString,
    schedule.endTime,
    settings.schoolTimezone
  );

  // Best-effort pg-boss job scheduling so session closes automatically at lesson endTime
  await scheduleSessionAutoClose(created.id, closeAtUtc).catch((err) => {
    console.error("Gagal menjadwalkan penutupan sesi otomatis:", err);
  });

  await recordAuditLog({
    entity: "AttendanceSession",
    entityId: created.id,
    action: "CREATE",
    actorId: params.userId,
    after: created,
    reason: `Membuka sesi absensi ${schedule.subject.name} kelas ${schedule.class.name}`,
  });

  return created;
}

/** Load session details and attendance summary for the owning teacher. */
export async function getTeacherSessionDetail(params: { userId: string; sessionId: string }) {
  const [teacher, settings, session] = await Promise.all([
    getTeacherForUser(params.userId),
    getSchoolSettings(),
    prisma.attendanceSession.findUnique({
      where: { id: params.sessionId },
      include: {
        schedule: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
            class: {
              select: {
                id: true,
                name: true,
                _count: { select: { students: true } },
              },
            },
            teacher: {
              select: { id: true, nip: true, user: { select: { name: true } } },
            },
          },
        },
        attendances: {
          select: {
            status: true,
          },
        },
      },
    }),
  ]);

  if (!session) {
    return null;
  }

  if (session.schedule.teacherId !== teacher.id) {
    throw new Error("Anda tidak memiliki akses ke sesi absensi ini.");
  }

  const counts = {
    HADIR: 0,
    TERLAMBAT: 0,
    IZIN: 0,
    SAKIT: 0,
    ALPA: 0,
  };
  for (const row of session.attendances) {
    counts[row.status] += 1;
  }

  return {
    id: session.id,
    date: session.date.toISOString(),
    status: session.status,
    openedAt: session.openedAt.toISOString(),
    closedAt: session.closedAt?.toISOString() ?? null,
    lateToleranceMinutes: session.lateToleranceMinutes,
    qrSecretVersion: session.qrSecretVersion,
    timezone: settings.schoolTimezone,
    totalStudents: session.schedule.class._count.students,
    counts,
    schedule: {
      id: session.schedule.id,
      dayOfWeek: session.schedule.dayOfWeek,
      startTime: session.schedule.startTime,
      endTime: session.schedule.endTime,
      class: {
        id: session.schedule.class.id,
        name: session.schedule.class.name,
      },
      subject: session.schedule.subject,
      teacherName: session.schedule.teacher.user.name,
    },
  };
}

/** Update lateToleranceMinutes on an OPEN session owned by the teacher. */
export async function updateSessionLateTolerance(params: {
  userId: string;
  sessionId: string;
  lateToleranceMinutes: number;
}) {
  const teacher = await getTeacherForUser(params.userId);
  const session = await prisma.attendanceSession.findUnique({
    where: { id: params.sessionId },
    include: { schedule: { select: { teacherId: true } } },
  });

  if (!session) {
    throw new Error("Sesi absensi tidak ditemukan.");
  }
  if (session.schedule.teacherId !== teacher.id) {
    throw new Error("Anda tidak berhak mengubah pengaturan sesi ini.");
  }
  if (session.status !== SessionStatus.OPEN) {
    throw new Error("Toleransi terlambat hanya dapat diubah saat sesi masih OPEN.");
  }

  const updated = await prisma.attendanceSession.update({
    where: { id: session.id },
    data: { lateToleranceMinutes: params.lateToleranceMinutes },
  });

  await recordAuditLog({
    entity: "AttendanceSession",
    entityId: session.id,
    action: "UPDATE",
    actorId: params.userId,
    before: { lateToleranceMinutes: session.lateToleranceMinutes },
    after: { lateToleranceMinutes: updated.lateToleranceMinutes },
    reason: `Mengubah toleransi terlambat sesi menjadi ${updated.lateToleranceMinutes} menit`,
  });

  return updated;
}

/** Issue a fresh 25-second signed QR token for an OPEN session owned by the teacher. */
export async function issueSessionQrToken(params: { userId: string; sessionId: string }) {
  const teacher = await getTeacherForUser(params.userId);
  const session = await prisma.attendanceSession.findUnique({
    where: { id: params.sessionId },
    include: { schedule: { select: { teacherId: true } } },
  });

  if (!session) {
    throw new Error("Sesi absensi tidak ditemukan.");
  }
  if (session.schedule.teacherId !== teacher.id) {
    throw new Error("Anda tidak berhak menayangkan QR untuk sesi ini.");
  }
  if (session.status !== SessionStatus.OPEN) {
    throw new Error("Sesi absensi sudah ditutup.");
  }

  const signed = await signQrToken({
    sessionId: session.id,
    qrSecretVersion: session.qrSecretVersion,
  });

  return {
    ...signed,
    rotationSeconds: QR_ROTATION_SECONDS,
  };
}

/** Close an attendance session and mark all unrecorded class students as ALPA (Phase 2). */
export async function closeAttendanceSession(params: {
  sessionId: string;
  actorUserId?: string;
  autoClosed?: boolean;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const session = await tx.attendanceSession.findUnique({
      where: { id: params.sessionId },
      include: {
        schedule: {
          include: {
            class: {
              include: {
                students: { select: { id: true } },
              },
            },
          },
        },
        attendances: {
          select: { studentId: true },
        },
      },
    });

    if (!session) {
      throw new Error("Sesi absensi tidak ditemukan.");
    }

    if (params.actorUserId && !params.autoClosed) {
      const teacher = await tx.teacher.findUnique({
        where: { userId: params.actorUserId },
        select: { id: true },
      });
      if (!teacher || session.schedule.teacherId !== teacher.id) {
        throw new Error("Anda tidak berhak menutup sesi absensi ini.");
      }
    }

    if (session.status === SessionStatus.CLOSED) {
      return { session, autoMarkedAlpaCount: 0, alreadyClosed: true };
    }

    const recordedStudentIds = new Set(session.attendances.map((a) => a.studentId));
    const missingStudents = session.schedule.class.students.filter(
      (student) => !recordedStudentIds.has(student.id)
    );

    if (missingStudents.length > 0) {
      await tx.attendance.createMany({
        data: missingStudents.map((student) => ({
          sessionId: session.id,
          studentId: student.id,
          status: AttendanceStatus.ALPA,
          method: AttendanceMethod.MANUAL,
          scannedAt: null,
        })),
        skipDuplicates: true,
      });
    }

    const closed = await tx.attendanceSession.update({
      where: { id: session.id },
      data: {
        status: SessionStatus.CLOSED,
        closedAt: new Date(),
      },
    });

    if (params.actorUserId) {
      await recordAuditLog(
        {
          entity: "AttendanceSession",
          entityId: session.id,
          action: "UPDATE",
          actorId: params.actorUserId,
          before: { status: session.status },
          after: {
            status: closed.status,
            autoMarkedAlpaCount: missingStudents.length,
          },
          reason: `Menutup sesi absensi (${missingStudents.length} siswa belum absen ditandai ALPA)`,
        },
        tx
      );
    }

    return {
      session: closed,
      autoMarkedAlpaCount: missingStudents.length,
      alreadyClosed: false,
    };
  });

  if (!result.alreadyClosed) {
    emitSessionAttendanceEvent({
      sessionId: params.sessionId,
      type: "SESSION_CLOSED",
      timestamp: new Date().toISOString(),
    });
  }

  return result;
}

/** Sweep and close any OPEN attendance sessions whose scheduled endTime has passed. */
export async function closeExpiredOpenSessions(): Promise<number> {
  const settings = await getSchoolSettings();
  const now = new Date();

  const openSessions = await prisma.attendanceSession.findMany({
    where: { status: SessionStatus.OPEN },
    include: {
      schedule: { select: { endTime: true } },
    },
  });

  let closedCount = 0;
  for (const session of openSessions) {
    const dateString = session.date.toISOString().slice(0, 10);
    const endUtc = schoolLocalDateTimeToUtc(
      dateString,
      session.schedule.endTime,
      settings.schoolTimezone
    );

    if (now >= endUtc) {
      const result = await closeAttendanceSession({
        sessionId: session.id,
        autoClosed: true,
      });
      if (!result.alreadyClosed) {
        closedCount += 1;
      }
    }
  }

  return closedCount;
}
