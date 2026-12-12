export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

const TIMEZONE_OFFSETS: Record<string, string> = {
  "Asia/Jakarta": "+07:00",
  "Asia/Makassar": "+08:00",
  "Asia/Jayapura": "+09:00",
};

export interface SchoolLocalClock {
  dateString: string;
  sessionDateUtc: Date;
  dayOfWeek: number;
  timeString: string;
  minutesSinceMidnight: number;
}

/** Parse HH:mm into minutes since midnight. */
export function timeStringToMinutes(timeStr: string): number {
  const [hoursRaw, minsRaw] = timeStr.split(":");
  const hours = Number(hoursRaw);
  const mins = Number(minsRaw);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(mins) ||
    hours < 0 ||
    hours > 23 ||
    mins < 0 ||
    mins > 59
  ) {
    throw new Error(`Format jam tidak valid: ${timeStr}`);
  }
  return hours * 60 + mins;
}

/** Compute local date, ISO weekday (1=Mon..7=Sun), and minutes in the school's timezone. */
export function getSchoolLocalClock(timezone: string, now: Date = new Date()): SchoolLocalClock {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(now);

  const lookup = new Map(parts.map((part) => [part.type, part.value]));
  const year = lookup.get("year") ?? "1970";
  const month = lookup.get("month") ?? "01";
  const day = lookup.get("day") ?? "01";
  const hourRaw = lookup.get("hour") ?? "00";
  const hour = hourRaw === "24" ? "00" : hourRaw;
  const minute = lookup.get("minute") ?? "00";
  const weekdayShort = lookup.get("weekday") ?? "Mon";

  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  const dateString = `${year}-${month}-${day}`;
  const timeString = `${hour}:${minute}`;

  return {
    dateString,
    sessionDateUtc: new Date(`${dateString}T00:00:00.000Z`),
    dayOfWeek: weekdayMap[weekdayShort] ?? 1,
    timeString,
    minutesSinceMidnight: Number(hour) * 60 + Number(minute),
  };
}

/** Convert a school-local date (YYYY-MM-DD) and HH:mm into a UTC Date object. */
export function schoolLocalDateTimeToUtc(
  dateString: string,
  timeString: string,
  timezone: string
): Date {
  const offset = TIMEZONE_OFFSETS[timezone] ?? "+07:00";
  return new Date(`${dateString}T${timeString}:00${offset}`);
}
