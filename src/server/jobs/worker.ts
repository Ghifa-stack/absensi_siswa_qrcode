import { getPgBoss, QUEUE_CLOSE_SESSION, QUEUE_SWEEP_EXPIRED_SESSIONS } from "@/server/jobs/boss";
import {
  closeAttendanceSession,
  closeExpiredOpenSessions,
} from "@/server/services/session.service";

const globalForWorker = globalThis as unknown as {
  pgBossWorkerStarted?: boolean;
};

/** Start pg-boss workers for automatic attendance session closing. */
export async function startAttendanceWorkers(): Promise<void> {
  if (globalForWorker.pgBossWorkerStarted) {
    return;
  }
  globalForWorker.pgBossWorkerStarted = true;

  const boss = await getPgBoss();

  await boss.work<{ sessionId: string }>(QUEUE_CLOSE_SESSION, async (jobs) => {
    for (const job of jobs) {
      if (job.data?.sessionId) {
        await closeAttendanceSession({
          sessionId: job.data.sessionId,
          autoClosed: true,
        });
      }
    }
  });

  await boss.work(QUEUE_SWEEP_EXPIRED_SESSIONS, async () => {
    await closeExpiredOpenSessions();
  });

  await boss.schedule(QUEUE_SWEEP_EXPIRED_SESSIONS, "* * * * *", {}, { tz: "UTC" });
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("worker");

if (isDirectExecution) {
  startAttendanceWorkers()
    .then(() => {
      console.log("pg-boss attendance worker started.");
    })
    .catch((err) => {
      console.error("Failed to start pg-boss worker:", err);
      process.exit(1);
    });
}
