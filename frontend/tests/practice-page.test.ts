import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), tone: vi.fn(), riff: vi.fn() }));
vi.mock("@/lib/api", () => ({ optionalActor: mocks.actor }));
vi.mock("@/lib/tones", () => ({ getTone: mocks.tone }));
vi.mock("@/lib/riffs/service", () => ({ getRiff: mocks.riff }));
import PracticePage, { generateMetadata } from "@/app/(app)/practice/page";

beforeEach(() => { vi.clearAllMocks(); mocks.actor.mockResolvedValue({ id: "viewer" }); mocks.tone.mockResolvedValue(null); mocks.riff.mockResolvedValue(null); });

it.each([undefined, ["one", "two"], "x".repeat(101)])("ignores invalid optional tone references (%s)", async (tone) => {
  await PracticePage({ searchParams: Promise.resolve({ tone }) });
  expect(mocks.tone).not.toHaveBeenCalled();
  expect(mocks.actor).not.toHaveBeenCalled();
});

it("loads a tone through the existing viewer-aware access check", async () => {
  await PracticePage({ searchParams: Promise.resolve({ tone: "tone-id" }) });
  expect(mocks.tone).toHaveBeenCalledWith("tone-id", "viewer");
});

it("loads a riff only for whoever is signed in, as themselves", async () => {
  await PracticePage({ searchParams: Promise.resolve({ riff: "riff-id" }) });
  expect(mocks.riff).toHaveBeenCalledWith("viewer", "riff-id");
  mocks.riff.mockClear();
  mocks.actor.mockResolvedValue(null);
  await PracticePage({ searchParams: Promise.resolve({ riff: "riff-id" }) });
  expect(mocks.riff).not.toHaveBeenCalled();
});

it("keeps tone-specific sessions out of search results without blocking the public practice room", async () => {
  expect(await generateMetadata({ searchParams: Promise.resolve({ tone: "unlisted-tone" }) })).toMatchObject({ robots: { index: false, follow: false } });
  expect((await generateMetadata({ searchParams: Promise.resolve({}) })).robots).toBeUndefined();
});
