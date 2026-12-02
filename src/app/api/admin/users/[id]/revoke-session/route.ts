import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { revokeUserActiveSession } from "@/server/services/master-data.service";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    await revokeUserActiveSession(id, authResult.user.id);
    return NextResponse.json({ ok: true, message: "Sesi aktif pengguna berhasil dicabut." });
  } catch (error) {
    return handleApiError(error);
  }
}
