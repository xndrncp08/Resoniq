import Link from "next/link";

const LINKS = [["Studio", "/studio"], ["Tones", "/tones"], ["Music", "/music"], ["Musicians", "/musicians"], ["Practice", "/practice"]];

/** The landing page's bar. It has no ground of its own on the set; its lettering turns dark over the bright one. */
export default function Bar({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="bar">
      <div className="bar-in">
        <Link href="/" className="mr-auto flex items-center gap-2.5" aria-label="Resoniq home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.svg" alt="" width={32} height={32} />
          <span className="font-display text-lg font-bold">Resoniq</span>
        </Link>
        <nav aria-label="Main" className="mr-5 hidden gap-6 md:flex">
          {LINKS.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        {signedIn ? <Link href="/feed" className="bar-join">Open Resoniq</Link> : (
          <>
            <Link href="/login" className="bar-quiet px-2 py-2 text-[0.9375rem] font-semibold">Sign in</Link>
            <Link href="/signup" className="bar-join">Join free</Link>
          </>
        )}
      </div>
    </header>
  );
}
