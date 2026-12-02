import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  academicYearSchema,
  deleteAcademicYear,
  updateAcademicYear,
} from "@/server/services/master-data.service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const body = academicYearSchema.parse(await request.json());
    const updated = await updateAcademicYear(id, body, authResult.user.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    await deleteAcademicYear(id, authResult.user.id, searchParams.get("reason") || undefined);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
