import crypto from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";

const SALT_ROUNDS = 10;

export const passwordSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter")
  .max(72, "Kata sandi maksimal 72 karakter")
  .regex(/[A-Za-z]/, "Kata sandi harus mengandung minimal satu huruf")
  .regex(/[0-9]/, "Kata sandi harus mengandung minimal satu angka");

/** Hash a plain-text password with bcrypt. */
export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

/** Verify a plain-text password against a bcrypt hash. */
export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

/** Generate a random initial password satisfying complexity rules. */
export function generateInitialPassword(): string {
  const randomPart = crypto.randomBytes(4).toString("hex");
  return `Skl${randomPart}9`;
}
