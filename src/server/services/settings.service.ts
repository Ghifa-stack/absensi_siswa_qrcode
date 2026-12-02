import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { DEFAULT_SETTINGS } from "@/lib/attendance-rules/constants";
import { recordAuditLog } from "@/server/services/audit.service";

export const ALLOWED_TIMEZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"] as const;

export const schoolSettingsSchema = z.object({
  schoolName: z.string().trim().min(3, "Nama sekolah minimal 3 karakter").max(120),
  schoolLogoUrl: z.string().trim().max(500).default(""),
  schoolTimezone: z.enum(ALLOWED_TIMEZONES, {
    message: "Zona waktu harus WIB, WITA, atau WIT",
  }),
  lateToleranceMinutes: z.coerce
    .number()
    .int("Harus bilangan bulat")
    .min(0, "Minimal 0 menit")
    .max(120, "Maksimal 120 menit"),
  minAttendancePercentage: z.coerce
    .number()
    .int("Harus bilangan bulat")
    .min(1, "Minimal 1%")
    .max(100, "Maksimal 100%"),
  reason: z.string().trim().min(3, "Alasan perubahan wajib diisi").max(200),
});

export type SchoolSettingsData = {
  schoolName: string;
  schoolLogoUrl: string;
  schoolTimezone: (typeof ALLOWED_TIMEZONES)[number];
  lateToleranceMinutes: number;
  minAttendancePercentage: number;
};

/** Fetch current school configuration settings with safe defaults. */
export async function getSchoolSettings(): Promise<SchoolSettingsData> {
  const rows = await prisma.setting.findMany({
    where: {
      key: {
        in: [
          "SCHOOL_NAME",
          "SCHOOL_LOGO_URL",
          "SCHOOL_TIMEZONE",
          "LATE_TOLERANCE_MINUTES",
          "MIN_ATTENDANCE_PERCENTAGE",
        ],
      },
    },
  });

  const map = new Map(rows.map((row) => [row.key, row.value]));
  const rawTimezone = map.get("SCHOOL_TIMEZONE") ?? DEFAULT_SETTINGS.SCHOOL_TIMEZONE;
  const schoolTimezone = ALLOWED_TIMEZONES.includes(
    rawTimezone as (typeof ALLOWED_TIMEZONES)[number]
  )
    ? (rawTimezone as (typeof ALLOWED_TIMEZONES)[number])
    : "Asia/Jakarta";

  return {
    schoolName: map.get("SCHOOL_NAME") || "SMA Negeri 1 Nusantara",
    schoolLogoUrl: map.get("SCHOOL_LOGO_URL") || "",
    schoolTimezone,
    lateToleranceMinutes: Number(
      map.get("LATE_TOLERANCE_MINUTES") ?? DEFAULT_SETTINGS.LATE_TOLERANCE_MINUTES
    ),
    minAttendancePercentage: Number(
      map.get("MIN_ATTENDANCE_PERCENTAGE") ?? DEFAULT_SETTINGS.MIN_ATTENDANCE_PERCENTAGE
    ),
  };
}

/** Update school settings and write an AuditLog entry. */
export async function updateSchoolSettings(
  input: z.infer<typeof schoolSettingsSchema>,
  actorId: string
): Promise<SchoolSettingsData> {
  const parsed = schoolSettingsSchema.parse(input);
  const before = await getSchoolSettings();

  const entries = [
    {
      key: "SCHOOL_NAME",
      value: parsed.schoolName,
      description: "Nama resmi sekolah yang tampil di portal dan laporan",
    },
    {
      key: "SCHOOL_LOGO_URL",
      value: parsed.schoolLogoUrl,
      description: "Path atau URL logo sekolah",
    },
    {
      key: "SCHOOL_TIMEZONE",
      value: parsed.schoolTimezone,
      description: "Zona waktu sekolah (Asia/Jakarta, Asia/Makassar, Asia/Jayapura)",
    },
    {
      key: "LATE_TOLERANCE_MINUTES",
      value: String(parsed.lateToleranceMinutes),
      description: "Toleransi keterlambatan dalam menit setelah sesi dibuka",
    },
    {
      key: "MIN_ATTENDANCE_PERCENTAGE",
      value: String(parsed.minAttendancePercentage),
      description: "Ambang batas minimum persentase kehadiran siswa",
    },
  ];

  const after: SchoolSettingsData = {
    schoolName: parsed.schoolName,
    schoolLogoUrl: parsed.schoolLogoUrl,
    schoolTimezone: parsed.schoolTimezone,
    lateToleranceMinutes: parsed.lateToleranceMinutes,
    minAttendancePercentage: parsed.minAttendancePercentage,
  };

  await prisma.$transaction(async (tx) => {
    for (const item of entries) {
      await tx.setting.upsert({
        where: { key: item.key },
        update: { value: item.value, description: item.description },
        create: item,
      });
    }

    await recordAuditLog(
      {
        entity: "Setting",
        entityId: "SCHOOL_SETTINGS",
        action: "SETTINGS_UPDATE",
        actorId,
        before,
        after,
        reason: parsed.reason,
      },
      tx
    );
  });

  return after;
}
