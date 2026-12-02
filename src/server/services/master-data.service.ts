import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { generateInitialPassword, hashPassword, passwordSchema } from "@/lib/auth/password";
import { recordAuditLog } from "@/server/services/audit.service";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

function normalizePagination(page = 1, pageSize = 10) {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const safeSize =
    Number.isFinite(pageSize) && pageSize >= 1 && pageSize <= 100 ? Math.floor(pageSize) : 10;
  return {
    page: safePage,
    pageSize: safeSize,
    skip: (safePage - 1) * safeSize,
    take: safeSize,
  };
}

function buildMeta(page: number, pageSize: number, total: number): PaginationMeta {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

async function syncTeacherHomeroomRole(
  tx: Prisma.TransactionClient,
  teacherId: string
): Promise<void> {
  const teacher = await tx.teacher.findUnique({
    where: { id: teacherId },
    include: { user: { select: { id: true, role: true } } },
  });
  if (!teacher) return;
  if (teacher.user.role !== Role.GURU && teacher.user.role !== Role.WALI_KELAS) return;

  const homeroomCount = await tx.class.count({
    where: { homeroomTeacherId: teacherId },
  });

  const targetRole = homeroomCount > 0 ? Role.WALI_KELAS : Role.GURU;
  if (teacher.user.role !== targetRole) {
    await tx.user.update({
      where: { id: teacher.user.id },
      data: { role: targetRole },
    });
  }
}

// ============================================================================
// Academic Years
// ============================================================================

export const academicYearSchema = z
  .object({
    name: z.string().trim().min(4, "Nama tahun ajaran wajib diisi").max(40),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    isActive: z.boolean().default(false),
    reason: z.string().trim().min(3, "Alasan perubahan wajib diisi").max(200).optional(),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: "Tanggal selesai harus lebih besar dari tanggal mulai",
    path: ["endDate"],
  });

export async function listAcademicYears(params: {
  search?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.AcademicYearWhereInput = {
    ...(params.search ? { name: { contains: params.search.trim(), mode: "insensitive" } } : {}),
    ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.academicYear.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { startDate: "desc" }],
      skip,
      take,
      include: { _count: { select: { classes: true } } },
    }),
    prisma.academicYear.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}

export async function createAcademicYear(
  input: z.infer<typeof academicYearSchema>,
  actorId: string
) {
  const parsed = academicYearSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    if (parsed.isActive) {
      await tx.academicYear.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });
    }

    const created = await tx.academicYear.create({
      data: {
        name: parsed.name,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        isActive: parsed.isActive,
      },
    });

    await recordAuditLog(
      {
        entity: "AcademicYear",
        entityId: created.id,
        action: "CREATE",
        actorId,
        after: created,
        reason: parsed.reason || `Menambah tahun ajaran ${created.name}`,
      },
      tx
    );

    return created;
  });
}

export async function updateAcademicYear(
  id: string,
  input: z.infer<typeof academicYearSchema>,
  actorId: string
) {
  const parsed = academicYearSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const before = await tx.academicYear.findUniqueOrThrow({ where: { id } });

    if (parsed.isActive) {
      await tx.academicYear.updateMany({
        where: { isActive: true, id: { not: id } },
        data: { isActive: false },
      });
    }

    const updated = await tx.academicYear.update({
      where: { id },
      data: {
        name: parsed.name,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        isActive: parsed.isActive,
      },
    });

    await recordAuditLog(
      {
        entity: "AcademicYear",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason: parsed.reason || `Memperbarui tahun ajaran ${updated.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteAcademicYear(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.academicYear.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { classes: true } } },
    });
    if (before._count.classes > 0) {
      throw new Error("Tahun ajaran yang masih memiliki kelas tidak dapat dihapus");
    }

    await tx.academicYear.delete({ where: { id } });

    await recordAuditLog(
      {
        entity: "AcademicYear",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus tahun ajaran ${before.name}`,
      },
      tx
    );
  });
}

// ============================================================================
// Subjects
// ============================================================================

export const subjectSchema = z.object({
  name: z.string().trim().min(2, "Nama mata pelajaran wajib diisi").max(100),
  code: z.string().trim().max(20).optional().or(z.literal("")),
  reason: z.string().trim().max(200).optional(),
});

export async function listSubjects(params: { search?: string; page?: number; pageSize?: number }) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.SubjectWhereInput = params.search
    ? {
        OR: [
          { name: { contains: params.search.trim(), mode: "insensitive" } },
          { code: { contains: params.search.trim(), mode: "insensitive" } },
        ],
      }
    : {};

  const [items, total] = await Promise.all([
    prisma.subject.findMany({
      where,
      orderBy: { name: "asc" },
      skip,
      take,
      include: { _count: { select: { schedules: true } } },
    }),
    prisma.subject.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}

export async function createSubject(input: z.infer<typeof subjectSchema>, actorId: string) {
  const parsed = subjectSchema.parse(input);
  const code = parsed.code ? parsed.code.toUpperCase() : null;

  return prisma.$transaction(async (tx) => {
    const created = await tx.subject.create({
      data: { name: parsed.name, code },
    });

    await recordAuditLog(
      {
        entity: "Subject",
        entityId: created.id,
        action: "CREATE",
        actorId,
        after: created,
        reason: parsed.reason || `Menambah mata pelajaran ${created.name}`,
      },
      tx
    );

    return created;
  });
}

export async function updateSubject(
  id: string,
  input: z.infer<typeof subjectSchema>,
  actorId: string
) {
  const parsed = subjectSchema.parse(input);
  const code = parsed.code ? parsed.code.toUpperCase() : null;

  return prisma.$transaction(async (tx) => {
    const before = await tx.subject.findUniqueOrThrow({ where: { id } });
    const updated = await tx.subject.update({
      where: { id },
      data: { name: parsed.name, code },
    });

    await recordAuditLog(
      {
        entity: "Subject",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason: parsed.reason || `Memperbarui mata pelajaran ${updated.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteSubject(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.subject.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { schedules: true } } },
    });
    if (before._count.schedules > 0) {
      throw new Error("Mata pelajaran yang masih digunakan di jadwal tidak dapat dihapus");
    }

    await tx.subject.delete({ where: { id } });

    await recordAuditLog(
      {
        entity: "Subject",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus mata pelajaran ${before.name}`,
      },
      tx
    );
  });
}

// ============================================================================
// Classes (with Homeroom Teacher assignment)
// ============================================================================

export const classSchema = z.object({
  name: z.string().trim().min(2, "Nama kelas wajib diisi").max(40),
  academicYearId: z.string().trim().min(1, "Tahun ajaran wajib dipilih"),
  homeroomTeacherId: z.string().trim().optional().nullable(),
  reason: z.string().trim().max(200).optional(),
});

export async function listClasses(params: {
  search?: string;
  academicYearId?: string;
  page?: number;
  pageSize?: number;
}) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.ClassWhereInput = {
    ...(params.search ? { name: { contains: params.search.trim(), mode: "insensitive" } } : {}),
    ...(params.academicYearId ? { academicYearId: params.academicYearId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.class.findMany({
      where,
      orderBy: [{ academicYear: { isActive: "desc" } }, { name: "asc" }],
      skip,
      take,
      include: {
        academicYear: { select: { id: true, name: true, isActive: true } },
        homeroomTeacher: {
          include: { user: { select: { id: true, name: true } } },
        },
        _count: { select: { students: true } },
      },
    }),
    prisma.class.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}

export async function createClass(input: z.infer<typeof classSchema>, actorId: string) {
  const parsed = classSchema.parse(input);
  const homeroomTeacherId = parsed.homeroomTeacherId || null;

  return prisma.$transaction(async (tx) => {
    const created = await tx.class.create({
      data: {
        name: parsed.name,
        academicYearId: parsed.academicYearId,
        homeroomTeacherId,
      },
    });

    if (homeroomTeacherId) {
      await syncTeacherHomeroomRole(tx, homeroomTeacherId);
    }

    await recordAuditLog(
      {
        entity: "Class",
        entityId: created.id,
        action: "CREATE",
        actorId,
        after: created,
        reason: parsed.reason || `Menambah kelas ${created.name}`,
      },
      tx
    );

    return created;
  });
}

export async function updateClass(id: string, input: z.infer<typeof classSchema>, actorId: string) {
  const parsed = classSchema.parse(input);
  const homeroomTeacherId = parsed.homeroomTeacherId || null;

  return prisma.$transaction(async (tx) => {
    const before = await tx.class.findUniqueOrThrow({ where: { id } });
    const updated = await tx.class.update({
      where: { id },
      data: {
        name: parsed.name,
        academicYearId: parsed.academicYearId,
        homeroomTeacherId,
      },
    });

    if (before.homeroomTeacherId && before.homeroomTeacherId !== homeroomTeacherId) {
      await syncTeacherHomeroomRole(tx, before.homeroomTeacherId);
    }
    if (homeroomTeacherId) {
      await syncTeacherHomeroomRole(tx, homeroomTeacherId);
    }

    await recordAuditLog(
      {
        entity: "Class",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason: parsed.reason || `Memperbarui kelas ${updated.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteClass(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.class.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { students: true, schedules: true } } },
    });
    if (before._count.students > 0 || before._count.schedules > 0) {
      throw new Error("Kelas yang masih memiliki siswa atau jadwal tidak dapat dihapus");
    }

    await tx.class.delete({ where: { id } });

    if (before.homeroomTeacherId) {
      await syncTeacherHomeroomRole(tx, before.homeroomTeacherId);
    }

    await recordAuditLog(
      {
        entity: "Class",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus kelas ${before.name}`,
      },
      tx
    );
  });
}

// ============================================================================
// Teachers
// ============================================================================

export const teacherCreateSchema = z.object({
  nip: z.string().trim().min(5, "NIP minimal 5 karakter").max(30),
  name: z.string().trim().min(2, "Nama guru wajib diisi").max(120),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
  role: z.enum(["GURU", "WALI_KELAS"]).default("GURU"),
  password: passwordSchema.optional().or(z.literal("")),
  isActive: z.boolean().default(true),
  reason: z.string().trim().max(200).optional(),
});

export const teacherUpdateSchema = teacherCreateSchema.omit({ password: true }).extend({
  password: passwordSchema.optional().or(z.literal("")),
});

export async function listTeachers(params: {
  search?: string;
  role?: "GURU" | "WALI_KELAS";
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.TeacherWhereInput = {
    ...(params.search
      ? {
          OR: [
            { nip: { contains: params.search.trim(), mode: "insensitive" } },
            { user: { name: { contains: params.search.trim(), mode: "insensitive" } } },
            { user: { email: { contains: params.search.trim(), mode: "insensitive" } } },
          ],
        }
      : {}),
    ...(params.role || params.isActive !== undefined
      ? {
          user: {
            ...(params.role ? { role: params.role } : {}),
            ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.teacher.findMany({
      where,
      orderBy: { user: { name: "asc" } },
      skip,
      take,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            identifier: true,
            email: true,
            role: true,
            isActive: true,
            mustChangePassword: true,
            activeSessionId: true,
          },
        },
        homeroomClasses: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.teacher.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}

export async function createTeacher(input: z.infer<typeof teacherCreateSchema>, actorId: string) {
  const parsed = teacherCreateSchema.parse(input);
  const initialPassword = parsed.password || generateInitialPassword();
  const passwordHash = await hashPassword(initialPassword);
  const email = parsed.email ? parsed.email.toLowerCase() : null;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        role: parsed.role === "WALI_KELAS" ? Role.WALI_KELAS : Role.GURU,
        identifier: parsed.nip,
        email,
        name: parsed.name,
        passwordHash,
        isActive: parsed.isActive,
        mustChangePassword: !parsed.password,
      },
    });

    const teacher = await tx.teacher.create({
      data: {
        userId: user.id,
        nip: parsed.nip,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            identifier: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
      },
    });

    await recordAuditLog(
      {
        entity: "Teacher",
        entityId: teacher.id,
        action: "CREATE",
        actorId,
        after: teacher,
        reason: parsed.reason || `Menambah guru ${parsed.name} (${parsed.nip})`,
      },
      tx
    );

    return teacher;
  });

  return {
    teacher: created,
    initialPassword: parsed.password ? null : initialPassword,
  };
}

export async function updateTeacher(
  id: string,
  input: z.infer<typeof teacherUpdateSchema>,
  actorId: string
) {
  const parsed = teacherUpdateSchema.parse(input);
  const email = parsed.email ? parsed.email.toLowerCase() : null;
  const passwordHash = parsed.password ? await hashPassword(parsed.password) : undefined;

  return prisma.$transaction(async (tx) => {
    const before = await tx.teacher.findUniqueOrThrow({
      where: { id },
      include: { user: true },
    });

    await tx.user.update({
      where: { id: before.userId },
      data: {
        name: parsed.name,
        identifier: parsed.nip,
        email,
        role: parsed.role === "WALI_KELAS" ? Role.WALI_KELAS : Role.GURU,
        isActive: parsed.isActive,
        ...(passwordHash ? { passwordHash, activeSessionId: null } : {}),
      },
    });

    const updated = await tx.teacher.update({
      where: { id },
      data: { nip: parsed.nip },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            identifier: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
      },
    });

    await recordAuditLog(
      {
        entity: "Teacher",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason: parsed.reason || `Memperbarui data guru ${updated.user.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteTeacher(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.teacher.findUniqueOrThrow({
      where: { id },
      include: {
        user: true,
        _count: { select: { schedules: true, homeroomClasses: true } },
      },
    });

    if (before._count.schedules > 0 || before._count.homeroomClasses > 0) {
      throw new Error("Guru yang masih memegang kelas atau jadwal tidak dapat dihapus");
    }

    await tx.user.delete({ where: { id: before.userId } });

    await recordAuditLog(
      {
        entity: "Teacher",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus data guru ${before.user.name}`,
      },
      tx
    );
  });
}

// ============================================================================
// Students
// ============================================================================

export const studentCreateSchema = z.object({
  nis: z.string().trim().min(4, "NIS minimal 4 karakter").max(30),
  name: z.string().trim().min(2, "Nama siswa wajib diisi").max(120),
  classId: z.string().trim().min(1, "Kelas wajib dipilih"),
  parentContact: z.string().trim().min(6, "Kontak orang tua minimal 6 karakter").max(30),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
  password: passwordSchema.optional().or(z.literal("")),
  isActive: z.boolean().default(true),
  reason: z.string().trim().max(200).optional(),
});

export const studentUpdateSchema = studentCreateSchema.omit({ password: true }).extend({
  password: passwordSchema.optional().or(z.literal("")),
});

export async function listStudents(params: {
  search?: string;
  classId?: string;
  academicYearId?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.StudentWhereInput = {
    ...(params.search
      ? {
          OR: [
            { nis: { contains: params.search.trim(), mode: "insensitive" } },
            { user: { name: { contains: params.search.trim(), mode: "insensitive" } } },
            { parentContact: { contains: params.search.trim(), mode: "insensitive" } },
          ],
        }
      : {}),
    ...(params.classId ? { classId: params.classId } : {}),
    ...(params.academicYearId ? { class: { academicYearId: params.academicYearId } } : {}),
    ...(params.isActive !== undefined ? { user: { isActive: params.isActive } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.student.findMany({
      where,
      orderBy: [{ class: { name: "asc" } }, { user: { name: "asc" } }],
      skip,
      take,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            identifier: true,
            email: true,
            isActive: true,
            mustChangePassword: true,
            activeSessionId: true,
          },
        },
        class: {
          select: {
            id: true,
            name: true,
            academicYear: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.student.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}

export async function createStudent(input: z.infer<typeof studentCreateSchema>, actorId: string) {
  const parsed = studentCreateSchema.parse(input);
  const initialPassword = parsed.password || generateInitialPassword();
  const passwordHash = await hashPassword(initialPassword);
  const email = parsed.email ? parsed.email.toLowerCase() : null;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        role: Role.SISWA,
        identifier: parsed.nis,
        email,
        name: parsed.name,
        passwordHash,
        isActive: parsed.isActive,
        mustChangePassword: !parsed.password,
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        nis: parsed.nis,
        classId: parsed.classId,
        parentContact: parsed.parentContact,
      },
      include: {
        user: { select: { id: true, name: true, identifier: true, email: true, isActive: true } },
        class: { select: { id: true, name: true } },
      },
    });

    await recordAuditLog(
      {
        entity: "Student",
        entityId: student.id,
        action: "CREATE",
        actorId,
        after: student,
        reason: parsed.reason || `Menambah siswa ${parsed.name} (${parsed.nis})`,
      },
      tx
    );

    return student;
  });

  return {
    student: created,
    initialPassword: parsed.password ? null : initialPassword,
  };
}

export async function updateStudent(
  id: string,
  input: z.infer<typeof studentUpdateSchema>,
  actorId: string
) {
  const parsed = studentUpdateSchema.parse(input);
  const email = parsed.email ? parsed.email.toLowerCase() : null;
  const passwordHash = parsed.password ? await hashPassword(parsed.password) : undefined;

  return prisma.$transaction(async (tx) => {
    const before = await tx.student.findUniqueOrThrow({
      where: { id },
      include: { user: true },
    });

    await tx.user.update({
      where: { id: before.userId },
      data: {
        name: parsed.name,
        identifier: parsed.nis,
        email,
        isActive: parsed.isActive,
        ...(passwordHash ? { passwordHash, activeSessionId: null } : {}),
      },
    });

    const updated = await tx.student.update({
      where: { id },
      data: {
        nis: parsed.nis,
        classId: parsed.classId,
        parentContact: parsed.parentContact,
      },
      include: {
        user: { select: { id: true, name: true, identifier: true, email: true, isActive: true } },
        class: { select: { id: true, name: true } },
      },
    });

    await recordAuditLog(
      {
        entity: "Student",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason: parsed.reason || `Memperbarui data siswa ${updated.user.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteStudent(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.student.findUniqueOrThrow({
      where: { id },
      include: {
        user: true,
        _count: { select: { attendances: true, leaveRequests: true } },
      },
    });

    if (before._count.attendances > 0 || before._count.leaveRequests > 0) {
      throw new Error(
        "Siswa yang sudah memiliki riwayat absensi atau izin sebaiknya dinonaktifkan, bukan dihapus"
      );
    }

    await tx.user.delete({ where: { id: before.userId } });

    await recordAuditLog(
      {
        entity: "Student",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus siswa ${before.user.name}`,
      },
      tx
    );
  });
}

// ============================================================================
// Parents & ParentStudent Relations
// ============================================================================

export const parentSchema = z.object({
  name: z.string().trim().min(2, "Nama orang tua wajib diisi").max(120),
  email: z.string().trim().email("Email orang tua wajib valid"),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  password: passwordSchema.optional().or(z.literal("")),
  isActive: z.boolean().default(true),
  studentLinks: z
    .array(
      z.object({
        studentId: z.string().min(1),
        relationship: z.string().trim().min(2).max(40).default("ORANG_TUA"),
      })
    )
    .default([]),
  reason: z.string().trim().max(200).optional(),
});

export async function listParents(params: {
  search?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.ParentWhereInput = {
    ...(params.search
      ? {
          OR: [
            { email: { contains: params.search.trim(), mode: "insensitive" } },
            { phone: { contains: params.search.trim(), mode: "insensitive" } },
            { user: { name: { contains: params.search.trim(), mode: "insensitive" } } },
          ],
        }
      : {}),
    ...(params.isActive !== undefined ? { user: { isActive: params.isActive } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.parent.findMany({
      where,
      orderBy: { user: { name: "asc" } },
      skip,
      take,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            identifier: true,
            email: true,
            isActive: true,
            activeSessionId: true,
          },
        },
        students: {
          include: {
            student: {
              select: {
                id: true,
                nis: true,
                user: { select: { name: true } },
                class: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.parent.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}

export async function createParent(input: z.infer<typeof parentSchema>, actorId: string) {
  const parsed = parentSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const initialPassword = parsed.password || generateInitialPassword();
  const passwordHash = await hashPassword(initialPassword);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        role: Role.ORANG_TUA,
        identifier: email,
        email,
        name: parsed.name,
        passwordHash,
        isActive: parsed.isActive,
        mustChangePassword: !parsed.password,
      },
    });

    const parent = await tx.parent.create({
      data: {
        userId: user.id,
        email,
        phone: parsed.phone || null,
        students: {
          create: parsed.studentLinks.map((link) => ({
            studentId: link.studentId,
            relationship: link.relationship,
          })),
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        students: true,
      },
    });

    await recordAuditLog(
      {
        entity: "Parent",
        entityId: parent.id,
        action: "CREATE",
        actorId,
        after: parent,
        reason: parsed.reason || `Menambah orang tua ${parsed.name}`,
      },
      tx
    );

    return parent;
  });

  return {
    parent: created,
    initialPassword: parsed.password ? null : initialPassword,
  };
}

export async function updateParent(
  id: string,
  input: z.infer<typeof parentSchema>,
  actorId: string
) {
  const parsed = parentSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const passwordHash = parsed.password ? await hashPassword(parsed.password) : undefined;

  return prisma.$transaction(async (tx) => {
    const before = await tx.parent.findUniqueOrThrow({
      where: { id },
      include: { user: true, students: true },
    });

    await tx.user.update({
      where: { id: before.userId },
      data: {
        name: parsed.name,
        identifier: email,
        email,
        isActive: parsed.isActive,
        ...(passwordHash ? { passwordHash, activeSessionId: null } : {}),
      },
    });

    await tx.parentStudent.deleteMany({ where: { parentId: id } });

    const updated = await tx.parent.update({
      where: { id },
      data: {
        email,
        phone: parsed.phone || null,
        students: {
          create: parsed.studentLinks.map((link) => ({
            studentId: link.studentId,
            relationship: link.relationship,
          })),
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        students: true,
      },
    });

    await recordAuditLog(
      {
        entity: "Parent",
        entityId: id,
        action: "UPDATE",
        actorId,
        before,
        after: updated,
        reason: parsed.reason || `Memperbarui data orang tua ${parsed.name}`,
      },
      tx
    );

    return updated;
  });
}

export async function deleteParent(id: string, actorId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.parent.findUniqueOrThrow({
      where: { id },
      include: { user: true, students: true },
    });

    await tx.user.delete({ where: { id: before.userId } });

    await recordAuditLog(
      {
        entity: "Parent",
        entityId: id,
        action: "DELETE",
        actorId,
        before,
        reason: reason || `Menghapus data orang tua ${before.user.name}`,
      },
      tx
    );
  });
}

// ============================================================================
// Device Session Revocation & Audit Logs
// ============================================================================

export async function revokeUserActiveSession(
  targetUserId: string,
  actorId: string,
  reason = "Pencabutan sesi perangkat oleh Admin"
) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({
      where: { id: targetUserId },
      select: { id: true, name: true, identifier: true, activeDeviceId: true },
    });

    await tx.user.update({
      where: { id: targetUserId },
      data: { activeSessionId: null, activeDeviceId: null },
    });

    await recordAuditLog(
      {
        entity: "User",
        entityId: targetUserId,
        action: "REVOKE_SESSION",
        actorId,
        before,
        after: { activeSessionRevoked: true },
        reason,
      },
      tx
    );
  });
}

export async function listAuditLogs(params: {
  entity?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}) {
  const { page, pageSize, skip, take } = normalizePagination(params.page, params.pageSize);
  const where: Prisma.AuditLogWhereInput = {
    ...(params.entity ? { entity: params.entity } : {}),
    ...(params.search
      ? {
          OR: [
            { reason: { contains: params.search.trim(), mode: "insensitive" } },
            { entity: { contains: params.search.trim(), mode: "insensitive" } },
            { actor: { name: { contains: params.search.trim(), mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: {
        actor: { select: { id: true, name: true, role: true } },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { items, meta: buildMeta(page, pageSize, total) };
}
