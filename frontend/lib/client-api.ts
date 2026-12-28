/** Browser-side JSON calls to this app's API. Errors carry the server's user-facing message. */
export class ClientApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response, text: string;
  try {
    res = await fetch(url, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    });
    text = await res.text();
  } catch (err) {
    if (init.signal?.aborted) throw err;
    // Not a ClientApiError: the server never refused anything, so autosave and queries keep retrying.
    throw new Error("Couldn't reach Resoniq. Check your connection and try again.", { cause: err });
  }
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // A page from something in between (a proxy, a wifi sign-in) rather than an answer.
    if (res.ok) throw new Error("Something went wrong. Try again.");
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error ?? (res.status === 401 ? "Sign in to do that." : "Something went wrong. Try again.");
    throw new ClientApiError(res.status, message);
  }
  return data as T;
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Try again.");
