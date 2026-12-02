import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  createStudent,
  listStudents,
  studentCreateSchema,
} from "@/server/services/master-data.service";

export async function GET(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { searchParams } = new URL(request.url);
    const isActiveParam = searchParams.get("isActive");
    const data = await listStudents({
      search: searchParams.get("search") || undefined,
      classId: searchParams.get("classId") || undefined,
      academicYearId: searchParams.get("academicYearId") || undefined,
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

    const body = studentCreateSchema.parse(await request.json());
    const result = await createStudent(body, authResult.user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
