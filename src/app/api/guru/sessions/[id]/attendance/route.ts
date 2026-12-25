import { NextResponse } from "next/server";
import { AttendanceStatus } from "@prisma/client";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  correctStudentAttendance,
  getSessionAttendanceRoster,
  manualCorrectionSchema,
} from "@/server/services/attendance.service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const roster = await getSessionAttendanceRoster({
      userId: authResult.user.id,
      sessionId: id,
    });

    if (!roster) {
      return NextResponse.json({ error: "Sesi absensi tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json(roster);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const body = manualCorrectionSchema.parse(await request.json());

    const updated = await correctStudentAttendance({
      actorUserId: authResult.user.id,
      sessionId: id,
      studentId: body.studentId,
      status: body.status as AttendanceStatus,
      reason: body.reason,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
