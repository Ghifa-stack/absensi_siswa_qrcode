import { jwtVerify, SignJWT } from "jose";
import { QR_GRACE_PERIOD_SECONDS, QR_ROTATION_SECONDS } from "@/lib/attendance-rules/constants";

export interface QrTokenPayload {
  sessionId: string;
  issuedAt: number;
  expiresAt: number;
  version: number;
}

export type VerifyQrTokenResult =
  | {
      valid: true;
      payload: QrTokenPayload;
      inGracePeriod: boolean;
    }
  | {
      valid: false;
      reason: "EXPIRED" | "INVALID" | "VERSION_MISMATCH";
    };

function getSecretKey(overrideSecret?: string): Uint8Array {
  const secret = overrideSecret ?? process.env.QR_TOKEN_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("QR_TOKEN_SECRET is missing or too short (minimum 16 characters)");
  }
  return new TextEncoder().encode(secret);
}

/** Sign a short-lived HMAC HS256 JWT for an attendance session QR code. */
export async function signQrToken(params: {
  sessionId: string;
  qrSecretVersion?: number;
  nowMs?: number;
  ttlSeconds?: number;
  secret?: string;
}): Promise<{ token: string; issuedAt: number; expiresAt: number }> {
  const nowMs = params.nowMs ?? Date.now();
  const ttlSeconds = params.ttlSeconds ?? QR_ROTATION_SECONDS;
  const issuedAt = Math.floor(nowMs / 1000);
  const expiresAt = issuedAt + ttlSeconds;
  const version = params.qrSecretVersion ?? 1;

  const token = await new SignJWT({
    sessionId: params.sessionId,
    issuedAt,
    expiresAt,
    version,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(issuedAt)
    .sign(getSecretKey(params.secret));

  return { token, issuedAt, expiresAt };
}

/** Verify a QR JWT signature, expiry (with 5-second grace period), and optional version. */
export async function verifyQrToken(
  token: string,
  options?: {
    nowMs?: number;
    graceSeconds?: number;
    expectedVersion?: number;
    secret?: string;
  }
): Promise<VerifyQrTokenResult> {
  const nowSeconds = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const graceSeconds = options?.graceSeconds ?? QR_GRACE_PERIOD_SECONDS;

  try {
    const { payload } = await jwtVerify(token, getSecretKey(options?.secret), {
      algorithms: ["HS256"],
    });

    const sessionId = payload.sessionId;
    const issuedAt = payload.issuedAt;
    const expiresAt = payload.expiresAt;
    const version = payload.version;

    if (
      typeof sessionId !== "string" ||
      !sessionId ||
      typeof issuedAt !== "number" ||
      typeof expiresAt !== "number" ||
      typeof version !== "number"
    ) {
      return { valid: false, reason: "INVALID" };
    }

    if (options?.expectedVersion !== undefined && version !== options.expectedVersion) {
      return { valid: false, reason: "VERSION_MISMATCH" };
    }

    if (nowSeconds > expiresAt + graceSeconds) {
      return { valid: false, reason: "EXPIRED" };
    }

    return {
      valid: true,
      payload: { sessionId, issuedAt, expiresAt, version },
      inGracePeriod: nowSeconds > expiresAt,
    };
  } catch {
    return { valid: false, reason: "INVALID" };
  }
}
