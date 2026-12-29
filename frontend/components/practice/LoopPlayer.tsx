"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/app/ui";
import Icon from "@/components/icons/Icon";
import { validLoop } from "@/lib/practice";

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;

/** `riff`: takes from the Riff Vault to practise along with, the first already loaded. */
export default function LoopPlayer({ riff }: { riff?: { title: string; takes: { id: string; label: string | null; src: string }[] } | null }) {
  const [take, setTake] = useState(riff?.takes[0]?.id ?? "");
  const audio = useRef<HTMLAudioElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState(riff?.takes[0]?.src ?? "");
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [error, setError] = useState("");
  const canLoop = validLoop(a, b, duration);

  useEffect(() => {
    const player = audio.current;
    return () => { player?.pause(); if (url.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [url]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let lastReadout = 0;
    const update = (now: number) => {
      const player = audio.current;
      if (player) {
        if (loop && canLoop && (player.currentTime >= b || player.currentTime < a)) player.currentTime = a;
        if (now - lastReadout >= 100) { setPosition(player.currentTime); lastReadout = now; }
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    const hide = () => { if (document.hidden) audio.current?.pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", hide); };
  }, [playing, loop, canLoop, a, b]);

  async function play() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) { player.pause(); return; }
    if (loop && canLoop && (player.currentTime < a || player.currentTime >= b)) player.currentTime = a;
    try { await player.play(); setError(""); } catch { setError("This file could not play. Try a browser-supported MP3, WAV or M4A file."); }
  }

  function load(src: string) {
    audio.current?.pause();
    setUrl(src); setDuration(0); setPosition(0); setA(0); setB(0); setLoop(false); setRate(1); setError("");
  }
  function choose(next: File | undefined) {
    if (!next) return;
    if (next.size > 100 * 1024 * 1024) { setError("Choose an audio file under 100 MB."); return; }
    load(URL.createObjectURL(next)); setFile(next); setTake("");
  }

  return (
    <section aria-labelledby="loop-h" className="panel p-5 font-body sm:p-6">
      <h2 id="loop-h" className="head">Loop a passage</h2>
      <p className="mt-1 text-sm text-muted">Load a recording, mark the hard part and slow it down. The file stays on your device.</p>
      {riff && riff.takes.length > 0 && (
        <label className="mt-4 block"><span className="label-engraved">Takes of {riff.title}</span>
          <select value={take} onChange={(e) => { const t = riff.takes.find((x) => x.id === e.target.value); if (t) { setTake(t.id); setFile(null); load(t.src); } }} className="mt-1.5 h-11 w-full rounded-md px-3 text-[15px]">
            {!take && <option value="">Choose a take</option>}
            {riff.takes.map((t, i) => <option key={t.id} value={t.id}>{t.label ?? `Take ${i + 1}`}</option>)}
          </select>
        </label>
      )}
      <label className={`panel-inset relative mt-4 flex cursor-pointer items-center gap-3 rounded-md px-4 focus-within:outline-2 focus-within:outline-ink hover:border-line-strong ${url ? "h-12" : "h-28 flex-wrap content-center justify-center gap-y-1"}`}>
        <Icon name="audio" size={20} className="shrink-0 text-muted" />
        <span className="min-w-0 truncate text-sm">{file?.name ?? (url ? "Use a file from this device instead" : "Choose an audio file")}</span>
        <span className="shrink-0 text-[13px] text-muted">{file ? "Change" : url ? "" : "MP3, WAV or M4A, up to 100 MB"}</span>
        <input aria-label="Choose practice audio" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" className="absolute inset-0 w-full cursor-pointer opacity-0" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <audio key={url} ref={audio} src={url || undefined} preload="metadata" onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) { setDuration(d); setB(d); } else setError("This file has no usable duration. Try a different recording."); }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { if (loop && canLoop && audio.current) { audio.current.currentTime = a; void play(); } else setPlaying(false); }} onError={() => { if (url) setError("This browser could not read that audio format. Try MP3 or WAV."); }} />
      {duration > 0 && (
        <>
          <div className="relative mt-5">
            {/* The loop, drawn under the playhead so A and B can be seen as well as read. */}
            <span aria-hidden className={`absolute inset-y-0 my-auto h-2 rounded-sm ${loop ? "bg-ink/40" : "bg-line-strong"}`} style={{ left: `${(a / duration) * 100}%`, right: `${(1 - Math.max(a, b) / duration) * 100}%` }} />
            <label className="relative block"><span className="sr-only">Recording position</span><input type="range" min="0" max={duration} step="0.01" value={position} onChange={(e) => { if (audio.current) { const p = Number(e.target.value); audio.current.currentTime = p; setPosition(p); } }} className="block h-6 w-full" /></label>
          </div>
          <div className="mt-1 flex justify-between text-sm tabular-nums text-ink-dim"><span>{time(position)}</span><span>{time(duration)}</span></div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={playing ? "pause" : "play"} onClick={() => void play()} aria-label={playing ? "Pause recording" : "Play recording"} className="min-w-24">{playing ? "Pause" : "Play"}</Button>
            <Button onClick={() => { setA(audio.current?.currentTime ?? 0); setLoop(false); }}>Set A <span className="font-normal tabular-nums text-muted">{time(a)}</span></Button>
            <Button onClick={() => { setB(audio.current?.currentTime ?? 0); setLoop(false); }}>Set B <span className="font-normal tabular-nums text-muted">{time(b)}</span></Button>
            <Button disabled={!canLoop} aria-pressed={loop} variant={loop ? "primary" : "secondary"} onClick={() => setLoop(!loop)}>Loop {loop ? "on" : "off"}</Button>
            <label className="ml-auto flex items-center gap-2 text-sm text-muted">Speed <select value={rate} onChange={(e) => { const value = Number(e.target.value); setRate(value); if (audio.current) { audio.current.preservesPitch = true; audio.current.playbackRate = value; } }} className="h-10 rounded-md px-2 text-ink">{[0.5, 0.65, 0.75, 0.85, 1, 1.25].map((r) => <option key={r} value={r}>{Math.round(r * 100)}%</option>)}</select></label>
          </div>
          <p className="mt-4 text-[13px] text-muted">A and B need a quarter of a second between them. Pitch is kept when you slow down, as well as your browser can.</p>
        </>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}
