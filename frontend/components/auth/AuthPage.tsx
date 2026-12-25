import type { ReactNode } from "react";
import Link from "next/link";
import { SETS } from "@/components/rig/worlds";

/** The pages outside the app: the landing page's strings and the way home on one side, one form on the other. */
export default function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:grid-rows-1">
      <header className="h-36 bg-[url(/rig/strings.webp)] bg-cover bg-[position:60%_62%] p-4 md:h-auto md:bg-[url(/landing/strings-tall.webp)] md:bg-bottom md:p-6" style={{ backgroundColor: SETS[0] }}>
        <Link href="/" className="tap-clean inline-flex items-center gap-2.5 rounded-[7px] bg-bg py-1.5 pl-2 pr-3.5" aria-label="Resoniq home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.svg" alt="" width={28} height={28} />
          <span className="font-display text-[17px] font-semibold">Resoniq</span>
        </Link>
      </header>
      <main id="main" className="w-full max-w-sm self-center justify-self-center px-4 pb-16 pt-10 max-md:self-start">{children}</main>
    </div>
  );
}
