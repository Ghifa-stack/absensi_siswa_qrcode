import { timeStringToMinutes } from "@/lib/attendance-rules/time";

export interface ScheduleSlot {
  id: string;
  classId: string;
  className?: string;
  teacherId: string;
  teacherName?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export type ScheduleConflictResult =
  | { hasConflict: false }
  | {
      hasConflict: true;
      type: "CLASS" | "TEACHER";
      conflictingSchedule: ScheduleSlot;
      message: string;
    };

/** Check whether two [start, end) time intervals overlap. */
export function doTimeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const aStart = timeStringToMinutes(startA);
  const aEnd = timeStringToMinutes(endA);
  const bStart = timeStringToMinutes(startB);
  const bEnd = timeStringToMinutes(endB);

  return aStart < bEnd && bStart < aEnd;
}

/** Detect class or teacher timetable conflicts among existing schedules on the same day. */
export function detectScheduleConflict(
  candidate: Omit<ScheduleSlot, "id"> & { id?: string },
  existingSchedules: readonly ScheduleSlot[]
): ScheduleConflictResult {
  const startMins = timeStringToMinutes(candidate.startTime);
  const endMins = timeStringToMinutes(candidate.endTime);

  if (endMins <= startMins) {
    throw new Error("Jam selesai harus lebih besar dari jam mulai");
  }

  for (const existing of existingSchedules) {
    if (candidate.id && existing.id === candidate.id) {
      continue;
    }
    if (existing.dayOfWeek !== candidate.dayOfWeek) {
      continue;
    }
    if (
      !doTimeRangesOverlap(
        candidate.startTime,
        candidate.endTime,
        existing.startTime,
        existing.endTime
      )
    ) {
      continue;
    }

    if (existing.classId === candidate.classId) {
      return {
        hasConflict: true,
        type: "CLASS",
        conflictingSchedule: existing,
        message: `Bentrok jadwal kelas pada ${existing.startTime}–${existing.endTime}`,
      };
    }

    if (existing.teacherId === candidate.teacherId) {
      return {
        hasConflict: true,
        type: "TEACHER",
        conflictingSchedule: existing,
        message: `Bentrok jadwal guru pada ${existing.startTime}–${existing.endTime}`,
      };
    }
  }

  return { hasConflict: false };
}
