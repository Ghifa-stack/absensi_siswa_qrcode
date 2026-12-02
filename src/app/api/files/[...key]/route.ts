import { NextResponse } from "next/server";
import { getObjectFromS3 } from "@/lib/storage/s3";

export async function GET(_request: Request, context: { params: Promise<{ key: string[] }> }) {
  const { key } = await context.params;
  const objectKey = key.join("/");

  // Restrict Phase 1 public file retrieval to uploaded school branding assets.
  if (!objectKey.startsWith("school/") || objectKey.includes("..")) {
    return NextResponse.json({ error: "Akses berkas ditolak." }, { status: 403 });
  }

  const file = await getObjectFromS3(objectKey);
  if (!file) {
    return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }

  return new NextResponse(Buffer.from(file.body), {
    status: 200,
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
