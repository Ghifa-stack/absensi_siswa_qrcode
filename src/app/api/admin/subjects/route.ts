import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { createSubject, listSubjects, subjectSchema } from "@/server/services/master-data.service";

export async function GET(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { searchParams } = new URL(request.url);
    const data = await listSubjects({
      search: searchParams.get("search") || undefined,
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

    const body = subjectSchema.parse(await request.json());
    const created = await createSubject(body, authResult.user.id);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
