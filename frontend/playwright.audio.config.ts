import { defineConfig } from "@playwright/test";

/**
 * The Amp Studio's audio engine, on its own in a real browser: `npm run
 * test:audio`. No app or database needed. Chrome only unless AUDIO_BROWSERS
 * names others ("chromium,firefox,webkit"); CI runs all three.
 */
const browsers = (process.env.AUDIO_BROWSERS ?? "chromium").split(",");

export default defineConfig({
  testDir: "tests/audio",
  timeout: 60_000,
  // Several tests measure sound in real time, so they mustn't compete for the processor.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  projects: [
    { name: "chromium", use: { browserName: "chromium" as const, channel: "chrome", launchOptions: { args: ["--disable-audio-output", "--autoplay-policy=no-user-gesture-required"] } } },
    { name: "firefox", use: { browserName: "firefox" as const, launchOptions: { firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } } } },
    { name: "webkit", use: { browserName: "webkit" as const } },
  ].filter((p) => browsers.includes(p.name)),
});
