"use client";

import { useEffect, useState } from "react";

/** `group` is shared by the input and output of one interface. */
export type AudioDevice = { id: string; label: string; group: string };

/**
 * The audio inputs or outputs on this device, kept current as cables come and go. None
 * until the page has been allowed to listen, when they get their names: pass
 * something that changes then as `refresh`. `chosen` stays in the list after
 * it's unplugged, so the menu doesn't quietly show another.
 */
export function useAudioDevices(kind: "audioinput" | "audiooutput", wanted: boolean, chosen: string, refresh?: unknown): AudioDevice[] {
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!wanted || !media?.enumerateDevices) return;
    let gone = false;
    const list = () => void media.enumerateDevices().then(
      (all) => { if (!gone) setDevices(all.filter((d) => d.kind === kind && d.label && !["", "default", "communications"].includes(d.deviceId)).map((d) => ({ id: d.deviceId, label: d.label, group: d.groupId }))); },
      () => { if (!gone) setDevices([]); },
    );
    list();
    media.addEventListener("devicechange", list);
    return () => { gone = true; media.removeEventListener("devicechange", list); };
  }, [kind, wanted, refresh]);
  return !chosen || devices.some((d) => d.id === chosen) ? devices : [...devices, { id: chosen, label: "Not connected", group: "" }];
}
