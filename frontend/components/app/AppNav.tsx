"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useRef, type MouseEvent } from "react";
import Icon, { type IconName } from "@/components/icons/Icon";
import { Avatar, buttonClass } from "@/components/app/ui";
import { usePulse, type Pulse } from "@/lib/queries/notifications";

export type NavUser = { id: string; handle: string; name: string | null; image: string | null; isStaff: boolean } | null;
type Item = { href: string; label: string; match?: string[] };
type Area = Item & { icon: IconName; pages?: Item[] };

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
const isActive = (pathname: string, item: Item) => [item.href, ...(item.match ?? [])].some((h) => under(pathname, h));

/**
 * Five areas, and the pages inside each. An area's pages only show while you
 * are in it, so there are never more than five places to choose between.
 */
const AREAS: Area[] = [
  { href: "/feed", label: "Feed", icon: "feed", match: ["/p"] },
  {
    href: "/explore", label: "Discover", icon: "explore", match: ["/search", "/tag"],
    pages: [
      { href: "/explore", label: "Overview", match: ["/search", "/tag"] },
      { href: "/music", label: "Music" },
      { href: "/musicians", label: "Musicians" },
      { href: "/c", label: "Communities" },
      { href: "/gear", label: "Gear" },
    ],
  },
  { href: "/studio", label: "Studio", icon: "amp" },
  {
    href: "/tones", label: "Tones", icon: "tone", match: ["/t"],
    pages: [
      { href: "/tones", label: "Browse", match: ["/t"] },
      { href: "/library", label: "Your tones" },
      { href: "/analyze", label: "Analyze a song" },
      { href: "/compare", label: "Compare" },
    ],
  },
  {
    href: "/workspace", label: "Workspace", icon: "vault",
    pages: [
      { href: "/workspace", label: "Overview" },
      { href: "/riffs", label: "Riffs" },
      { href: "/write", label: "Songs" },
      { href: "/projects", label: "Projects", match: ["/rooms"] },
      { href: "/gigs", label: "Setlists" },
      { href: "/practice", label: "Practice" },
    ],
  },
];
const areaOf = (pathname: string) => AREAS.find((a) => isActive(pathname, a) || a.pages?.some((p) => isActive(pathname, p)));

const account = (user: NonNullable<NavUser>): (Item & { icon: IconName })[] => [
  { href: `/u/${user.handle}`, label: "Profile", icon: "user" },
  { href: "/bookmarks", label: "Bookmarks", icon: "bookmark" },
  { href: "/settings", label: "Settings", icon: "settings" },
  ...(user.isStaff ? [{ href: "/admin", label: "Control center", icon: "shield" as const }] : []),
];

// Popovers don't close on client-side navigation, so any link click inside one closes it.
const closeOnLink = (e: MouseEvent<HTMLElement>) => {
  if ((e.target as HTMLElement).closest("a")) e.currentTarget.hidePopover();
};

function InboxLink({ href, icon, label, count, pathname }: { href: string; icon: IconName; label: string; count: number; pathname: string }) {
  const active = under(pathname, href);
  return (
    <Link href={href} aria-label={count ? `${label}, ${count} unread` : label} title={label} aria-current={active ? "page" : undefined} className={`relative flex h-11 w-10 items-center justify-center rounded-md sm:w-11 ${active ? "text-ink" : "text-muted hover:text-ink"}`}>
      <Icon name={icon} size={20} />
      {!!count && <span aria-hidden className="absolute right-1.5 top-2 h-2 w-2 rounded-full bg-copper ring-2 ring-bg" />}
    </Link>
  );
}

/** The one frame for the whole app: areas and account on top, the current area's pages below, and the areas again as thumb-reach tabs on phones. */
export default function AppNav({ user, pulse: initialPulse }: { user: NavUser; pulse: Pulse }) {
  const pathname = usePathname();
  const pulse = usePulse(user?.id ?? null, initialPulse);
  const area = areaOf(pathname);
  const pages = useRef<HTMLElement>(null);
  // The row of pages can be wider than a phone: bring the current one into view.
  useEffect(() => {
    const row = pages.current?.getBoundingClientRect();
    const link = pages.current?.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    if (row && link) pages.current!.scrollLeft += link.left - row.left - (row.width - link.width) / 2;
  }, [pathname]);
  return (
    <>
      <header className="frame sticky top-0 z-40 border-b border-line bg-bg">
        <div className="flex h-14 items-center gap-1 md:gap-4">
          <Link href="/feed" className="mr-auto flex items-center gap-2.5 rounded-md md:mr-4" aria-label="Resoniq feed">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/mark.svg" alt="" width={28} height={28} />
            <span className="hidden font-display text-[17px] font-semibold min-[400px]:inline">Resoniq</span>
          </Link>
          <nav aria-label="Main" className="mr-auto hidden h-full gap-6 md:flex">
            {AREAS.map((a) => (
              <Link key={a.href} href={a.href} aria-current={a === area ? "page" : undefined} className={`flex h-full items-center border-b-2 pt-0.5 font-body text-[15px] transition-colors -outline-offset-4 ${a === area ? "border-copper font-semibold text-ink" : "border-transparent font-medium text-muted hover:text-ink"}`}>
                {a.label}
              </Link>
            ))}
          </nav>
          <form action="/search" role="search" aria-label="All of Resoniq" className="relative hidden lg:block">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input name="q" aria-label="Search Resoniq" placeholder="Search" className="h-9 w-52 rounded-md bg-surface-2 pl-9 pr-3 font-body text-sm" />
          </form>
          <Link href="/search" aria-label="Search" title="Search" className="flex h-11 w-10 items-center justify-center rounded-md text-muted hover:text-ink sm:w-11 lg:hidden"><Icon name="search" size={20} /></Link>
          {user ? (
            <div className="flex items-center">
              <InboxLink href="/messages" icon="comment" label="Messages" count={pulse.messages} pathname={pathname} />
              <InboxLink href="/notifications" icon="bell" label="Notifications" count={pulse.notifications} pathname={pathname} />
              <Link href="/new" aria-label="Share something" className={buttonClass("primary", "sm", "mx-1.5 max-sm:h-9 max-sm:w-9 max-sm:px-0 sm:mx-2")}><Icon name="plus" size={16} /><span className="hidden sm:inline">Share</span></Link>
              <button type="button" popoverTarget="account-menu" aria-label="Account menu" className="flex h-11 w-10 items-center justify-end rounded-md"><Avatar user={user} size={30} /></button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <Link href="/login" className={buttonClass("ghost", "sm")}>Sign in</Link>
              <Link href="/signup" className={buttonClass("primary", "sm")}>Join</Link>
            </div>
          )}
        </div>
      </header>
      {user && (
        <div id="account-menu" popover="auto" onClick={closeOnLink} className="fixed inset-auto right-4 top-[60px] m-0 w-60 rounded-lg bg-surface-2 p-1.5 text-ink shadow-panel min-[1260px]:right-[calc((100vw-1200px)/2)]">
          <p className="px-3 pb-2 pt-1.5 font-body text-sm"><span className="block truncate font-semibold">{user.name ?? user.handle}</span><span className="block truncate text-muted">@{user.handle}</span></p>
          <nav aria-label="Account" className="border-t border-line pt-1.5">
            {account(user).map((i) => (
              <Link key={i.href} href={i.href} aria-current={isActive(pathname, i) ? "page" : undefined} className="flex h-10 items-center gap-3 rounded-md px-3 font-body text-[15px] text-ink-dim hover:bg-surface-3 hover:text-ink"><Icon name={i.icon} size={18} /> {i.label}</Link>
            ))}
            <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="flex h-10 w-full items-center gap-3 rounded-md px-3 font-body text-[15px] text-ink-dim hover:bg-surface-3 hover:text-ink"><Icon name="logout" size={18} /> Sign out</button>
          </nav>
        </div>
      )}
      {area?.pages && (
        <div className="frame border-b border-line">
          <nav ref={pages} aria-label={area.label} className="scrollbar-none -mx-4 flex gap-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {area.pages.map((p) => {
              const active = isActive(pathname, p);
              return <Link key={p.href} href={p.href} aria-current={active ? "page" : undefined} className={`flex h-11 shrink-0 items-center font-body text-sm transition-colors -outline-offset-2 ${active ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}>{p.label}</Link>;
            })}
          </nav>
        </div>
      )}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {AREAS.map((a) => (
            <Link key={a.href} href={a.href} aria-current={a === area ? "page" : undefined} className={`tap-clean relative flex h-14 flex-col items-center justify-center gap-1 font-body text-xs -outline-offset-2 ${a === area ? "font-semibold text-ink" : "text-muted"}`}>
              {a === area && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 bg-copper" />}
              <Icon name={a.icon} size={21} />
              {a.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
