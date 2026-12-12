import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { listTeacherTodaySchedules } from "@/server/services/session.service";

export async function GET() {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const data = await listTeacherTodaySchedules(authResult.user.id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
