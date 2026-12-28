import type { RiffAudio } from "@/lib/riffs/sniff";

// Apart from sniff.ts, which needs the server's storage code: the browser uses this too.
/** The storage extension a browser's declared type suggests (checked against the bytes on completion). */
export function extForMime(mime: string): RiffAudio["ext"] | null {
  const m = mime.toLowerCase().split(";")[0].trim();
  if (m === "audio/webm" || m === "video/webm") return "webm";
  if (m === "audio/ogg") return "ogg";
  if (m === "audio/mp4" || m === "audio/x-m4a" || m === "audio/aac" || m === "video/mp4") return "m4a";
  if (m === "audio/mpeg" || m === "audio/mp3") return "mp3";
  if (m === "audio/wav" || m === "audio/x-wav" || m === "audio/wave") return "wav";
  if (m === "audio/flac" || m === "audio/x-flac") return "flac";
  return null;
}
