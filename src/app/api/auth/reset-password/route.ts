import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordSchema } from "@/lib/auth/password";
import { handleApiError } from "@/lib/http/api-error";
import { resetPasswordWithToken } from "@/server/services/auth.service";

const resetPasswordBodySchema = z.object({
  token: z.string().trim().min(10, "Token tidak valid"),
  newPassword: passwordSchema,
  confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi"),
});

export async function POST(request: Request) {
  try {
    const body = resetPasswordBodySchema.parse(await request.json());
    if (body.newPassword !== body.confirmPassword) {
      return NextResponse.json(
        { error: "Konfirmasi kata sandi baru tidak cocok." },
        { status: 400 }
      );
    }

    const result = await resetPasswordWithToken({
      token: body.token,
      newPassword: body.newPassword,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      message: "Kata sandi berhasil direset. Silakan masuk dengan kata sandi baru.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
