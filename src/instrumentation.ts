export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  if (!process.env.DATABASE_URL) {
    return;
  }

  // Avoid starting background DB workers during static build phase
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }

  try {
    const { startAttendanceWorkers } = await import("@/server/jobs/worker");
    await startAttendanceWorkers();
  } catch (error) {
    console.error("Failed to initialize background attendance workers:", error);
  }
}
