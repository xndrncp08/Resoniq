"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/app/ui";
import { useUnsavedChanges } from "@/components/app/UnsavedChanges";
import { useAudioDevices } from "@/components/studio/useAudioDevices";
import { computePeaks, recorderMime } from "@/lib/riffs/peaks";
import { inputProblem } from "@/lib/studio/input";
import type { TakeUpload } from "@/lib/queries/riffs";

const MAX_SECONDS = 600;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Duration and waveform for a recording or file; null fields if this browser can't decode it. */
async function describe(blob: Blob): Promise<Pick<TakeUpload, "durationSec" | "peaks">> {
  try {
    const ctx = new AudioContext();
    try {
      const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
      return { durationSec: Math.round(audio.duration * 10) / 10, peaks: computePeaks(audio.getChannelData(0)) };
    } finally {
      // A failed close mustn't throw away metadata that decoded fine.
      await ctx.close().catch(() => {});
    }
  } catch {
    return { durationSec: null, peaks: null };
  }
}

/**
 * Records a take from the mic or an interface (browser processing off, so the
 * guitar isn't "cleaned up"), or takes a file. Hands back a blob ready to upload.
 */
export default function Recorder({ onTake, busy }: { onTake: (take: TakeUpload) => void; busy: boolean }) {
  const [state, setState] = useState<"idle" | "asking" | "recording" | "review">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [keeping, setKeeping] = useState(false);
  const [review, setReview] = useState<{ blob: Blob; url: string } | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const inputs = useAudioDevices("audioinput", true, deviceId, state);
  const recorder = useRef<MediaRecorder | null>(null);
  const meter = useRef<HTMLSpanElement>(null);
  const cleanup = useRef<() => void>(() => {});
  const attempt = useRef(0);

  useEffect(() => () => { cleanup.current(); if (review) URL.revokeObjectURL(review.url); }, [review]);
  // Leaving while the browser is still asking for the microphone: an answer after that mustn't switch it on.
  useEffect(() => () => { attempt.current++; }, []);
  // A take in progress or waiting for "Keep" exists only in this tab: ask before a link or Back drops it.
  useUnsavedChanges({ dirty: state === "recording" || state === "review", label: state === "recording" ? "the recording in progress" : "this take" });

  async function start() {
    setError(null);
    const mime = typeof MediaRecorder === "undefined" ? null : recorderMime((t) => MediaRecorder.isTypeSupported(t));
    if (!mime) return setError("This browser can't record audio. Upload a file instead.");
    const turn = ++attempt.current;
    setState("asking");
    try {
      const opened = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(deviceId && { deviceId: { exact: deviceId } }) } });
      if (turn !== attempt.current) return opened.getTracks().forEach((t) => t.stop());
      record(opened, mime);
    } catch (err) {
      if (turn !== attempt.current) return;
      cleanup.current();
      setState("idle");
      setError(inputProblem(err) ?? "Recording couldn't start in this browser. Upload a file instead.");
    }
  }
  function record(mic: MediaStream, mime: string) {
    let raf = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    let ctx: AudioContext | null = null;
    cleanup.current = () => {
      // Stop, a failed start and the review/unmount effect share this teardown. Release each resource once.
      cleanup.current = () => {};
      cancelAnimationFrame(raf);
      if (timer) clearInterval(timer);
      void ctx?.close().catch(() => {});
      mic.getTracks().forEach((t) => t.stop());
    };
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(mic, { mimeType: mime });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime.split(";")[0] });
      setReview({ blob, url: URL.createObjectURL(blob) });
      setState("review");
    };
    // Input level, drawn straight to the DOM.
    ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(mic).connect(analyser);
    const buf = new Float32Array(1024);
    const draw = () => {
      analyser.getFloatTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v));
      if (meter.current) {
        meter.current.style.transform = `scaleX(${Math.min(1, peak)})`;
        meter.current.style.background = peak > 0.98 ? "var(--color-danger)" : "var(--color-signal)";
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    const began = performance.now();
    timer = setInterval(() => {
      const s = (performance.now() - began) / 1000;
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
    rec.start(1000);
    recorder.current = rec;
    setSeconds(0);
    setState("recording");
  }
  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
    cleanup.current();
  }
  async function keep(blob: Blob) {
    // Reading a long take takes a moment; a second press mustn't upload it twice.
    setKeeping(true);
    onTake({ blob, ...(await describe(blob)) });
    setKeeping(false);
    discard();
  }
  function discard() {
    attempt.current++; // Chose a file instead while the browser was still asking.
    if (review) URL.revokeObjectURL(review.url);
    setReview(null);
    setState("idle");
  }

  return (
    <div className="panel space-y-3 p-4">
      {state === "recording" ? (
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden className="h-3 w-3 animate-pulse rounded-full bg-danger" />
          <span className="head tabular-nums" aria-live="off">{fmt(seconds)}</span>
          <span aria-hidden className="h-2 min-w-24 flex-1 overflow-hidden rounded-sm bg-bg-0"><span ref={meter} className="block h-full w-full origin-left" style={{ transform: "scaleX(0)" }} /></span>
          <Button variant="primary" icon="pause" onClick={stop}>Stop</Button>
        </div>
      ) : state === "review" && review ? (
        <div className="flex flex-wrap items-center gap-3">
          <audio src={review.url} controls className="h-10 min-w-0 flex-1" />
          <Button variant="primary" icon="check" onClick={() => void keep(review.blob)} disabled={busy || keeping}>Keep take</Button>
          <Button variant="ghost" onClick={discard} disabled={keeping}>Discard</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" icon="mic" onClick={start} disabled={busy || keeping || state === "asking"}>Record a take</Button>
          {inputs.length > 1 && (
            <label>
              <span className="sr-only">Record from</span>
              <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} className="h-10 max-w-[13rem] rounded-md px-3 text-sm">
                <option value="">Default input</option>
                {inputs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          )}
          <label className="font-body text-sm text-muted">
            or upload
            <input type="file" accept="audio/*,.webm,.ogg,.m4a,.mp3,.wav,.flac" disabled={busy || keeping} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void keep(f); }} className="ml-2 max-w-[13rem] text-[13px] file:mr-2 file:h-9 file:rounded-md file:border-0 file:bg-surface-3 file:px-3 file:text-ink" />
          </label>
        </div>
      )}
      {state === "asking" && <p role="status" className="font-body text-[13px] text-muted">Allow the microphone in your browser and recording starts.</p>}
      {state === "recording" && <p className="font-body text-[13px] text-muted">Recording stops by itself at 10 minutes. Use headphones if a backing track is playing.</p>}
      {error && <p role="alert" className="font-body text-sm text-danger">{error}</p>}
    </div>
  );
}
