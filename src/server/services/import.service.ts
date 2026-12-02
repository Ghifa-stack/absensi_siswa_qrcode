import { Readable } from "stream";
import ExcelJS from "exceljs";
import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { generateInitialPassword, hashPassword } from "@/lib/auth/password";
import { recordAuditLog } from "@/server/services/audit.service";

export interface RawImportRow {
  rowNumber: number;
  data: Record<string, string>;
}

export interface ImportRowError {
  rowNumber: number;
  identifier: string;
  errors: string[];
}

export interface ValidStudentImportRow {
  rowNumber: number;
  nis: string;
  name: string;
  classId: string;
  className: string;
  parentContact: string;
  email: string | null;
}

export interface ValidTeacherImportRow {
  rowNumber: number;
  nip: string;
  name: string;
  role: "GURU" | "WALI_KELAS";
  email: string | null;
}

export interface StudentImportValidationContext {
  existingNisSet: Set<string>;
  existingEmailSet: Set<string>;
  classesByName: Map<string, { id: string; name: string }>;
}

export interface TeacherImportValidationContext {
  existingNipSet: Set<string>;
  existingEmailSet: Set<string>;
}

const studentRowSchema = z.object({
  nis: z
    .string()
    .trim()
    .min(4, "NIS minimal 4 karakter")
    .max(30, "NIS maksimal 30 karakter")
    .regex(/^[A-Za-z0-9_-]+$/, "NIS hanya boleh huruf, angka, tanda hubung, atau garis bawah"),
  name: z.string().trim().min(2, "Nama siswa minimal 2 karakter").max(120),
  className: z.string().trim().min(1, "Nama kelas wajib diisi"),
  parentContact: z
    .string()
    .trim()
    .min(6, "Kontak orang tua minimal 6 karakter")
    .max(30, "Kontak orang tua maksimal 30 karakter"),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
});

const teacherRowSchema = z.object({
  nip: z
    .string()
    .trim()
    .min(5, "NIP minimal 5 karakter")
    .max(30, "NIP maksimal 30 karakter")
    .regex(/^[A-Za-z0-9_-]+$/, "NIP hanya boleh huruf, angka, tanda hubung, atau garis bawah"),
  name: z.string().trim().min(2, "Nama guru minimal 2 karakter").max(120),
  role: z.enum(["GURU", "WALI_KELAS"]).default("GURU"),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
});

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function cellValueToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value).trim();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return value.text.trim();
  }
  if (typeof value === "object" && "result" in value && value.result !== undefined) {
    return String(value.result).trim();
  }
  return String(value).trim();
}

/** Parse an uploaded .xlsx or .csv buffer into normalized row records with 1-based row numbers. */
export async function parseImportFile(buffer: Buffer, fileName: string): Promise<RawImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  const lower = fileName.toLowerCase();

  let worksheet: ExcelJS.Worksheet | undefined;
  if (lower.endsWith(".csv")) {
    const stream = Readable.from(buffer);
    worksheet = await workbook.csv.read(stream);
  } else if (lower.endsWith(".xlsx")) {
    const arrayBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength
    ) as ArrayBuffer;
    await workbook.xlsx.load(arrayBuffer);
    worksheet = workbook.worksheets[0];
  } else {
    throw new Error("Format berkas harus .xlsx atau .csv");
  }

  if (!worksheet) {
    return [];
  }

  const headerRow = worksheet.getRow(1);
  const headers = new Map<number, string>();
  headerRow.eachCell((cell, colNumber) => {
    const normalized = normalizeHeader(cellValueToString(cell.value));
    if (normalized) {
      headers.set(colNumber, normalized);
    }
  });

  const rows: RawImportRow[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    let hasAnyValue = false;

    headers.forEach((headerKey, colNumber) => {
      const val = cellValueToString(row.getCell(colNumber).value);
      if (val !== "") {
        hasAnyValue = true;
      }
      record[headerKey] = val;
    });

    if (hasAnyValue) {
      rows.push({ rowNumber, data: record });
    }
  });

  return rows;
}

/** Validate parsed student import rows against schema rules and existing database state. */
export function validateStudentImportRows(
  rows: RawImportRow[],
  context: StudentImportValidationContext
): {
  validRows: ValidStudentImportRow[];
  errorRows: ImportRowError[];
} {
  const validRows: ValidStudentImportRow[] = [];
  const errorRows: ImportRowError[] = [];
  const seenNis = new Set<string>();
  const seenEmails = new Set<string>();

  for (const row of rows) {
    const d = row.data;
    const rawNis = d["nis"] ?? "";
    const rawName = d["nama"] ?? d["name"] ?? d["namasiswa"] ?? "";
    const rawClass = d["kelas"] ?? d["classname"] ?? d["namakelas"] ?? "";
    const rawParentContact = d["kontakorangtua"] ?? d["parentcontact"] ?? d["nohp"] ?? "";
    const rawEmail = d["email"] ?? "";

    const rowErrors: string[] = [];
    const parsed = studentRowSchema.safeParse({
      nis: rawNis,
      name: rawName,
      className: rawClass,
      parentContact: rawParentContact,
      email: rawEmail,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        rowErrors.push(issue.message);
      }
    }

    const nis = rawNis.trim();
    if (nis) {
      if (seenNis.has(nis)) {
        rowErrors.push(`NIS ${nis} duplikat di dalam berkas`);
      }
      if (context.existingNisSet.has(nis)) {
        rowErrors.push(`NIS ${nis} sudah terdaftar di sistem`);
      }
      seenNis.add(nis);
    }

    const email = rawEmail.trim().toLowerCase();
    if (email) {
      if (seenEmails.has(email)) {
        rowErrors.push(`Email ${email} duplikat di dalam berkas`);
      }
      if (context.existingEmailSet.has(email)) {
        rowErrors.push(`Email ${email} sudah digunakan akun lain`);
      }
      seenEmails.add(email);
    }

    const matchedClass = context.classesByName.get(rawClass.trim().toLowerCase());
    if (rawClass.trim() && !matchedClass) {
      rowErrors.push(`Kelas "${rawClass.trim()}" tidak ditemukan pada tahun ajaran aktif`);
    }

    if (rowErrors.length > 0 || !parsed.success || !matchedClass) {
      errorRows.push({
        rowNumber: row.rowNumber,
        identifier: nis || `(baris ${row.rowNumber})`,
        errors: rowErrors.length > 0 ? rowErrors : ["Data baris tidak valid"],
      });
      continue;
    }

    validRows.push({
      rowNumber: row.rowNumber,
      nis: parsed.data.nis,
      name: parsed.data.name,
      classId: matchedClass.id,
      className: matchedClass.name,
      parentContact: parsed.data.parentContact,
      email: email || null,
    });
  }

  return { validRows, errorRows };
}

/** Validate parsed teacher import rows against schema rules and existing database state. */
export function validateTeacherImportRows(
  rows: RawImportRow[],
  context: TeacherImportValidationContext
): {
  validRows: ValidTeacherImportRow[];
  errorRows: ImportRowError[];
} {
  const validRows: ValidTeacherImportRow[] = [];
  const errorRows: ImportRowError[] = [];
  const seenNip = new Set<string>();
  const seenEmails = new Set<string>();

  for (const row of rows) {
    const d = row.data;
    const rawNip = d["nip"] ?? "";
    const rawName = d["nama"] ?? d["name"] ?? d["namaguru"] ?? "";
    const rawRole = (d["peran"] ?? d["role"] ?? "GURU").trim().toUpperCase();
    const rawEmail = d["email"] ?? "";

    const rowErrors: string[] = [];
    const parsed = teacherRowSchema.safeParse({
      nip: rawNip,
      name: rawName,
      role: rawRole || "GURU",
      email: rawEmail,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        rowErrors.push(issue.message);
      }
    }

    const nip = rawNip.trim();
    if (nip) {
      if (seenNip.has(nip)) {
        rowErrors.push(`NIP ${nip} duplikat di dalam berkas`);
      }
      if (context.existingNipSet.has(nip)) {
        rowErrors.push(`NIP ${nip} sudah terdaftar di sistem`);
      }
      seenNip.add(nip);
    }

    const email = rawEmail.trim().toLowerCase();
    if (email) {
      if (seenEmails.has(email)) {
        rowErrors.push(`Email ${email} duplikat di dalam berkas`);
      }
      if (context.existingEmailSet.has(email)) {
        rowErrors.push(`Email ${email} sudah digunakan akun lain`);
      }
      seenEmails.add(email);
    }

    if (rowErrors.length > 0 || !parsed.success) {
      errorRows.push({
        rowNumber: row.rowNumber,
        identifier: nip || `(baris ${row.rowNumber})`,
        errors: rowErrors.length > 0 ? rowErrors : ["Data baris tidak valid"],
      });
      continue;
    }

    validRows.push({
      rowNumber: row.rowNumber,
      nip: parsed.data.nip,
      name: parsed.data.name,
      role: parsed.data.role,
      email: email || null,
    });
  }

  return { validRows, errorRows };
}

/** Build context from database and preview student import validation. */
export async function previewStudentImport(buffer: Buffer, fileName: string) {
  const rows = await parseImportFile(buffer, fileName);

  const [students, usersWithEmail, classes] = await Promise.all([
    prisma.student.findMany({ select: { nis: true } }),
    prisma.user.findMany({
      where: { email: { not: null } },
      select: { email: true },
    }),
    prisma.class.findMany({
      where: { academicYear: { isActive: true } },
      select: { id: true, name: true },
    }),
  ]);

  const context: StudentImportValidationContext = {
    existingNisSet: new Set(students.map((s) => s.nis)),
    existingEmailSet: new Set(
      usersWithEmail.map((u) => u.email?.toLowerCase()).filter((e): e is string => Boolean(e))
    ),
    classesByName: new Map(classes.map((c) => [c.name.trim().toLowerCase(), c])),
  };

  return {
    totalRows: rows.length,
    ...validateStudentImportRows(rows, context),
  };
}

/** Build context from database and preview teacher import validation. */
export async function previewTeacherImport(buffer: Buffer, fileName: string) {
  const rows = await parseImportFile(buffer, fileName);

  const [teachers, usersWithEmail] = await Promise.all([
    prisma.teacher.findMany({ select: { nip: true } }),
    prisma.user.findMany({
      where: { email: { not: null } },
      select: { email: true },
    }),
  ]);

  const context: TeacherImportValidationContext = {
    existingNipSet: new Set(teachers.map((t) => t.nip)),
    existingEmailSet: new Set(
      usersWithEmail.map((u) => u.email?.toLowerCase()).filter((e): e is string => Boolean(e))
    ),
  };

  return {
    totalRows: rows.length,
    ...validateTeacherImportRows(rows, context),
  };
}

/** Execute validated student import in a transaction and return one-time initial passwords. */
export async function commitStudentImport(
  buffer: Buffer,
  fileName: string,
  actorId: string
): Promise<{
  imported: Array<{ nis: string; name: string; className: string; initialPassword: string }>;
  errorRows: ImportRowError[];
}> {
  const preview = await previewStudentImport(buffer, fileName);
  if (preview.validRows.length === 0) {
    return { imported: [], errorRows: preview.errorRows };
  }

  const prepared = await Promise.all(
    preview.validRows.map(async (row) => {
      const initialPassword = generateInitialPassword();
      const passwordHash = await hashPassword(initialPassword);
      return { ...row, initialPassword, passwordHash };
    })
  );

  await prisma.$transaction(async (tx) => {
    for (const row of prepared) {
      const user = await tx.user.create({
        data: {
          role: Role.SISWA,
          identifier: row.nis,
          email: row.email,
          name: row.name,
          passwordHash: row.passwordHash,
          isActive: true,
          mustChangePassword: true,
        },
      });

      await tx.student.create({
        data: {
          userId: user.id,
          nis: row.nis,
          classId: row.classId,
          parentContact: row.parentContact,
        },
      });
    }

    await recordAuditLog(
      {
        entity: "Student",
        entityId: "BULK_IMPORT",
        action: "IMPORT",
        actorId,
        after: {
          count: prepared.length,
          nisList: prepared.map((item) => item.nis),
        },
        reason: `Impor massal ${prepared.length} siswa dari ${fileName}`,
      },
      tx
    );
  });

  return {
    imported: prepared.map((row) => ({
      nis: row.nis,
      name: row.name,
      className: row.className,
      initialPassword: row.initialPassword,
    })),
    errorRows: preview.errorRows,
  };
}

/** Execute validated teacher import in a transaction and return one-time initial passwords. */
export async function commitTeacherImport(
  buffer: Buffer,
  fileName: string,
  actorId: string
): Promise<{
  imported: Array<{ nip: string; name: string; role: string; initialPassword: string }>;
  errorRows: ImportRowError[];
}> {
  const preview = await previewTeacherImport(buffer, fileName);
  if (preview.validRows.length === 0) {
    return { imported: [], errorRows: preview.errorRows };
  }

  const prepared = await Promise.all(
    preview.validRows.map(async (row) => {
      const initialPassword = generateInitialPassword();
      const passwordHash = await hashPassword(initialPassword);
      return { ...row, initialPassword, passwordHash };
    })
  );

  await prisma.$transaction(async (tx) => {
    for (const row of prepared) {
      const user = await tx.user.create({
        data: {
          role: row.role === "WALI_KELAS" ? Role.WALI_KELAS : Role.GURU,
          identifier: row.nip,
          email: row.email,
          name: row.name,
          passwordHash: row.passwordHash,
          isActive: true,
          mustChangePassword: true,
        },
      });

      await tx.teacher.create({
        data: {
          userId: user.id,
          nip: row.nip,
        },
      });
    }

    await recordAuditLog(
      {
        entity: "Teacher",
        entityId: "BULK_IMPORT",
        action: "IMPORT",
        actorId,
        after: {
          count: prepared.length,
          nipList: prepared.map((item) => item.nip),
        },
        reason: `Impor massal ${prepared.length} guru dari ${fileName}`,
      },
      tx
    );
  });

  return {
    imported: prepared.map((row) => ({
      nip: row.nip,
      name: row.name,
      role: row.role,
      initialPassword: row.initialPassword,
    })),
    errorRows: preview.errorRows,
  };
}

/** Generate downloadable Excel (.xlsx) or CSV template buffer for students or teachers. */
export async function generateImportTemplate(
  target: "students" | "teachers",
  format: "xlsx" | "csv"
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(target === "students" ? "Template Siswa" : "Template Guru");

  if (target === "students") {
    sheet.columns = [
      { header: "nis", key: "nis", width: 18 },
      { header: "nama", key: "nama", width: 28 },
      { header: "kelas", key: "kelas", width: 16 },
      { header: "kontak_orang_tua", key: "kontak_orang_tua", width: 20 },
      { header: "email", key: "email", width: 28 },
    ];
    sheet.addRow({
      nis: "2026101",
      nama: "Contoh Siswa Pertama",
      kelas: "X-IPA-1",
      kontak_orang_tua: "081234567890",
      email: "siswa101@contoh.sch.id",
    });
  } else {
    sheet.columns = [
      { header: "nip", key: "nip", width: 22 },
      { header: "nama", key: "nama", width: 28 },
      { header: "peran", key: "peran", width: 16 },
      { header: "email", key: "email", width: 28 },
    ];
    sheet.addRow({
      nip: "199001012015011001",
      nama: "Contoh Guru Pertama, S.Pd.",
      peran: "GURU",
      email: "guru1@contoh.sch.id",
    });
  }

  if (format === "csv") {
    const csvBuffer = await workbook.csv.writeBuffer();
    return Buffer.from(csvBuffer);
  }

  const xlsxBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(xlsxBuffer);
}
