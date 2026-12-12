import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { closeAttendanceSession } from "@/server/services/session.service";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const result = await closeAttendanceSession({
      sessionId: id,
      actorUserId: authResult.user.id,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
