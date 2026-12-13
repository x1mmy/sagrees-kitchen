import { friendlyHttpError } from "@/lib/client-upload";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError(0, "Couldn't reach the book. Check the connection and try again.");
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let data = {} as T & { message?: string };
  try {
    if (text) data = JSON.parse(text) as T & { message?: string };
  } catch {
    // Vercel answered with its own page (too big, timed out), not our JSON.
    if (response.ok) throw new ApiError(response.status, "The book sent back something unexpected. Try again.");
  }
  if (!response.ok) {
    throw new ApiError(response.status, data.message || friendlyHttpError(response.status, "change"));
  }
  return data;
}
