# Amp Studio audio

How the engine works, how it's tested, and what only real hardware can show.

| File (`frontend/`) | What it does |
| --- | --- |
| `lib/studio/audio.ts` | What's playing, through which rig, how loud. Live input, recovery, levels. |
| `lib/studio/rig.ts` | One patch as an audio graph: pedals, amp, cabinet. |
| `lib/studio/loudness.ts` | Loudness to ITU-R BS.1770 (LUFS). |
| `lib/studio/input.ts` | Input settings, error messages, the feedback check. |
| `public/audio/drive.js` | What runs on the audio thread: drive, gate, limiter, input monitor. |
| `components/studio/useStudioAudio.ts` | Keeps the engine in step with the Studio's store. |

## Rules it keeps

- **Another sound comes in as loud as the last; an edit doesn't.** Loading a
  preset, switching A/B or changing amp raises the store's `sound` counter, and
  the hook passes that on as `swap`. The engine plays four seconds of the
  current music through the new rig faster than real time, measures it and sets
  one fixed gain (`MATCHED_LUFS`, −16). Knobs, pedals and undo keep the gain
  the sound already had, so turning Master up is as loud as it should be. The
  gain is never saved, and Match on the desk turns it off.
- **Live, sounds are compared on the player's own playing:** the last 12
  seconds, kept in memory only. How hard you play decides how much louder a
  dirty amp is than a clean one.
- **No change cuts the sound.** If the graph has a new layout, a second rig is
  built beside the first and the two cross over in 12 ms, while the old one's
  echoes ring out. Otherwise the values glide. Every fade starts at `soon(ctx)`,
  not `ctx.currentTime`: a fade asked for in the past starts part of the way
  through, which clicks. While a page is busy, Firefox's `currentTime` stands
  still and falls 25 ms or more behind, so `soon` works "now" out from the
  page's clock and keeps the two in step. The audio tests check it, and play
  into silence.
- **Nothing leaves above −0.3 dBFS,** and matching never pushes a sound's peaks
  into the limiter.
- **It gets going again by itself:** after a suspended tab or a call, a filter
  that has broken (NaN), or an audio thread that has stopped answering. If it
  can't, the desk says why.
- **Playing live uses the smallest buffer** in browsers that count dropouts
  (`playbackStats`, Chrome only today), and goes back to the usual one if they
  pile up.
- **A mic that can hear the speakers is cut off.** If the input holds one level
  for 2.5 seconds, the output dips for a quarter of a second. If the input dips
  with it, that's feedback, and it stops.

`drive.js` is cached for a year, so it's requested by a hash of its contents.
After editing it, put the new hash in `WORKLETS` (`lib/studio/rig.ts`); a unit
test prints the right one.

## Tests

- `npm test` runs the worklets in Node, and checks loudness against the
  published reference signals.
- `npm run test:audio` runs the engine in a real browser, with no app or
  database. It checks that sounds match, that no change clicks, that recovery
  works, and that every amp, pedal and preset has the tone recorded in
  `tests/audio/fingerprints.json`. Those were taken from the engine before this
  one, so only update them when a sound is meant to change.
  `AUDIO_BROWSERS=chromium,firefox,webkit` picks the browsers; CI runs all three.
  Firefox's own compressor is about 4 dB quieter and a little darker than the
  others', so the compressor pedal sounds slightly different there.
- `tests/e2e/studio-audio.spec.ts` covers the desk, with Chrome's pretend
  interface. `E2E_WEBKIT=1` and `E2E_FIREFOX=1` add the other browsers.

## Only real hardware can show

Pretend interfaces don't have cables, preamps or drivers. Before relying on a
change to live input, play through a real one and check:

1. A guitar in input 1, then input 2: the channel menu finds each.
2. The preamp turned up until it clips: the Clip lamp lights.
3. The cable pulled out and put back: the desk says so, and Play live works.
4. Input and output on the same interface: no dropouts over ten minutes. The
   delay shown is what the browser reports; a loopback cable measures the truth.
5. An iPhone and an Android phone with a USB interface, including a call
   coming in and the screen locking.
