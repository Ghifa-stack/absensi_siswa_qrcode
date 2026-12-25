import { EventEmitter } from "node:events";

export interface SessionAttendanceEvent {
  sessionId: string;
  type: "SCAN" | "MANUAL_CORRECTION" | "SESSION_CLOSED";
  timestamp: string;
}

const globalForEvents = globalThis as unknown as {
  attendanceEventEmitter?: EventEmitter;
};

const emitter = globalForEvents.attendanceEventEmitter ?? new EventEmitter();
emitter.setMaxListeners(200);
if (process.env.NODE_ENV !== "production") {
  globalForEvents.attendanceEventEmitter = emitter;
}

function channelName(sessionId: string): string {
  return `session:${sessionId}`;
}

/** Broadcast an attendance update event to all SSE subscribers of a session. */
export function emitSessionAttendanceEvent(event: SessionAttendanceEvent): void {
  emitter.emit(channelName(event.sessionId), event);
}

/** Subscribe to real-time attendance events for a specific session. */
export function subscribeSessionAttendanceEvents(
  sessionId: string,
  listener: (event: SessionAttendanceEvent) => void
): () => void {
  const channel = channelName(sessionId);
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
