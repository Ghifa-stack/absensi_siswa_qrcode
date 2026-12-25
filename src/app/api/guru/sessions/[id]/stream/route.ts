import { requireApiAuth } from "@/lib/auth/session";
import { subscribeSessionAttendanceEvents } from "@/server/events/attendance-events";
import { getSessionAttendanceRoster } from "@/server/services/attendance.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const authResult = await requireApiAuth(["GURU", "WALI_KELAS"]);
  if ("response" in authResult) return authResult.response;

  const { id: sessionId } = await context.params;
  const userId = authResult.user.id;

  let initialRoster;
  try {
    initialRoster = await getSessionAttendanceRoster({ userId, sessionId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Akses ditolak";
    return new Response(JSON.stringify({ error: message }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!initialRoster) {
    return new Response(JSON.stringify({ error: "Sesi absensi tidak ditemukan." }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const sendData = (payload: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      const sendPing = () => {
        if (closed) return;
        controller.enqueue(encoder.encode(`: ping\n\n`));
      };

      sendData(initialRoster);

      const unsubscribe = subscribeSessionAttendanceEvents(sessionId, async () => {
        try {
          const fresh = await getSessionAttendanceRoster({ userId, sessionId });
          if (fresh) {
            sendData(fresh);
          }
        } catch (error) {
          console.error("SSE roster refresh failed:", error);
        }
      });

      const heartbeat = setInterval(sendPing, 15_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream may already be closed by client disconnect
        }
      };

      request.signal.addEventListener("abort", cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
