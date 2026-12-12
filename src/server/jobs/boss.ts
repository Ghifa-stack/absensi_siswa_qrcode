import { PgBoss } from "pg-boss";

export const QUEUE_CLOSE_SESSION = "close-attendance-session";
export const QUEUE_SWEEP_EXPIRED_SESSIONS = "sweep-expired-sessions";

const globalForBoss = globalThis as unknown as {
  pgBossInstance?: PgBoss;
  pgBossStartPromise?: Promise<PgBoss>;
};

/** Return a started singleton PgBoss instance connected to PostgreSQL. */
export async function getPgBoss(): Promise<PgBoss> {
  if (globalForBoss.pgBossInstance) {
    return globalForBoss.pgBossInstance;
  }
  if (globalForBoss.pgBossStartPromise) {
    return globalForBoss.pgBossStartPromise;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for pg-boss");
  }

  const boss = new PgBoss({
    connectionString,
    schema: "pgboss",
  });

  boss.on("error", (error) => {
    console.error("pg-boss error:", error);
  });

  globalForBoss.pgBossStartPromise = boss
    .start()
    .then(async (started) => {
      await started.createQueue(QUEUE_CLOSE_SESSION);
      await started.createQueue(QUEUE_SWEEP_EXPIRED_SESSIONS);
      globalForBoss.pgBossInstance = started;
      return started;
    })
    .catch((err) => {
      globalForBoss.pgBossStartPromise = undefined;
      throw err;
    });

  return globalForBoss.pgBossStartPromise;
}

/** Schedule automatic session closing at the lesson's endTime (UTC). */
export async function scheduleSessionAutoClose(sessionId: string, closeAtUtc: Date): Promise<void> {
  const boss = await getPgBoss();
  const targetDate = closeAtUtc.getTime() <= Date.now() ? new Date(Date.now() + 1000) : closeAtUtc;

  await boss.sendAfter(
    QUEUE_CLOSE_SESSION,
    { sessionId },
    { singletonKey: sessionId, retryLimit: 3, retryDelay: 15 },
    targetDate
  );
}
