import { signOut } from "next-auth/react";

export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Perform JSON API requests and automatically sign out when the server revokes the session. */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const headers = new Headers(init?.headers);
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };

  if (response.status === 401 && payload.code === "SESSION_REVOKED") {
    await signOut({ callbackUrl: "/login?reason=session-revoked" });
    throw new ApiClientError(
      payload.error || "Sesi Anda berakhir karena login di perangkat lain.",
      401,
      payload.code
    );
  }

  if (!response.ok) {
    throw new ApiClientError(
      payload.error || "Permintaan gagal diproses.",
      response.status,
      payload.code
    );
  }

  return payload as T;
}
