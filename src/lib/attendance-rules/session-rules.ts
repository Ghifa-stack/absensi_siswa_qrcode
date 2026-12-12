import { timeStringToMinutes } from "@/lib/attendance-rules/time";

export const SESSION_OPEN_EARLY_MINUTES = 15;

export interface SessionEligibilityInput {
  scheduleTeacherId: string;
  requestingTeacherId: string;
  scheduleDayOfWeek: number;
  currentDayOfWeek: number;
  startTime: string;
  endTime: string;
  currentMinutesSinceMidnight: number;
  existingSessionStatus?: "OPEN" | "CLOSED" | null;
  earlyOpenMinutes?: number;
}

export type SessionEligibilityResult =
  { allowed: true; action: "CREATE" | "RESUME" } | { allowed: false; reason: string };

/** Evaluate whether a teacher may open or resume an attendance session for a schedule. */
export function evaluateSessionOpenEligibility(
  input: SessionEligibilityInput
): SessionEligibilityResult {
  if (input.scheduleTeacherId !== input.requestingTeacherId) {
    return {
      allowed: false,
      reason: "Anda tidak berhak membuka sesi untuk jadwal guru lain.",
    };
  }

  if (input.existingSessionStatus === "OPEN") {
    return { allowed: true, action: "RESUME" };
  }

  if (input.existingSessionStatus === "CLOSED") {
    return {
      allowed: false,
      reason: "Sesi absensi untuk jadwal ini hari ini sudah ditutup dan tidak dapat dibuka ulang.",
    };
  }

  if (input.scheduleDayOfWeek !== input.currentDayOfWeek) {
    return {
      allowed: false,
      reason: "Sesi hanya dapat dibuka pada hari sesuai jadwal pelajaran.",
    };
  }

  const earlyMinutes = input.earlyOpenMinutes ?? SESSION_OPEN_EARLY_MINUTES;
  const startMins = timeStringToMinutes(input.startTime);
  const endMins = timeStringToMinutes(input.endTime);
  const earliestAllowed = startMins - earlyMinutes;

  if (input.currentMinutesSinceMidnight < earliestAllowed) {
    return {
      allowed: false,
      reason: `Sesi baru dapat dibuka maksimal ${earlyMinutes} menit sebelum jam mulai (${input.startTime}).`,
    };
  }

  if (input.currentMinutesSinceMidnight >= endMins) {
    return {
      allowed: false,
      reason: `Waktu pelajaran telah berakhir (${input.endTime}). Sesi tidak dapat dibuka.`,
    };
  }

  return { allowed: true, action: "CREATE" };
}
