import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

/** Convert Zod, Prisma, or domain errors into consistent JSON responses. */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    const firstMessage = error.issues[0]?.message || "Data masukan tidak valid.";
    return NextResponse.json({ error: firstMessage, details: error.issues }, { status: 400 });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "Data dengan identitas atau kode tersebut sudah terdaftar." },
        { status: 409 }
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "Data yang diminta tidak ditemukan." }, { status: 404 });
    }
  }

  if (error instanceof Error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(
    { error: "Terjadi kesalahan pada server. Silakan coba lagi." },
    { status: 500 }
  );
}
