/** Copies text. False if the browser wouldn't: say so and show it, so it can be copied by hand. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false; // A denied permission, or a page that isn't secure (no `clipboard` at all).
  }
}

/** Plays a sound or video. One that failed (a dropped connection, or a private link that ran out during a pause) is fetched again and carries on from the same place. */
export function playMedia(el: HTMLMediaElement): Promise<void> {
  if (el.error) {
    const at = el.currentTime;
    el.load();
    el.currentTime = at;
  }
  return el.play();
}
