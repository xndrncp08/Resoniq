import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ClientApiError, errorMessage } from "@/lib/client-api";

afterEach(() => vi.unstubAllGlobals());
const answer = (body: string, status = 200) => vi.stubGlobal("fetch", async () => new Response(body, { status }));
const failure = (p: Promise<unknown>) => p.then(() => { throw new Error("expected a failure"); }, (err: unknown) => err);

describe("requests from the page", () => {
  it("pass on what the server says", async () => {
    answer(JSON.stringify({ ok: true }));
    expect(await api("/x")).toEqual({ ok: true });
    answer(JSON.stringify({ error: "Pick a shorter name." }), 400);
    const err = await failure(api("/x"));
    expect(err).toMatchObject({ status: 400, message: "Pick a shorter name." });
    expect(err).toBeInstanceOf(ClientApiError);
  });

  it("say it plainly when there's no connection, as something worth retrying", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    const err = await failure(api("/x"));
    expect(errorMessage(err)).toBe("Couldn't reach Resoniq. Check your connection and try again.");
    // Autosave and queries give up on a ClientApiError below 500: this must not look like one.
    expect(err).not.toBeInstanceOf(ClientApiError);
  });

  it("don't show an error page's markup", async () => {
    answer("<html>Bad gateway</html>", 502);
    expect(await failure(api("/x"))).toMatchObject({ status: 502, message: "Something went wrong. Try again." });
    answer("Request Entity Too Large", 413);
    expect(await failure(api("/x"))).toMatchObject({ status: 413, message: "Something went wrong. Try again." });
    answer("<html>Sign in to the wifi</html>");
    expect(errorMessage(await failure(api("/x")))).toBe("Something went wrong. Try again.");
  });

  it("leave a cancelled request alone", async () => {
    const stop = new AbortController();
    stop.abort();
    vi.stubGlobal("fetch", async () => { throw new DOMException("Aborted", "AbortError"); });
    expect(await failure(api("/x", { signal: stop.signal }))).toMatchObject({ name: "AbortError" });
  });
});
