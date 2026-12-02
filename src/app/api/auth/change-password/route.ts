import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordSchema } from "@/lib/auth/password";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { changeUserPassword } from "@/server/services/auth.service";

const changePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
  newPassword: passwordSchema,
  confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi"),
});

export async function POST(request: Request) {
  try {
    const authResult = await requireApiAuth(undefined, { allowPasswordChangeRequired: true });
    if ("response" in authResult) {
      return authResult.response;
    }

    const body = changePasswordBodySchema.parse(await request.json());
    if (body.newPassword !== body.confirmPassword) {
      return NextResponse.json(
        { error: "Konfirmasi kata sandi baru tidak cocok." },
        { status: 400 }
      );
    }

    const result = await changeUserPassword({
      userId: authResult.user.id,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      message: "Kata sandi berhasil diperbarui.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
