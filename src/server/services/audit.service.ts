import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

type DbClient = PrismaClient | Prisma.TransactionClient;

const SENSITIVE_KEYS = new Set(["passwordHash", "activeSessionId", "tokenHash"]);

function sanitizeRecord(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeRecord(item) ?? null) as Prisma.InputJsonValue;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    const cleaned: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key)) {
        continue;
      }
      cleaned[key] = sanitizeRecord(entry) ?? null;
    }
    return cleaned as Prisma.InputJsonValue;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  return String(value);
}

export interface AuditLogInput {
  entity: string;
  entityId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "IMPORT" | "REVOKE_SESSION" | "SETTINGS_UPDATE";
  actorId: string;
  before?: unknown;
  after?: unknown;
  reason: string;
}

/** Persist a sanitized audit trail record for master data or security changes. */
export async function recordAuditLog(input: AuditLogInput, db: DbClient = prisma): Promise<void> {
  await db.auditLog.create({
    data: {
      entity: input.entity,
      entityId: input.entityId,
      action: input.action,
      actorId: input.actorId,
      before: sanitizeRecord(input.before),
      after: sanitizeRecord(input.after),
      reason: input.reason,
    },
  });
}
