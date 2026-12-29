import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import Icon, { type IconName } from "@/components/icons/Icon";
import AvatarImage from "@/components/app/AvatarImage";
import { onSet, painted, paintFor } from "@/components/rig/worlds";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "key-primary bg-ink text-bg hover:bg-white",
  secondary: "key-secondary bg-surface-2 text-ink hover:bg-surface-3",
  ghost: "key-ghost text-ink-dim hover:bg-surface-2 hover:text-ink",
  danger: "text-danger hover:bg-danger/10",
};
const SIZES: Record<Size, string> = {
  sm: "h-8 gap-1.5 px-3 text-[13px]",
  md: "h-10 gap-2 px-4 text-sm",
  lg: "h-12 gap-2 px-5 text-[15px]",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", extra = "") {
  return `tap-clean inline-flex shrink-0 select-none items-center justify-center rounded-[7px] font-body font-bold transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:bg-surface-2 disabled:text-muted ${VARIANTS[variant]} ${SIZES[size]} ${extra}`;
}

export function Button({
  variant,
  size,
  icon,
  className = "",
  children,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; icon?: IconName }) {
  return (
    <button type="button" className={buttonClass(variant, size, className)} {...props}>
      {icon && <Icon name={icon} size={size === "sm" ? 16 : 18} />}
      {children}
    </button>
  );
}

export function LinkButton({
  variant,
  size,
  icon,
  className = "",
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size; icon?: IconName }) {
  return (
    <Link className={buttonClass(variant, size, className)} {...props}>
      {icon && <Icon name={icon} size={size === "sm" ? 16 : 18} />}
      {children}
    </Link>
  );
}

/** Icon-only button: always labelled for screen readers. */
export function IconButton({
  icon,
  label,
  active = false,
  size = 40,
  className = "",
  ...props
}: Omit<ComponentProps<"button">, "children"> & { icon: IconName; label: string; active?: boolean; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`tap-clean inline-flex shrink-0 items-center justify-center rounded-md transition-colors ${active ? "text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"} ${className}`}
      style={{ width: size, height: size }}
      {...props}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </button>
  );
}

export function Avatar({ user, size = 40, className = "" }: { user: { name: string | null; handle: string; image: string | null }; size?: number; className?: string }) {
  const initials = (user.name ?? user.handle).replace(/^u_/, "").slice(0, 2).toUpperCase();
  // The same colour every time, so people without photos can still be told apart.
  const initialsBadge = (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-body font-extrabold [font-variation-settings:"wdth"_75] before:content-[attr(data-initials)] ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.42, ...painted(paintFor(user.handle)) }}
      data-initials={initials}
    />
  );
  return user.image ? (
    <AvatarImage src={user.image} size={size} className={`shrink-0 rounded-full object-cover ${className}`} fallback={initialsBadge} />
  ) : (
    initialsBadge
  );
}

/** A small coloured square saying what kind of thing this is. */
export function Mark({ paint, icon, letter, size = 36 }: { paint: string; icon?: IconName; letter?: string; size?: number }) {
  return <span aria-hidden className="mark" style={{ width: size, height: size, fontSize: size * 0.56, ...painted(paint) }}>{icon ? <Icon name={icon} size={Math.round(size * 0.56)} /> : letter?.slice(0, 1).toUpperCase()}</span>;
}

/** An on/off setting. The button is the 44px touch target; the track inside keeps its shape on phones. */
export function Switch({ on, className = "", ...props }: { on: boolean } & Omit<ComponentProps<"button">, "type" | "role" | "children">) {
  return (
    <button {...props} type="button" role="switch" aria-checked={on} className={`-m-2 flex h-11 w-[60px] shrink-0 items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-50 ${className}`}>
      <span className={`flex h-6 w-11 items-center rounded-full border p-0.5 transition-colors ${on ? "border-success bg-success" : "border-line-strong bg-surface-3"}`}>
        <span className={`h-[18px] w-[18px] rounded-full transition-transform motion-reduce:transition-none ${on ? "translate-x-5 bg-bg" : "bg-ink"}`} />
      </span>
    </button>
  );
}

/** A small attribute (instrument, genre). Not a control: nothing about it looks pressable. */
export function Chip({ children, active = false, icon, className = "" }: { children: ReactNode; active?: boolean; icon?: IconName; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-body text-[13px] ${active ? "bg-surface-3 text-ink" : "bg-surface-2 text-ink-dim"} ${className}`}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}

const PROVENANCE = {
  declared: { icon: "declared", text: "Creator declared", title: "Gear the creator says they used" },
  inferred: { icon: "inferred", text: "Resoniq inferred", title: "Estimated from the audio by Resoniq's analysis: a heuristic closest match, not a verified rig" },
  generated: { icon: "knob", text: "Resoniq-generated", title: "Suggested starting settings written by Resoniq. Not taken from a recording, and not tested on the listed gear." },
} as const;

/**
 * The provenance label that runs through the whole product: what the creator
 * declared about their rig versus what Resoniq's analysis inferred. The icon
 * and the words carry it, so it stays quiet enough to appear on every tone.
 */
export function Provenance({ kind, edited = false, className = "" }: { kind: keyof typeof PROVENANCE; edited?: boolean; className?: string }) {
  const p = PROVENANCE[kind];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-body text-[13px] text-muted ${className}`} title={p.title}>
      <Icon name={p.icon} size={14} /> {kind === "inferred" && edited ? "Inferred, then adjusted" : p.text}
    </span>
  );
}

export function ManagedCreatorBadge() {
  return <span className="whitespace-nowrap font-body text-[13px] text-muted" title="An editorial demo identity owned and operated by Resoniq, not an independent musician.">Resoniq-managed</span>;
}

export function EmptyState({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 border-t border-line py-10">
      <Icon name={icon} size={32} className="text-muted" />
      <h2 className="head">{title}</h2>
      {children && <div className="max-w-md font-body text-[15px] text-ink-dim">{children}</div>}
      {action}
    </div>
  );
}

export function Spinner({ size = 18, className = "" }: { size?: number; className?: string }) {
  return <span aria-hidden className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} style={{ width: size, height: size }} />;
}

export type TabItem = { href: string; label: string; active: boolean; count?: number };

/** Route-driven tabs (each tab is a link), so state lives in the URL. A line marks the current one. */
export function Tabs({ items, label, className = "" }: { items: TabItem[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={`scrollbar-none flex gap-6 overflow-x-auto ${className}`}>
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          scroll={false}
          className={`flex h-11 shrink-0 items-center whitespace-nowrap border-b-[3px] font-body text-[15px] transition-colors -outline-offset-2 ${t.active ? "border-ink font-bold text-ink" : "border-transparent text-muted hover:text-ink"}`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-sm font-normal tabular-nums text-muted">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** The strip above a list: views on the left, sorting and filters on the right. */
export function Toolbar({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line ${className}`}>{children}</div>;
}

/**
 * A page's name on its area's colour, with that area's equipment beside it (components/app/app.css).
 * A thing with a colour of its own passes it as `paint`. Long names take the equipment's room.
 */
export function PageHeader({ title, children, actions, search, paint }: { title: string; children?: ReactNode; actions?: ReactNode; search?: ReactNode; paint?: string }) {
  const set = paint ? onSet(paint) : undefined;
  return (
    <header className="band font-body" {...set} style={{ ...lengthOf(title), ...set?.style }}>
      {!paint && title.length <= 16 && <span aria-hidden className="band-art" />}
      <h1 className="title">{title}</h1>
      {(children || actions || search) && (
        <div className="band-row">
          {children && <div>{children}</div>}
          {search}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
    </header>
  );
}

/** Lets poster lettering fit a name to its space. */
export const lengthOf = (name: string) => ({ "--n": Math.max(6, name.length) }) as CSSProperties;

/** Up one level, above a detail page's title. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="-ml-1 mb-2 inline-flex h-9 items-center gap-1 rounded-md pr-2 font-body text-sm text-muted hover:text-ink"><Icon name="chevron-left" size={16} /> {children}</Link>;
}

export function SectionHead({ title, href, label = "See all" }: { title: ReactNode; href?: string; label?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="head">{title}</h2>
      {href && <Link href={href} className="link font-body text-sm">{label}</Link>}
    </div>
  );
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "3h", "2d": compact relative time with the full timestamp on hover. */
export function shortAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "now";
  for (const [unit, size] of UNITS) if (s >= size) return `${Math.floor(s / size)}${unit === "month" ? "mo" : unit[0]}`;
  return "now";
}

export function TimeAgo({ iso, className = "" }: { iso: string; className?: string }) {
  return (
    <time dateTime={iso} title={new Date(iso).toLocaleString()} className={className} suppressHydrationWarning>
      {shortAgo(iso)}
    </time>
  );
}

export { words } from "@/lib/words";

/** How big a community is, without announcing that nobody has joined yet. */
export const communitySize = (c: { memberCount: number; postCount: number }) =>
  c.memberCount ? `${compact(c.memberCount)} member${c.memberCount === 1 ? "" : "s"}` : c.postCount ? `${compact(c.postCount)} post${c.postCount === 1 ? "" : "s"}` : "New";

export const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
