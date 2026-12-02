import crypto from "crypto";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { sendPasswordResetEmail } from "@/server/notifications/email";
import { recordAuditLog } from "@/server/services/audit.service";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/** Change the authenticated user's password after verifying their current password. */
export async function changeUserPassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
      mustChangePassword: true,
    },
  });

  if (!user || !user.isActive) {
    return { ok: false, error: "Akun tidak ditemukan atau tidak aktif." };
  }

  const validCurrent = await verifyPassword(params.currentPassword, user.passwordHash);
  if (!validCurrent) {
    return { ok: false, error: "Kata sandi saat ini tidak sesuai." };
  }

  const isSame = await verifyPassword(params.newPassword, user.passwordHash);
  if (isSame) {
    return { ok: false, error: "Kata sandi baru harus berbeda dari kata sandi sebelumnya." };
  }

  const newHash = await hashPassword(params.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
      },
    });

    await recordAuditLog(
      {
        entity: "User",
        entityId: user.id,
        action: "UPDATE",
        actorId: user.id,
        before: { mustChangePassword: user.mustChangePassword },
        after: { mustChangePassword: false, passwordChanged: true },
        reason: "Pengguna mengganti kata sandi",
      },
      tx
    );
  });

  return { ok: true };
}

/** Create a password reset token and email it if the account has an email address. */
export async function requestPasswordReset(params: {
  identifierOrEmail: string;
  baseUrl: string;
}): Promise<{ devPreviewUrl?: string }> {
  const normalized = params.identifierOrEmail.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalized }, { identifier: normalized }],
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      identifier: true,
    },
  });

  const targetEmail = user?.email || (user?.identifier.includes("@") ? user.identifier : null);

  if (!user || !targetEmail) {
    return {};
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const resetUrl = `${cleanBase}/reset-kata-sandi?token=${rawToken}`;

  const delivery = await sendPasswordResetEmail({
    to: targetEmail,
    name: user.name,
    resetUrl,
  });

  return delivery.devPreviewUrl ? { devPreviewUrl: delivery.devPreviewUrl } : {};
}

/** Validate a reset token and update the user's password while revoking active sessions. */
export async function resetPasswordWithToken(params: {
  token: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const tokenHash = hashResetToken(params.token);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, isActive: true } } },
  });

  if (!record || record.usedAt || record.expiresAt < new Date() || !record.user.isActive) {
    return { ok: false, error: "Tautan reset kata sandi tidak valid atau sudah kedaluwarsa." };
  }

  const newHash = await hashPassword(params.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    await tx.user.update({
      where: { id: record.user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        activeSessionId: null,
        activeDeviceId: null,
      },
    });

    await recordAuditLog(
      {
        entity: "User",
        entityId: record.user.id,
        action: "UPDATE",
        actorId: record.user.id,
        before: null,
        after: { passwordReset: true },
        reason: "Reset kata sandi melalui tautan email",
      },
      tx
    );
  });

  return { ok: true };
}
