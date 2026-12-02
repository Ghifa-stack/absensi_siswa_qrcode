import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { commitStudentImport, commitTeacherImport } from "@/server/services/import.service";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const formData = await request.formData();
    const target = formData.get("target") === "teachers" ? "teachers" : "students";
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Berkas impor wajib diunggah." }, { status: 400 });
    }
    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: "Ukuran berkas maksimal 5 MB." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result =
      target === "teachers"
        ? await commitTeacherImport(buffer, file.name, authResult.user.id)
        : await commitStudentImport(buffer, file.name, authResult.user.id);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
