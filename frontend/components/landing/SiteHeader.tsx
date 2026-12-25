import Link from "next/link";
import { LinkButton } from "@/components/app/ui";

const LINKS = [["Studio", "/studio"], ["Tones", "/tones"], ["Music", "/music"], ["Musicians", "/musicians"], ["Practice", "/practice"]];

/** The header outside the app frame. On the sign-in pages (`bare`) it's only the way home. */
export default function SiteHeader({ signedIn = false, bare = false }: { signedIn?: boolean; bare?: boolean }) {
  return (
    <header className="frame sticky top-0 z-40 border-b border-line bg-bg">
      <div className="flex h-14 items-center gap-4">
        <Link href="/" className="mr-auto flex items-center gap-2.5 rounded-md md:mr-4" aria-label="Resoniq home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.svg" alt="" width={28} height={28} />
          <span className="font-display text-[17px] font-semibold">Resoniq</span>
        </Link>
        {!bare && (
          <>
            <nav aria-label="Main" className="mr-auto hidden gap-6 font-body text-[15px] md:flex">
              {LINKS.map(([label, href]) => <Link key={href} href={href} className="py-2 text-ink-dim hover:text-ink">{label}</Link>)}
            </nav>
            {signedIn ? <LinkButton href="/feed" variant="primary" size="sm">Open Resoniq</LinkButton> : (
              <div className="flex items-center gap-1">
                <LinkButton href="/login" variant="ghost" size="sm">Sign in</LinkButton>
                <LinkButton href="/signup" variant="primary" size="sm">Join free</LinkButton>
              </div>
            )}
          </>
        )}
      </div>
    </header>
  );
}
