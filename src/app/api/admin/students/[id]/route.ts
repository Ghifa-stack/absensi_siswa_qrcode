import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  deleteStudent,
  studentUpdateSchema,
  updateStudent,
} from "@/server/services/master-data.service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { id } = await context.params;
    const body = studentUpdateSchema.parse(await request.json());
    const updated = await updateStudent(id, body, authResult.user.id);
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
    await deleteStudent(id, authResult.user.id, searchParams.get("reason") || undefined);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
