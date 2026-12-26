"use client";

import { useEffect, useState } from "react";

/**
 * The audio inputs on this device, kept current as cables come and go. None
 * until the page has been allowed to listen, when they get their names: pass
 * something that changes then as `refresh`. `chosen` stays in the list after
 * it's unplugged, so the menu doesn't quietly show another.
 */
export function useAudioInputs(wanted: boolean, chosen: string, refresh?: unknown): { id: string; label: string }[] {
  const [inputs, setInputs] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!wanted || !media?.enumerateDevices) return;
    let gone = false;
    const list = () => void media.enumerateDevices().then(
      (all) => { if (!gone) setInputs(all.filter((d) => d.kind === "audioinput" && d.label && !["", "default", "communications"].includes(d.deviceId)).map((d) => ({ id: d.deviceId, label: d.label }))); },
      () => { if (!gone) setInputs([]); },
    );
    list();
    media.addEventListener("devicechange", list);
    return () => { gone = true; media.removeEventListener("devicechange", list); };
  }, [wanted, refresh]);
  return !chosen || inputs.some((d) => d.id === chosen) ? inputs : [...inputs, { id: chosen, label: "Not connected" }];
}
