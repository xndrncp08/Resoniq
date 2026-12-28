import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText, playMedia } from "@/lib/browser";

afterEach(() => vi.unstubAllGlobals());

describe("copying text", () => {
  it("says whether it worked, whatever the browser does", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("hi")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hi");
    writeText.mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    expect(await copyText("hi")).toBe(false);
    vi.stubGlobal("navigator", {}); // An insecure page has no clipboard at all.
    expect(await copyText("hi")).toBe(false);
  });
});

describe("playing media", () => {
  const element = (error: object | null) => {
    const el = { error, currentTime: 84, load: vi.fn(() => { el.currentTime = 0; }), play: vi.fn(async () => {}) };
    return el;
  };

  it("fetches something that failed again, and carries on from the same place", async () => {
    const el = element({ code: 2 });
    await playMedia(el as unknown as HTMLMediaElement);
    expect(el.load).toHaveBeenCalledOnce();
    expect(el.currentTime).toBe(84);
    expect(el.play).toHaveBeenCalledOnce();
  });

  it("doesn't reload something that's fine", async () => {
    const el = element(null);
    await playMedia(el as unknown as HTMLMediaElement);
    expect(el.load).not.toHaveBeenCalled();
    expect(el.play).toHaveBeenCalledOnce();
  });
});
