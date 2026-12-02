import nodemailer from "nodemailer";
import { NotificationChannel, NotificationStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

interface SendPasswordResetEmailParams {
  to: string;
  name: string;
  resetUrl: string;
}

/** Send password reset instructions via SMTP (or dev log fallback) and record NotificationLog. */
export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}: SendPasswordResetEmailParams): Promise<{ delivered: boolean; devPreviewUrl?: string }> {
  const host = process.env.SMTP_HOST || "localhost";
  const port = Number(process.env.SMTP_PORT || "1025");
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASSWORD || "";
  const from = process.env.SMTP_FROM || "noreply@sekolah.sch.id";

  const subject = "Reset Kata Sandi — Sistem Absensi Digital Siswa";
  const text = [
    `Halo ${name},`,
    "",
    "Kami menerima permintaan untuk mereset kata sandi akun Anda.",
    `Silakan buka tautan berikut (berlaku 30 menit): ${resetUrl}`,
    "",
    "Jika Anda tidak merasa meminta reset kata sandi, abaikan email ini.",
  ].join("\n");

  const logEntry = await prisma.notificationLog.create({
    data: {
      recipient: to,
      channel: NotificationChannel.EMAIL,
      template: "PASSWORD_RESET",
      status: NotificationStatus.PENDING,
      payload: { subject },
    },
  });

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
      connectionTimeout: 4000,
    });

    await transporter.sendMail({
      from,
      to,
      subject,
      text,
    });

    await prisma.notificationLog.update({
      where: { id: logEntry.id },
      data: {
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });

    return { delivered: true };
  } catch (error) {
    const isDev = process.env.NODE_ENV !== "production";
    const errorMessage = error instanceof Error ? error.message : "SMTP delivery failed";

    await prisma.notificationLog.update({
      where: { id: logEntry.id },
      data: {
        status: isDev ? NotificationStatus.SENT : NotificationStatus.FAILED,
        sentAt: isDev ? new Date() : undefined,
        error: isDev ? `Dev fallback (${errorMessage})` : errorMessage,
      },
    });

    if (isDev) {
      return { delivered: true, devPreviewUrl: resetUrl };
    }

    return { delivered: false };
  }
}
