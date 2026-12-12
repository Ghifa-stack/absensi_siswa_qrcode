import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  getTeacherSessionDetail,
  updateSessionLateTolerance,
} from "@/server/services/session.service";

const updateToleranceSchema = z.object({
  lateToleranceMinutes: z.number().int().min(0, "Minimal 0 menit").max(120, "Maksimal 120 menit"),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const detail = await getTeacherSessionDetail({
      userId: authResult.user.id,
      sessionId: id,
    });

    if (!detail) {
      return NextResponse.json({ error: "Sesi absensi tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const body = updateToleranceSchema.parse(await request.json());
    const updated = await updateSessionLateTolerance({
      userId: authResult.user.id,
      sessionId: id,
      lateToleranceMinutes: body.lateToleranceMinutes,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
