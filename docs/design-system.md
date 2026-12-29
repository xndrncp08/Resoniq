# Resoniq design system

Resoniq looks like the room a guitarist plays in: warm black cabinets, equipment
you recognise, and colour that comes from the gear. Tokens live in
`frontend/app/globals.css` (`@theme`); Tailwind v4 generates the utilities
(`bg-surface-2`, `text-muted`, …). Code that can't read CSS variables (canvas,
share images, the crash screen) uses `lib/design-tokens.ts`; keep the two the same.

## Colour

**The equipment sets the colour.** Each amp has a world (`WORLDS` in
`components/rig/worlds.ts`), and it is the same one on the landing page, in the
Studio and on every tone that uses the amp. Each area of the app has a piece of
gear and a colour, set by `[data-area]` in `components/app/app.css`:

| Area | Colour | Gear |
| --- | --- | --- |
| Feed | `#C92A06` | Strings over a pickup |
| Discover | `#F7B500`, black lettering | Pedals |
| Studio | `#7A1128` in the menu; the amp you choose on the page | The whole rig |
| Tones | `#0F5040` | A Juniper amp |
| Workspace | `#1A37BA` | A microphone on a speaker |

People and communities have no gear of their own, so `paintFor(name)` always gives
the same name the same colour. Wrap anything on a coloured ground in `onSet(color)`
or `painted(color)`: they pick black or white lettering that stays above 4.5:1.

Colour comes in large, flat blocks (a page's band, a tile, a ticket), never as a
tint, a border glow or a gradient behind text. Between them the page is neutral:

| Token | Value | Job |
| --- | --- | --- |
| `bg-0` | `#0B0A09` | Wells: inputs, meters |
| `bg` | `#141210` | The page |
| `surface`, `surface-2`, `surface-3` | `#1F1C19`, `#2B2723`, `#3A352F` | Panels, controls, raised controls |
| `line`, `line-strong` | `#2E2A26`, `#6B645A` | Hairlines, waveforms at rest |
| `ink`, `ink-dim`, `muted` | `#F4F1EA`, `#D0CBC1`, `#A8A197` | Text, primary to tertiary; `ink` is also the primary button |
| `copper` | `#FF8A3D` | **Position only:** a knob pointer, a playhead, an unread dot |
| `signal` | `#4FD3B8` | **Sound you can hear now:** meters, live levels, the lead |
| `amber`, `danger`, `success` | `#F7B500`, `#FF8F86`, `#7CCB9A` | Status, always beside words |

## Type

One bundled variable family, Archivo, worked across its width axis:

- `.title`: a page's or a sound's name. Narrow, very heavy, and sized by the length of the name (`--n`, set by `lengthOf`) so it fills its line like a poster.
- `.head`: a section's name. `.name`: the name of one thing in a list.
- `font-body`: everything you read.
- `.legend` (condensed): the name under a control, where space is the width of a knob.

Details are 13px `text-muted`, joined with commas. Numbers that change use
`tabular-nums`. `font-code` is only for lyrics with chords and raw data, where
characters must line up.

## Layout

- `PageHeader` opens every page. Inside an area it is a `.band`: the area's colour from edge to edge, the title, one sentence only when the title isn't enough, and the area's gear.
- `.frame` gives every page the same left edge and a 1200px measure; a `.bleed` child (Amp Studio) spans the window.
- Things you'd pick by eye are blocks: `ToneTiles` for sounds, `.slabs` for communities, players and tools. Things you'd scan are `.rows`: hairlines, no boxes. `.panel` groups *controls*, never content.
- Radii are 7 to 8px. Only avatars, knobs, play buttons and dots are round.
- Reading text stops at about 68 characters.

`app.css`, `tile.css` and `globals.css` rules outside a layer beat Tailwind's
utilities, so `hidden` or `flex` on a `.tile` or `.thumb` does nothing: put the
change in the stylesheet. Never give a class the name of a Tailwind utility.

## Choosing a control

| Need | Use |
| --- | --- |
| The main action, one per view | `Button variant="primary"` |
| Other actions | `Button` (default), `variant="ghost"` when quiet, `variant="danger"` for destructive |
| Switch between views or modes of the same thing | `.segmented` |
| Choose one or several from a set (instruments, genres, post types) | `.option` |
| Turn one setting on or off | `Switch` in `components/app/ui.tsx` |
| Filter or navigate by URL | `Tabs`, or `LinkSelect` when there are many values |
| A continuous value | A knob or fader in Amp Studio; `input[type=range]` elsewhere (styled globally as a fader) |
| More actions than fit | A `popover` menu, not a longer row of buttons |

`.segmented` and `.option` take their selected look from `aria-pressed`,
`aria-checked` or `aria-current`, so what is drawn and what is announced can't
disagree.

## Components

- `components/app/ui.tsx`: `Button`, `LinkButton`, `IconButton` (always labelled), `Avatar`, `Mark`, `Chip`, `Tabs`, `Provenance`, `EmptyState`, `PageHeader`, `BackLink`, `SectionHead`, `TimeAgo`
- `components/tone/ToneTile.tsx`: a sound as its amp, in its colour. `ListenButton` plays it
- `components/app/Dialog.tsx`: modal on desktop, bottom sheet on phones; focus trap and Escape
- `components/icons/Icon.tsx`: the icon set, drawn from real hardware on a 24px grid, decorative by default
- `components/studio/controls.tsx`, `hardware.tsx`, `looks.ts`: knobs, switches, meters, and the flat amp and pedal faces used where 3D can't run
- `components/admin`: `Stat`, `BarChart`, `Table`, `Status`, `AdminAction`

`Provenance` is the only way to say where settings came from: declared by the
creator, inferred from a recording, or generated by Resoniq.

## Hearing a tone

Every tone has a play button, wherever it appears. It runs Resoniq's demo riff
through the engine and settings the Studio would open with (`lib/listen.ts`), so
what you hear in a feed is what you get. There is one engine for the whole app:
pressing play on another tone changes the sound under the riff instead of
starting it again, and comes in as loud as the last. Nothing downloads until the first press, leaving the page
stops it, and the ring around the button is the real output level.

## Amp Studio

The rig fills the screen: the amp you chose on its cabinet, with your pedals on
the floor in front, wired in order. Choosing a part of the chain moves the
camera to it. The room takes the amp's colour.

- **The drawing is the control.** `components/studio/scene.ts` draws the rig and says where each knob, switch and fader is on screen. The page puts a real slider or button there, so mouse, touch, keyboard and screen readers all work the same knob. Without 3D (see below) the flat hardware takes its place, with the same controls.
- **Knobs** turn by vertical drag (Shift for fine), arrow keys (Shift for coarse), Page Up/Down, Home and End; double-click resets. The value shows while it changes. Changes ramp in the audio engine, so turning a knob doesn't click.
- **Meters and lamps** show the running audio graph: measured peak and hold in dBFS, the gate closing, the limiter holding the output down, the interface clipping. At rest they show nothing.
- **The tuner** listens to the raw input and mutes the output while it's open.
- **The response curve** is computed by `lib/studio/dsp.ts` from the filters the engine applies. It leaves out drive and pedals, and its caption says so.
- **Honesty.** Models have Resoniq names and are approximations. Nothing is labelled as something the engine doesn't do.

## Navigation

Five areas, the same on desktop and phone (`components/app/AppNav.tsx`):

| Area | Pages |
| --- | --- |
| Feed | For you, Following |
| Discover | Overview, Music, Musicians, Communities, Gear |
| Studio | Amp Studio |
| Tones | Browse, Your tones, Analyze a song, Compare |
| Workspace | Overview, Riffs, Songs, Projects, Setlists, Practice |

Desktop shows areas in the top bar and the area's pages below it; phones move
the areas to a bottom bar. Put a new page in one of these areas instead of
adding a sixth. Today is the top of the feed, not a place of its own. Search,
messages, notifications, Share and the account menu sit on the right. Menus are native `popover` elements.

## Motion

Motion answers a touch or shows what changed; nothing moves on its own except
meters and playheads. Presses, menus and dialogs take 100 to 250ms, ease out.
`prefers-reduced-motion` turns movement off globally, and
`prefers-contrast: more` strengthens lines and secondary text.

## Words

Name things for what they hold ("Riffs", "Setlists"). Buttons say what
happens ("Save practice note"). Empty states say what will be there and offer
one action. No slogans above headings, and no explanation a label could carry.

## Accessibility floor

Text is at least 4.5:1 on every surface it is used on. Touch targets are 44px
on coarse pointers. Focus is a 2px ink outline everywhere. Every knob, fader
and meter has a name, a value and keyboard control. No meaning is carried by
colour alone.

Fixed bars must never cover the focused control: `html` reserves their height with
`scroll-padding-block`. Update it if a bar gets taller.

## The landing page

The landing page is the app's equipment at full size, with its own rules in
`components/landing/landing.css`. The idea is one signal path you play your way
down: six strings, four pedals, an amp, a microphone on a speaker, then the
whole rig, which opens in Amp Studio exactly as you left it.

- **The set is the colour.** Each stop floods the screen with one colour, and each amp brings its own. They live in `worlds.ts`; `tests/landing.test.ts` keeps lettering on them at 4.5:1.
- **Poster type.** `Poster` sets every line to the same measure by mixing Archivo's widths. The hero's letters ride the wave of the string you just played.
- **Black faceplates hold the controls.** Everything the 3D rig does, an ordinary button or slider beside it does too, through the same Studio store and audio engine. The canvas is hidden from assistive technology.
- **Nothing makes a sound until it's asked to.** Moving across the strings is silent until someone taps one, picks a chord or unmutes them.
- **The lead is signal teal**, and brightens with the real output level, as do the rings around the speaker and the valves.

### The 3D rig

`components/rig` is plain three.js, shared by the landing page and the Studio, with
every shape and texture made in code: `parts.ts` builds the gear, `textures.ts` paints it, `scene.ts` lights
it and moves the camera. It loads after the page has, builds in short slices,
stops drawing when nothing moves, and draws fewer pixels if frames run late.

`rig/support.ts` decides whether to draw it at all. Without a graphics card,
with Data Saver on, on very small devices, or if the browser takes the graphics
context away, `public/landing/` has a picture of every stop and every amp. After
changing the rig, photograph it again, then cut the pictures the app uses from
those stills:

```
node scripts/landing-stills.mjs http://localhost:3000
node scripts/rig-cuts.mjs
```

With reduced motion the camera cuts between stops, the strings barely move and
the headline stays still.
