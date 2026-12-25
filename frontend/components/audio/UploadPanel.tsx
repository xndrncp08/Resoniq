"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Dropzone from "@/components/audio/Dropzone";
import WaveformPlayer from "@/components/ui/waveform-player";
import { Button } from "@/components/app/ui";
import Feedback from "@/components/ui/Feedback";

type Stage = "idle" | "preview" | "uploading" | "finishing" | "error";

type UploadResult = { ok: boolean; body: { error?: string; analysisJobId?: string } };

/**
 * POSTs the form with XMLHttpRequest, which (unlike fetch) reports upload
 * progress, so the bar shows bytes actually sent rather than a guess.
 */
function uploadWithProgress(body: FormData, onProgress: (percent: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress((e.loaded / e.total) * 100);
    };
    xhr.onload = () => resolve({ ok: xhr.status >= 200 && xhr.status < 300, body: xhr.response ?? {} });
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(body);
  });
}

function formatBytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Duration is optional metadata, so this never blocks the upload: browsers
 * may never fire loadedmetadata (a codec they can't probe, or media loading
 * deferred in a background tab), hence the timeout.
 */
function readDuration(file: File, timeoutMs = 3000): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    const url = URL.createObjectURL(file);
    const done = (value: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}

/** Remote storage: reserve a signed URL, PUT the bytes straight to storage, then let the server verify them. */
async function uploadDirect(file: File, durationSec: number | null, onProgress: (percent: number) => void): Promise<UploadResult> {
  const reserve = await fetch("/api/upload/direct", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ size: file.size, name: file.name }) });
  const r = await reserve.json().catch(() => ({}));
  if (!reserve.ok) return { ok: false, body: r };
  const put = await new Promise<boolean>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", r.url);
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100);
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(file);
  });
  if (!put) return { ok: false, body: { error: "Upload to storage failed. Try again." } };
  const done = await fetch("/api/upload/complete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: r.key, name: file.name, durationSec }) });
  return { ok: done.ok, body: await done.json().catch(() => ({})) };
}

export default function UploadPanel({ mode = "multipart", unavailable }: { mode?: "multipart" | "direct"; unavailable?: string | null }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  async function handleFile(selected: File) {
    setFile(selected);
    setStage("preview");
    setError(null);
  }

  async function handleUpload() {
    if (!file) return;
    setStage("uploading");
    setProgress(0);
    setError(null);

    const durationSec = await readDuration(file);

    const body = new FormData();
    body.append("file", file);
    if (durationSec) body.append("durationSec", String(durationSec));

    try {
      const res = mode === "direct" ? await uploadDirect(file, durationSec, setProgress) : await uploadWithProgress(body, setProgress);
      if (!res.ok) {
        setError(res.body.error ?? "Upload failed.");
        setAttempt((n) => n + 1);
        setStage("error");
        return;
      }
      // Bytes are in; the server is storing the file and creating the job.
      setStage("finishing");
      router.push(`/analyze/${res.body.analysisJobId}`);
    } catch {
      setError("Something went wrong. Check your connection and try again.");
      setAttempt((n) => n + 1);
      setStage("error");
    }
  }

  if (unavailable) return <p role="status" className="border-y border-line py-5 font-body text-ink-dim">{unavailable}</p>;

  if (stage === "idle" || !file) {
    return (
      <div>
        <Dropzone onFile={handleFile} />
        <p className="mt-3 font-body text-sm text-muted">Sparse, guitar-forward recordings read best. YouTube, Spotify and SoundCloud links aren&apos;t supported because their terms don&apos;t allow pulling the audio.</p>
      </div>
    );
  }

  return (
    <div className="panel p-5">
      <div className="flex items-baseline justify-between gap-4 font-body">
        <span className="truncate font-semibold">{file.name}</span>
        <span className="shrink-0 text-[13px] tabular-nums text-muted">{formatBytes(file.size)}</span>
      </div>
      <div className="mt-4"><WaveformPlayer src={file} /></div>

      {(stage === "uploading" || stage === "finishing") && (
        <div className="mt-5">
          <div className="h-1 overflow-hidden rounded-sm bg-surface-3" role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
            {/* scaleX, not width: a compositor-only animation, no layout per frame */}
            <div className="h-full origin-left bg-ink transition-transform duration-200" style={{ transform: `scaleX(${progress / 100})` }} />
          </div>
          <p className="mt-2 font-body text-sm tabular-nums text-muted" aria-live="polite">
            {stage === "finishing" ? "Uploaded. Starting analysis…" : `Uploading… ${Math.min(100, Math.round(progress))}%`}
          </p>
        </div>
      )}

      {error && <Feedback tone="error" trigger={attempt} className="mt-4 font-body text-sm">{error}</Feedback>}

      {(stage === "preview" || stage === "error") && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={handleUpload}>Analyze this song</Button>
          <Button onClick={() => { setFile(null); setStage("idle"); }}>Choose a different file</Button>
        </div>
      )}
    </div>
  );
}
