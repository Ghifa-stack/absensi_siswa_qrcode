import { Prisma } from "@prisma/client";
import { z } from "zod";
import { detectScheduleConflict } from "@/lib/attendance-rules/schedule-rules";
import { DAY_OF_WEEK_LABELS, timeStringToMinutes } from "@/lib/attendance-rules/time";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const scheduleSchema = z
  .object({
    classId: z.string().trim().min(1, "Kelas wajib dipilih"),
    subjectId: z.string().trim().min(1, "Mata pelajaran wajib dipilih"),
    teacherId: z.string().trim().min(1, "Guru pengajar wajib dipilih"),
    dayOfWeek: z.number().int().min(1, "Hari harus 1–7").max(7, "Hari harus 1–7"),
    startTime: z.string().trim().regex(TIME_HH_MM_REGEX, "Format jam mulai harus HH:mm"),
    endTime: z.string().trim().regex(TIME_HH_MM_REGEX, "Format jam selesai harus HH:mm"),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((data) => timeStringToMinutes(data.endTime) > timeStringToMinutes(data.startTime), {
    message: "Jam selesai harus lebih besar dari jam mulai",
    path: ["endTime"],
  });

export async function listSchedules(params: {
  search?: string;
  classId?: string;
  teacherId?: string;
  dayOfWeek?: number;
  academicYearId?: string;
  page?: number;
  pageSize?: number;
}) {
  const page =
    Number.isFinite(params.page) && (params.page ?? 1) >= 1 ? Math.floor(params.page!) : 1;
  const pageSize =
    Number.isFinite(params.pageSize) &&
    (params.pageSize ?? 10) >= 1 &&
    (params.pageSize ?? 10) <= 100
      ? Math.floor(params.pageSize!)
      : 10;

  const where: Prisma.ScheduleWhereInput = {
    ...(params.classId ? { classId: params.classId } : {}),
    ...(params.teacherId ? { teacherId: params.teacherId } : {}),
    ...(params.dayOfWeek ? { dayOfWeek: params.dayOfWeek } : {}),
    ...(params.academicYearId ? { class: { academicYearId: params.academicYearId } } : {}),
    ...(params.search
      ? {
          OR: [
            { class: { name: { contains: params.search.trim(), mode: "insensitive" } } },
            { subject: { name: { contains: params.search.trim(), mode: "insensitive" } } },
            {
              teacher: { user: { name: { contains: params.search.trim(), mode: "insensitive" } } },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.schedule.findMany({
      where,
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }, { class: { name: "asc" } }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        class: {
          select: {
            id: true,
            name: true,
            academicYear: { select: { id: true, name: true, isActive: true } },
          },
        },
        subject: { select: { id: true, name: true, code: true } },
        teacher: {
          select: {
            id: true,
            nip: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.schedule.count({ where }),
  ]);

  return {
    items,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

async function assertNoScheduleConflict(
  candidate: {
    id?: string;
    classId: string;
    teacherId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
  },
  tx: Prisma.TransactionClient
): Promise<void> {
  const targetClass = await tx.class.findUniqueOrThrow({
    where: { id: candidate.classId },
    select: { academicYearId: true },
  });

  const sameDaySchedules = await tx.schedule.findMany({
    where: {
      dayOfWeek: candidate.dayOfWeek,
      class: { academicYearId: targetClass.academicYearId },
      OR: [{ classId: candidate.classId }, { teacherId: candidate.teacherId }],
    },
    include: {
      class: { select: { name: true } },
      teacher: { include: { user: { select: { name: true } } } },
    },
  });

  const conflict = detectScheduleConflict(
    candidate,
    sameDaySchedules.map((s) => ({
      id: s.id,
      classId: s.classId,
      className: s.class.name,
      teacherId: s.teacherId,
      teacherName: s.teacher.user.name,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
    }))
  );

  if (conflict.hasConflict) {
    const dayLabel = DAY_OF_WEEK_LABELS[candidate.dayOfWeek] ?? `Hari ${candidate.dayOfWeek}`;
    if (conflict.type === "CLASS") {
      throw new Error(
        `Bentrok jadwal kelas ${conflict.conflictingSchedule.className ?? ""} pada hari ${dayLabel} jam ${conflict.conflictingSchedule.startTime}–${conflict.conflictingSchedule.endTime}.`
      );
    }
    throw new Error(
      `Bentrok jadwal guru ${conflict.conflictingSchedule.teacherName ?? ""} pada hari ${dayLabel} jam ${conflict.conflictingSchedule.startTime}–${conflict.conflictingSchedule.endTime}.`
    );
  }
}

export async function createSchedule(input: z.infer<typeof scheduleSchema>, actorId: string) {
  const parsed = scheduleSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    await assertNoScheduleConflict(parsed, tx);

    const created = await tx.schedule.create({
      data: {
        classId: parsed.classId,
        subjectId: parsed.subjectId,
        teacherId: parsed.teacherId,
        dayOfWeek: parsed.dayOfWeek,
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      },
      include: {
        class: { select: { name: true } },
        subject: { select: { name: true } },
        teacher: { include: { user: { select: { name: true } } } },
      },
    });

    await recordAuditLog(
      {
        entity: "Schedule",
        entityId: created.id,
        action: "CREATE",
        actorId,
        after: created,
        reason:
          parsed.reason ||
          `Menambah jadwal ${created.subject.name} kelas ${created.class.name} (${DAY_OF_WEEK_LABELS[created.dayOfWeek]} ${created.startTime}-${created.endTime})`,
      },
      tx
    );

    return created;
  });
}

export async function updateSchedule(
  id: string,
  input: z.infer<typeof scheduleSchema>,
  actorId: string
) {
  const parsed = scheduleSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const before = await tx.schedule.findUniqueOrThrow({ where: { id } });
    await assertNoScheduleConflict({ ...parsed, id }, tx);

    const updated = await tx.schedule.update({
      where: { id },
      data: {
        classId: parsed.classId,
        subjectId: parsed.subjectId,
        teacherId: parsed.teacherId,
        dayOfWeek: parsed.dayOfWeek,
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      },
      include: {
        class: { select: { name: true } },
        subject: { select: { name: true } },
        teacher: { include: { user: { select: { name: true } } } },
      },
    });

    await recordAuditLog(
      {
        entity: "Schedule",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason:
          parsed.reason || `Memperbarui jadwal ${updated.subject.name} kelas ${updated.class.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteSchedule(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.schedule.findUniqueOrThrow({
      where: { id },
      include: {
        _count: { select: { sessions: true } },
        class: { select: { name: true } },
        subject: { select: { name: true } },
      },
    });

    if (before._count.sessions > 0) {
      throw new Error("Jadwal yang sudah memiliki riwayat sesi absensi tidak dapat dihapus.");
    }

    await tx.schedule.delete({ where: { id } });

    await recordAuditLog(
      {
        entity: "Schedule",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus jadwal ${before.subject.name} kelas ${before.class.name}`,
      },
      tx
    );
  });
}
