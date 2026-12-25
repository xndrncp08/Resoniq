import Link from "next/link";
import { CookieSettingsButton } from "@/components/consent/Consent";

const LINKS = [["/", "About"], ["/privacy", "Privacy"], ["/cookies", "Cookies"], ["/terms", "Terms"], ["/copyright", "Copyright"], ["/appeals", "Appeals"], ["/credits", "Credits"]];

/** Legal and help links, once, at the end of every page. */
export default function SiteLinks({ className = "" }: { className?: string }) {
  return (
    <footer className={`frame border-t border-line pt-5 ${className}`}>
      <p className="flex flex-wrap items-center gap-x-5 font-body text-[13px] text-muted [&>*]:min-h-0 [&>*]:py-1.5">
        {LINKS.map(([href, text]) => <Link key={href} href={href} className="hover:text-ink">{text}</Link>)}
        <CookieSettingsButton className="hover:text-ink" />
      </p>
      <p className="mt-3 max-w-3xl font-body text-[13px] text-muted">Brand and model names identify gear only. Resoniq isn&apos;t affiliated with any manufacturer.</p>
    </footer>
  );
}
