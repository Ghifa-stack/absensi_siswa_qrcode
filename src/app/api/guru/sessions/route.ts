import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { openAttendanceSession } from "@/server/services/session.service";

const openSessionSchema = z.object({
  scheduleId: z.string().trim().min(1, "Jadwal wajib dipilih"),
  lateToleranceMinutes: z.number().int().min(0).max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const body = openSessionSchema.parse(await request.json());
    const session = await openAttendanceSession({
      userId: authResult.user.id,
      scheduleId: body.scheduleId,
      lateToleranceMinutes: body.lateToleranceMinutes,
    });

    return NextResponse.json(session, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
