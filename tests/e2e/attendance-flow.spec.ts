import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { getSchoolLocalClock } from "../../src/lib/attendance-rules/time";

const prisma = new PrismaClient();

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

test.describe("Alur guru buka sesi QR dan siswa scan", () => {
  let createdScheduleId = "";
  let createdSessionId = "";

  test.beforeAll(async () => {
    const teacher = await prisma.teacher.findUnique({ where: { nip: "198001012005011001" } });
    const targetClass = await prisma.class.findFirst({
      where: { name: "X-IPA-1", academicYear: { isActive: true } },
    });
    const subject = await prisma.subject.findFirst();

    if (!teacher || !targetClass || !subject) {
      throw new Error("Seed data tidak lengkap untuk tes E2E.");
    }

    const clock = getSchoolLocalClock("Asia/Jakarta");
    const startMins = Math.max(0, clock.minutesSinceMidnight - 5);
    const endMins = Math.min(23 * 60 + 59, clock.minutesSinceMidnight + 45);
    const startTime = `${pad2(Math.floor(startMins / 60))}:${pad2(startMins % 60)}`;
    const endTime = `${pad2(Math.floor(endMins / 60))}:${pad2(endMins % 60)}`;

    const schedule = await prisma.schedule.create({
      data: {
        classId: targetClass.id,
        subjectId: subject.id,
        teacherId: teacher.id,
        dayOfWeek: clock.dayOfWeek,
        startTime,
        endTime,
      },
    });
    createdScheduleId = schedule.id;
  });

  test.afterAll(async () => {
    if (createdSessionId) {
      await prisma.attendance.deleteMany({ where: { sessionId: createdSessionId } });
      await prisma.attendanceSession.deleteMany({ where: { id: createdSessionId } });
    }
    if (createdScheduleId) {
      await prisma.schedule.deleteMany({ where: { id: createdScheduleId } });
    }
    await prisma.$disconnect();
  });

  test("guru membuka sesi, siswa melakukan scan via kode manual, dan daftar hadir guru terbarui", async ({
    browser,
  }) => {
    const teacherContext = await browser.newContext();
    const studentContext = await browser.newContext();
    const teacherPage = await teacherContext.newPage();
    const studentPage = await studentContext.newPage();

    try {
      // 1. Login Guru
      await teacherPage.goto("/login");
      await teacherPage.getByLabel("NIS / NIP / Email").fill("198001012005011001");
      await teacherPage.getByLabel("Kata Sandi").fill("Sekolah123!");
      await teacherPage.getByRole("button", { name: "Masuk" }).click();
      await expect(teacherPage).toHaveURL(/\/guru|\/wali-kelas/);

      // 2. Guru membuka halaman jadwal hari ini lalu membuka sesi
      await teacherPage.goto("/guru");
      await teacherPage.getByRole("button", { name: "Mulai Sesi Absen" }).first().click();
      await expect(teacherPage).toHaveURL(/\/guru\/sesi\/.+/);

      const sessionUrl = teacherPage.url();
      createdSessionId = sessionUrl.split("/guru/sesi/")[1]?.split("?")[0] ?? "";
      expect(createdSessionId.length).toBeGreaterThan(5);

      // 3. Ambil token QR aktif dari API sesi guru
      const qrResponse = await teacherPage.request.get(`/api/guru/sessions/${createdSessionId}/qr`);
      expect(qrResponse.ok()).toBeTruthy();
      const qrPayload = (await qrResponse.json()) as { token: string };
      expect(qrPayload.token.length).toBeGreaterThan(10);

      // 4. Login Siswa (X-IPA-1) di browser context terpisah
      await studentPage.goto("/login");
      await studentPage.getByLabel("NIS / NIP / Email").fill("2026001");
      await studentPage.getByLabel("Kata Sandi").fill("Sekolah123!");
      await studentPage.getByRole("button", { name: "Masuk" }).click();
      await expect(studentPage).toHaveURL(/\/siswa/);

      // 5. Siswa membuka halaman Scan dan memasukkan kode QR manual
      await studentPage.goto("/siswa/scan");
      await studentPage.getByRole("button", { name: "Kode Manual" }).click();
      await studentPage.getByLabel("Kode / Token QR").fill(qrPayload.token);
      await studentPage.getByRole("button", { name: "Kirim Absensi" }).click();

      await expect(studentPage.getByText("Absensi Berhasil!")).toBeVisible();
      await expect(studentPage.getByText("HADIR", { exact: true })).toBeVisible();

      // 6. Pastikan daftar hadir guru menampilkan siswa 2026001 berstatus HADIR
      const studentRow = teacherPage.locator("tr", { hasText: "2026001" });
      await expect(studentRow.getByText("HADIR", { exact: true })).toBeVisible({ timeout: 10_000 });
    } finally {
      await teacherContext.close();
      await studentContext.close();
    }
  });
});
