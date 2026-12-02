import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { generateImportTemplate } from "@/server/services/import.service";

export async function GET(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const { searchParams } = new URL(request.url);
    const target = searchParams.get("target") === "teachers" ? "teachers" : "students";
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    const buffer = await generateImportTemplate(target, format);
    const fileName = `template-${target === "students" ? "siswa" : "guru"}.${format}`;
    const contentType =
      format === "csv"
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
