import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { uploadObjectToS3 } from "@/lib/storage/s3";

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Berkas logo wajib dipilih." }, { status: 400 });
    }

    const ext = ALLOWED_MIME_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Format logo harus PNG, JPG, atau WEBP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_LOGO_SIZE_BYTES) {
      return NextResponse.json({ error: "Ukuran logo maksimal 2 MB." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const objectKey = `school/logo-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;

    await uploadObjectToS3(objectKey, buffer, file.type);

    return NextResponse.json({
      key: objectKey,
      url: `/api/files/${objectKey}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
