import { describe, expect, it } from "vitest";
import {
  generateImportTemplate,
  parseImportFile,
  validateStudentImportRows,
  validateTeacherImportRows,
} from "@/server/services/import.service";

describe("Validasi impor massal siswa dan guru", () => {
  it("memvalidasi baris siswa dan mendeteksi duplikat NIS, duplikat DB, serta kelas tidak ditemukan", () => {
    const result = validateStudentImportRows(
      [
        {
          rowNumber: 2,
          data: {
            nis: "2026101",
            nama: "Siti Rahma",
            kelas: "X-IPA-1",
            kontakorangtua: "081234567890",
            email: "siti.rahma@contoh.sch.id",
          },
        },
        {
          rowNumber: 3,
          data: {
            nis: "2026101",
            nama: "Duplikat Dalam File",
            kelas: "X-IPA-1",
            kontakorangtua: "081234567891",
          },
        },
        {
          rowNumber: 4,
          data: {
            nis: "2026001",
            nama: "Sudah Ada di DB",
            kelas: "X-IPA-2",
            kontakorangtua: "081234567892",
          },
        },
        {
          rowNumber: 5,
          data: {
            nis: "2026102",
            nama: "Kelas Salah",
            kelas: "XII-BAHASA-9",
            kontakorangtua: "081234567893",
          },
        },
      ],
      {
        existingNisSet: new Set(["2026001"]),
        existingEmailSet: new Set(["terpakai@contoh.sch.id"]),
        classesByName: new Map([
          ["x-ipa-1", { id: "cls-1", name: "X-IPA-1" }],
          ["x-ipa-2", { id: "cls-2", name: "X-IPA-2" }],
        ]),
      }
    );

    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0]?.nis).toBe("2026101");
    expect(result.validRows[0]?.classId).toBe("cls-1");

    expect(result.errorRows).toHaveLength(3);
    expect(result.errorRows[0]?.rowNumber).toBe(3);
    expect(result.errorRows[0]?.errors[0]).toContain("duplikat");
    expect(result.errorRows[1]?.rowNumber).toBe(4);
    expect(result.errorRows[1]?.errors[0]).toContain("sudah terdaftar");
    expect(result.errorRows[2]?.rowNumber).toBe(5);
    expect(result.errorRows[2]?.errors[0]).toContain("tidak ditemukan");
  });

  it("memvalidasi baris guru dan menolak peran tidak dikenal atau NIP duplikat", () => {
    const result = validateTeacherImportRows(
      [
        {
          rowNumber: 2,
          data: {
            nip: "199101012020011001",
            nama: "Rudi Hartono, S.Pd.",
            peran: "WALI_KELAS",
            email: "rudi@sekolah.sch.id",
          },
        },
        {
          rowNumber: 3,
          data: {
            nip: "198001012005011001",
            nama: "Duplikat DB",
            peran: "GURU",
          },
        },
        {
          rowNumber: 4,
          data: {
            nip: "199202022021012001",
            nama: "Peran Salah",
            peran: "ADMIN",
          },
        },
      ],
      {
        existingNipSet: new Set(["198001012005011001"]),
        existingEmailSet: new Set(),
      }
    );

    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0]?.role).toBe("WALI_KELAS");
    expect(result.errorRows).toHaveLength(2);
    expect(result.errorRows[0]?.rowNumber).toBe(3);
    expect(result.errorRows[1]?.rowNumber).toBe(4);
  });

  it("dapat membuat template Excel dan membacanya kembali lewat parseImportFile", async () => {
    const buffer = await generateImportTemplate("students", "xlsx");
    const parsedRows = await parseImportFile(buffer, "template-siswa.xlsx");

    expect(parsedRows).toHaveLength(1);
    expect(parsedRows[0]?.data["nis"]).toBe("2026101");
    expect(parsedRows[0]?.data["kelas"]).toBe("X-IPA-1");
  });
});
