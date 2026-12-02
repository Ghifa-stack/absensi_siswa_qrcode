import crypto from "crypto";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { authConfig } from "@/lib/auth/auth.config";
import { verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, consumeRateLimit, resetRateLimit } from "@/lib/auth/rate-limit";
import type { UserRole } from "@/lib/auth/roles";

class RateLimitedLoginError extends CredentialsSignin {
  code = "rate_limited";
}

class InactiveAccountError extends CredentialsSignin {
  code = "account_inactive";
}

const loginCredentialsSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}

function extractDeviceSummary(request: Request): string {
  const userAgent = request.headers.get("user-agent") || "Perangkat tidak diketahui";
  return userAgent.slice(0, 120);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Kredensial Sekolah",
      credentials: {
        identifier: { label: "NIS / NIP / Email", type: "text" },
        password: { label: "Kata Sandi", type: "password" },
      },
      async authorize(rawCredentials, request) {
        const parsed = loginCredentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) {
          return null;
        }

        const identifier = parsed.data.identifier;
        const normalizedKey = identifier.toLowerCase();
        const ip = extractClientIp(request);

        const ipLimitKey = `login:ip:${ip}`;
        const idLimitKey = `login:id:${normalizedKey}`;

        const ipCheck = checkRateLimit(ipLimitKey);
        const idCheck = checkRateLimit(idLimitKey);
        if (!ipCheck.allowed || !idCheck.allowed) {
          throw new RateLimitedLoginError();
        }

        const user = await prisma.user.findFirst({
          where: {
            OR: [{ identifier }, { email: normalizedKey }],
          },
          select: {
            id: true,
            role: true,
            identifier: true,
            name: true,
            email: true,
            passwordHash: true,
            isActive: true,
            mustChangePassword: true,
          },
        });

        if (!user) {
          consumeRateLimit(ipLimitKey);
          consumeRateLimit(idLimitKey);
          return null;
        }

        if (!user.isActive) {
          throw new InactiveAccountError();
        }

        const isPasswordValid = await verifyPassword(parsed.data.password, user.passwordHash);
        if (!isPasswordValid) {
          consumeRateLimit(ipLimitKey);
          consumeRateLimit(idLimitKey);
          return null;
        }

        resetRateLimit(ipLimitKey);
        resetRateLimit(idLimitKey);

        const newSessionId = crypto.randomUUID();
        const deviceSummary = extractDeviceSummary(request);

        await prisma.user.update({
          where: { id: user.id },
          data: {
            activeSessionId: newSessionId,
            activeDeviceId: deviceSummary,
          },
        });

        return {
          id: user.id,
          role: user.role as UserRole,
          identifier: user.identifier,
          name: user.name,
          email: user.email,
          mustChangePassword: user.mustChangePassword,
          activeSessionId: newSessionId,
        };
      },
    }),
  ],
});
