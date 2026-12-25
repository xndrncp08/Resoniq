"use client";

import { useRef, useState } from "react";
import Icon from "@/components/icons/Icon";

const ACCEPTED = [".mp3", ".wav", ".flac"];
const MAX_BYTES = 50 * 1024 * 1024;

export default function Dropzone({ onFile }: { onFile: (file: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!ACCEPTED.some((ext) => file.name.toLowerCase().endsWith(ext))) {
      setError(`"${file.name}" isn't an MP3, WAV, or FLAC file.`);
      return;
    }
    if (file.size > MAX_BYTES) {
      // A 6-minute WAV is ~60 MB; the same take as MP3 is ~15 MB.
      setError(`"${file.name}" is ${Math.round(file.size / 1024 / 1024)} MB, over the 50 MB limit. Export it as MP3 or FLAC (much smaller), or trim it.`);
      return;
    }
    setError(null);
    onFile(file);
  }

  return (
    <div>
      {/* A real button, so the picker opens from the keyboard too. */}
      <button
        type="button"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        aria-describedby="dropzone-hint"
        className={`panel-inset flex w-full cursor-pointer flex-col items-center justify-center rounded-lg px-8 py-16 text-center ${dragging ? "!border-ink bg-surface" : "hover:border-line-strong"}`}
      >
        <Icon name="upload" size={28} className="text-muted" />
        <span className="mt-3 font-display text-lg font-semibold">{dragging ? "Drop to choose this song" : "Choose a song, or drop one here"}</span>
        <span id="dropzone-hint" className="mt-1 font-body text-sm text-muted">
          MP3, WAV or FLAC, up to 50 MB and 30 minutes
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        className="hidden"
        tabIndex={-1}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {error && (
        <p role="alert" className="mt-3 font-body text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
