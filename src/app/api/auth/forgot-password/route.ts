import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { handleApiError } from "@/lib/http/api-error";
import { requestPasswordReset } from "@/server/services/auth.service";

const forgotPasswordSchema = z.object({
  identifierOrEmail: z.string().trim().min(3, "Masukkan NIS, NIP, atau email Anda"),
});

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const limit = consumeRateLimit(`forgot-password:${ip}`, {
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
    });

    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak permintaan. Coba lagi dalam ${Math.ceil(
            limit.retryAfterSeconds / 60
          )} menit.`,
        },
        { status: 429 }
      );
    }

    const body = forgotPasswordSchema.parse(await request.json());
    const baseUrl = process.env.AUTH_URL || new URL(request.url).origin;
    const result = await requestPasswordReset({
      identifierOrEmail: body.identifierOrEmail,
      baseUrl,
    });

    return NextResponse.json({
      message:
        "Jika akun ditemukan dan memiliki email terdaftar, tautan reset kata sandi telah dikirim.",
      ...(result.devPreviewUrl ? { devPreviewUrl: result.devPreviewUrl } : {}),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
