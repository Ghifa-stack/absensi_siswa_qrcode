import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  academicYearSchema,
  createAcademicYear,
  listAcademicYears,
} from "@/server/services/master-data.service";

export async function GET(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { searchParams } = new URL(request.url);
    const isActiveParam = searchParams.get("isActive");
    const data = await listAcademicYears({
      search: searchParams.get("search") || undefined,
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

    const body = academicYearSchema.parse(await request.json());
    const created = await createAcademicYear(body, authResult.user.id);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
