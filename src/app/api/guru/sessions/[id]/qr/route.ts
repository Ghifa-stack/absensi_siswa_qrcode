import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { issueSessionQrToken } from "@/server/services/session.service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const payload = await issueSessionQrToken({
      userId: authResult.user.id,
      sessionId: id,
    });

    return NextResponse.json(payload);
  } catch (error) {
    return handleApiError(error);
  }
}
