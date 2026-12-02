import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { listAuditLogs } from "@/server/services/master-data.service";

export async function GET(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { searchParams } = new URL(request.url);
    const data = await listAuditLogs({
      entity: searchParams.get("entity") || undefined,
      search: searchParams.get("search") || undefined,
      page: Number(searchParams.get("page") || "1"),
      pageSize: Number(searchParams.get("pageSize") || "15"),
    });

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
