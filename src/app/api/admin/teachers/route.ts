import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  createTeacher,
  listTeachers,
  teacherCreateSchema,
} from "@/server/services/master-data.service";

export async function GET(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { searchParams } = new URL(request.url);
    const roleParam = searchParams.get("role");
    const isActiveParam = searchParams.get("isActive");

    const data = await listTeachers({
      search: searchParams.get("search") || undefined,
      role: roleParam === "GURU" || roleParam === "WALI_KELAS" ? roleParam : undefined,
      isActive: isActiveParam === "true" ? true : isActiveParam === "false" ? false : undefined,
      page: Number(searchParams.get("page") || "1"),
      pageSize: Number(searchParams.get("pageSize") || "10"),
    });

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const body = teacherCreateSchema.parse(await request.json());
    const result = await createTeacher(body, authResult.user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
