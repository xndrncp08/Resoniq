# State architecture

Each kind of state has one owner.

| State | Owner | Examples |
| --- | --- | --- |
| A page's data on first render | Server Components (Prisma) | feeds, tone pages, profiles, lists |
| Server data that changes while a page is open | TanStack Query (`lib/queries/*`) | unread count, practice passages, quick search, gear search |
| Server writes from a control | `useMutation`, optimistic with rollback | votes, bookmarks, saves, follows, joins, ladder takes |
| One interactive tool's working copy | Zustand store per instance (`lib/stores/rig-store.ts`) | the analysis editor's amp, pickup, pedals |
| Device preferences | Zustand `persist` (`lib/stores/preferences.ts`) | metronome tempo/meter/volume, gear profile, MIDI setup |
| Shareable views | URL search params | filters, sort, compare `a`/`b`, the sound map's `sound`, practice `tone`, `passage`, `riff` and `work` |
| Everything else | component state | open menus, hover, play state |

Rules that keep these from overlapping:

- **No second copy of a server list.** Infinite lists render the server's first
  page and append; they aren't mirrored into the query cache.
- **Query keys start with the user** (`["user", id, …]`), and AppShell keys the
  `QueryProvider` by user id, so a different account starts from an empty cache.
- **Mutations on one target share a `scope`**, so fast taps run in order instead
  of racing; the UI flips immediately and rolls back if the server refuses.
- **Rig stores are created per editor**, never module-global, so two editors,
  two users or two server requests can't share one. Every view of the rig
  (knobs, EQ curve, signal chain, pedalboard, audio preview) reads
  the same store; saving reads `store.getState()`.
- **Preferences hydrate after mount** (`skipHydration`), so server HTML always
  matches, and stored values are sanitized: localStorage is user-editable.
  They hold nothing account-specific, so they're per device, not per user.

## Audio

- **Amp Studio** keeps the sound in a per-page store (`createStudioStore`) and
  the audio graph in `lib/studio/audio.ts`; `useStudioAudio` connects them
  ([Amp Studio audio](amp-studio-audio.md) explains the engine). The
  landing page mounts the same pair (`components/landing/Sound.tsx`) and hands
  its sound to the Studio in the address, `/studio#sound=…`
  (`lib/studio/handoff.ts`). The part after `#` never reaches the server, is
  checked like any saved patch, and is removed once read.
- **Playing a tone from anywhere else** uses one engine for the whole app
  (`lib/listen.ts`), because only one tone sounds at a time.
- **The analysis preview is EQ only** (bass, mids, treble, presence). Gain turns
  the knob but isn't audible there: distorting a finished mix wouldn't be an
  honest amp preview.
