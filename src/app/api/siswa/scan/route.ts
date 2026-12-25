import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import { recordStudentQrScan, scanRequestSchema } from "@/server/services/attendance.service";

const SCAN_RATE_LIMIT = {
  maxAttempts: 20,
  windowMs: 60 * 1000,
};

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: Request) {
  try {
    const authResult = await requireApiAuth(["SISWA"]);
    if ("response" in authResult) return authResult.response;

    const clientIp = extractClientIp(request);
    const userLimit = consumeRateLimit(`scan:user:${authResult.user.id}`, SCAN_RATE_LIMIT);
    const ipLimit = consumeRateLimit(`scan:ip:${clientIp}`, SCAN_RATE_LIMIT);

    if (!userLimit.allowed || !ipLimit.allowed) {
      const retryAfter = Math.max(userLimit.retryAfterSeconds, ipLimit.retryAfterSeconds);
      return NextResponse.json(
        {
          code: "RATE_LIMITED",
          error: `Terlalu banyak percobaan scan. Silakan tunggu ${retryAfter} detik lalu coba lagi.`,
        },
        { status: 429 }
      );
    }

    const body = scanRequestSchema.parse(await request.json());
    const deviceInfo = request.headers.get("user-agent") || "Perangkat tidak diketahui";

    const result = await recordStudentQrScan({
      userId: authResult.user.id,
      token: body.token,
      deviceInfo,
      clientIp,
    });

    if (!result.ok) {
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(result.data, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
