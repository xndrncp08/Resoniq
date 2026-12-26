/** Live input from an instrument, for the Amp Studio and for recording takes. No browser imports, so it can be tested. */

/** Whether to ask this browser for its smallest buffer: only if it can also say when that turns out too small. */
export const canHurry = () => typeof AudioContext !== "undefined" && "playbackStats" in AudioContext.prototype;

/** The guitar as the interface hears it: a browser's voice processing would duck it, colour it and hold it back. */
export const RAW_INPUT = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: { ideal: 2 },
  latency: { ideal: 0 },
} as MediaTrackConstraints;

/** Why an input couldn't be opened, and what to do about it. Null if it's nothing to do with inputs. */
export function inputProblem(error: unknown): string | null {
  switch (error instanceof Error ? error.name : "") {
    case "NotAllowedError":
      return "This page isn't allowed to use an audio input. Allow the microphone in the browser's site settings (and in your computer's privacy settings), then try again.";
    case "NotFoundError":
      return "No audio input was found. Connect an interface or mic and try again.";
    case "OverconstrainedError":
      return "That input isn't connected any more. Pick another one and try again.";
    case "NotReadableError":
      return "That input is busy. Close other apps that are using it, or unplug it and plug it back in.";
    default:
      return null;
  }
}

const STEADY_SECONDS = 2.5;

/**
 * Whether an input might be hearing its own speakers. A string dies away; a
 * howl settles at whatever level the loop can carry and stays there. So does a
 * chord held through a compressor, which is why the engine then turns the
 * output down for a moment to see if the input follows. `recent` is the
 * input's level in dBFS, ten a second, newest last.
 */
export function steady(recent: readonly number[]): boolean {
  const last = recent.slice(-STEADY_SECONDS * 10);
  return last.length === STEADY_SECONDS * 10 && Math.min(...last) > -36 && Math.max(...last) - Math.min(...last) < 1;
}
