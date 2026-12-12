import { describe, expect, it } from "vitest";
import { detectScheduleConflict } from "@/lib/attendance-rules/schedule-rules";
import { evaluateSessionOpenEligibility } from "@/lib/attendance-rules/session-rules";
import { timeStringToMinutes } from "@/lib/attendance-rules/time";

describe("Deteksi bentrok jadwal pelajaran", () => {
  const existing = [
    {
      id: "sch-1",
      classId: "cls-1",
      className: "X-IPA-1",
      teacherId: "tch-1",
      teacherName: "Budi Santoso",
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "08:30",
    },
  ];

  it("mendeteksi bentrok kelas pada hari dan rentang jam yang beririsan", () => {
    const result = detectScheduleConflict(
      {
        classId: "cls-1",
        teacherId: "tch-2",
        dayOfWeek: 1,
        startTime: "08:00",
        endTime: "09:30",
      },
      existing
    );

    expect(result.hasConflict).toBe(true);
    if (result.hasConflict) {
      expect(result.type).toBe("CLASS");
    }
  });

  it("mendeteksi bentrok guru meskipun berbeda kelas", () => {
    const result = detectScheduleConflict(
      {
        classId: "cls-2",
        teacherId: "tch-1",
        dayOfWeek: 1,
        startTime: "07:30",
        endTime: "09:00",
      },
      existing
    );

    expect(result.hasConflict).toBe(true);
    if (result.hasConflict) {
      expect(result.type).toBe("TEACHER");
    }
  });

  it("mengizinkan jadwal yang berurutan tepat tanpa tumpang tindih atau di hari berbeda", () => {
    const backToBack = detectScheduleConflict(
      {
        classId: "cls-1",
        teacherId: "tch-1",
        dayOfWeek: 1,
        startTime: "08:30",
        endTime: "10:00",
      },
      existing
    );
    expect(backToBack.hasConflict).toBe(false);

    const differentDay = detectScheduleConflict(
      {
        classId: "cls-1",
        teacherId: "tch-1",
        dayOfWeek: 2,
        startTime: "07:00",
        endTime: "08:30",
      },
      existing
    );
    expect(differentDay.hasConflict).toBe(false);
  });
});

describe("Aturan pembukaan sesi absensi guru", () => {
  const baseInput = {
    scheduleTeacherId: "tch-1",
    requestingTeacherId: "tch-1",
    scheduleDayOfWeek: 1,
    currentDayOfWeek: 1,
    startTime: "07:00",
    endTime: "08:30",
    currentMinutesSinceMidnight: timeStringToMinutes("07:05"),
    existingSessionStatus: null,
  } as const;

  it("mengizinkan guru pemilik membuka sesi hingga 15 menit sebelum mulai sampai sebelum selesai", () => {
    expect(
      evaluateSessionOpenEligibility({
        ...baseInput,
        currentMinutesSinceMidnight: timeStringToMinutes("06:45"),
      })
    ).toEqual({ allowed: true, action: "CREATE" });

    expect(evaluateSessionOpenEligibility(baseInput)).toEqual({
      allowed: true,
      action: "CREATE",
    });
  });

  it("menolak pembukaan sesi oleh guru lain, di hari berbeda, terlalu awal, atau lewat jam selesai", () => {
    const wrongTeacher = evaluateSessionOpenEligibility({
      ...baseInput,
      requestingTeacherId: "tch-2",
    });
    expect(wrongTeacher.allowed).toBe(false);

    const wrongDay = evaluateSessionOpenEligibility({
      ...baseInput,
      currentDayOfWeek: 2,
    });
    expect(wrongDay.allowed).toBe(false);

    const tooEarly = evaluateSessionOpenEligibility({
      ...baseInput,
      currentMinutesSinceMidnight: timeStringToMinutes("06:30"),
    });
    expect(tooEarly.allowed).toBe(false);

    const afterEnd = evaluateSessionOpenEligibility({
      ...baseInput,
      currentMinutesSinceMidnight: timeStringToMinutes("08:30"),
    });
    expect(afterEnd.allowed).toBe(false);
  });

  it("mengizinkan resume jika sesi OPEN dan menolak jika sesi tanggal tersebut sudah CLOSED", () => {
    expect(
      evaluateSessionOpenEligibility({
        ...baseInput,
        existingSessionStatus: "OPEN",
      })
    ).toEqual({ allowed: true, action: "RESUME" });

    const closed = evaluateSessionOpenEligibility({
      ...baseInput,
      existingSessionStatus: "CLOSED",
    });
    expect(closed.allowed).toBe(false);
  });
});
