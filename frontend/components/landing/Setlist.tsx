import Link from "next/link";
import Poster from "@/components/landing/Poster";

const SONGS = [
  { href: "/riffs", title: "Record the riff", text: "Every take kept, on your phone or your laptop." },
  { href: "/write", title: "Write the song", text: "Chords over lyrics, with every earlier version." },
  { href: "/practice", title: "Learn the hard bit", text: "Loop a passage and slow it down. The pitch stays put." },
  { href: "/analyze", title: "Chase a tone", text: "Upload a recording, get amp and pedal settings to start from." },
  { href: "/musicians?instrument=drums", title: "Find a drummer", text: "Or a singer, or a horn section, and what they're looking for." },
  { href: "/gigs", title: "Play the gig", text: "A setlist you can read from the mic, turned by a footswitch." },
  { href: "/music", title: "Put it out", text: "Released with a credit for everyone who played on it." },
];

/** Everything else Resoniq does, as the sheet of paper taped to the stage floor: riff first, release last. */
export default function Setlist() {
  return (
    <section id="set" aria-labelledby="set-h" className="floor">
      <div className="sheet">
        <span aria-hidden className="tape tape-a" /><span aria-hidden className="tape tape-b" />
        <Poster id="set-h" lines={["The rest", "of the set"]} className="poster-set" />
        <ol className="songs">
          {SONGS.map((s) => (
            <li key={s.href}>
              <Link href={s.href}><span className="song">{s.title}</span><span className="song-note">{s.text}</span></Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
