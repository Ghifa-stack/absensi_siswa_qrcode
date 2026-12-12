import { describe, expect, it } from "vitest";
import { signQrToken, verifyQrToken } from "@/lib/qr-token";

const TEST_SECRET = "super-secret-qr-signing-key-phase-2";

describe("Layanan token QR (JWT HMAC)", () => {
  it("membuat dan memverifikasi token yang masih berlaku", async () => {
    const issuedAtMs = 1_700_000_000_000;
    const { token, issuedAt, expiresAt } = await signQrToken({
      sessionId: "sess-123",
      qrSecretVersion: 1,
      nowMs: issuedAtMs,
      secret: TEST_SECRET,
    });

    expect(expiresAt - issuedAt).toBe(25);

    const verified = await verifyQrToken(token, {
      nowMs: issuedAtMs + 10_000,
      expectedVersion: 1,
      secret: TEST_SECRET,
    });

    expect(verified.valid).toBe(true);
    if (verified.valid) {
      expect(verified.payload.sessionId).toBe("sess-123");
      expect(verified.inGracePeriod).toBe(false);
    }
  });

  it("tetap menerima token selama masa grace period 5 detik setelah kedaluwarsa", async () => {
    const issuedAtMs = 1_700_000_000_000;
    const { token } = await signQrToken({
      sessionId: "sess-grace",
      nowMs: issuedAtMs,
      secret: TEST_SECRET,
    });

    // +28 seconds: 3 seconds past 25s expiry (still within 5s grace)
    const verified = await verifyQrToken(token, {
      nowMs: issuedAtMs + 28_000,
      secret: TEST_SECRET,
    });

    expect(verified.valid).toBe(true);
    if (verified.valid) {
      expect(verified.inGracePeriod).toBe(true);
    }
  });

  it("menolak token yang melewati batas kedaluwarsa + grace period", async () => {
    const issuedAtMs = 1_700_000_000_000;
    const { token } = await signQrToken({
      sessionId: "sess-expired",
      nowMs: issuedAtMs,
      secret: TEST_SECRET,
    });

    // +31 seconds: past 25s + 5s grace
    const verified = await verifyQrToken(token, {
      nowMs: issuedAtMs + 31_000,
      secret: TEST_SECRET,
    });

    expect(verified).toEqual({ valid: false, reason: "EXPIRED" });
  });

  it("menolak token yang dimanipulasi atau ditandatangani dengan secret berbeda", async () => {
    const issuedAtMs = 1_700_000_000_000;
    const { token } = await signQrToken({
      sessionId: "sess-tamper",
      nowMs: issuedAtMs,
      secret: TEST_SECRET,
    });

    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}.invalid_signature_part`;

    const tamperedResult = await verifyQrToken(tampered, {
      nowMs: issuedAtMs + 5_000,
      secret: TEST_SECRET,
    });
    expect(tamperedResult).toEqual({ valid: false, reason: "INVALID" });

    const wrongSecretResult = await verifyQrToken(token, {
      nowMs: issuedAtMs + 5_000,
      secret: "another-completely-different-secret-key",
    });
    expect(wrongSecretResult).toEqual({ valid: false, reason: "INVALID" });
  });

  it("menolak token jika versi secret sesi tidak cocok", async () => {
    const issuedAtMs = 1_700_000_000_000;
    const { token } = await signQrToken({
      sessionId: "sess-ver",
      qrSecretVersion: 1,
      nowMs: issuedAtMs,
      secret: TEST_SECRET,
    });

    const verified = await verifyQrToken(token, {
      nowMs: issuedAtMs + 2_000,
      expectedVersion: 2,
      secret: TEST_SECRET,
    });
    expect(verified).toEqual({ valid: false, reason: "VERSION_MISMATCH" });
  });
});
