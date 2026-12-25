import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { listStudentTodaySchedules } from "@/server/services/attendance.service";

export async function GET() {
  try {
    const authResult = await requireApiAuth(["SISWA"]);
    if ("response" in authResult) return authResult.response;

    const data = await listStudentTodaySchedules(authResult.user.id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
