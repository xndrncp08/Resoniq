import Link from "next/link";
import Icon from "@/components/icons/Icon";
import { compact, ManagedCreatorBadge, Provenance, words } from "@/components/app/ui";
import type { ToneView } from "@/lib/tones";

/** The signal path in words: "Big Muff Pi, BigSky into OR15". Stages inside one multi-effects unit go by what they do: "Overdrive, Delay into TANK-G". */
export function chainText(tone: Pick<ToneView, "declared" | "inferred">) {
  const amp = tone.declared?.amp?.ref?.model ?? tone.inferred?.amp.model;
  const pedals = (tone.declared?.chain ?? []).filter((b) => b.enabled).map((b) => (b.ref && b.ref.model !== amp ? b.ref.model : words(b.category)));
  const shown = pedals.length > 3 ? [...pedals.slice(0, 3), `${pedals.length - 3} more`] : pedals;
  return [shown.join(", "), amp].filter(Boolean).join(" into ");
}

/** One tone in a list: name and maker, what it runs through, where the settings come from, how many saved it. */
export default function ToneRow({ tone }: { tone: ToneView }) {
  return (
    <Link href={`/t/${tone.id}`} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-3 font-body hover:bg-surface md:grid-cols-[24px_minmax(0,1.1fr)_minmax(0,1.3fr)_190px_64px]">
      <Icon name={tone.declared?.instrument?.kind === "BASS" ? "bass" : "guitar"} size={20} className="row-span-2 self-start text-muted md:row-span-1 md:self-center" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold">
          <span className="truncate">{tone.name}</span>
          {tone.visibility !== "PUBLIC" && <Icon name={tone.visibility === "PRIVATE" ? "lock" : "link"} size={14} className="shrink-0 text-muted" title={tone.visibility === "PRIVATE" ? "Private" : "Unlisted"} />}
        </span>
        <span className="block truncate text-[13px] text-muted">
          {tone.anonymous ? tone.author.name : `@${tone.author.handle}`}
          {tone.remixOf && `, remix of ${tone.remixOf.name} by ${tone.remixOf.anonymous ? tone.remixOf.author.name : `@${tone.remixOf.author.handle}`}`}
        </span>
      </span>
      <span className="order-last col-start-2 col-end-4 truncate text-[13px] text-ink-dim md:order-none md:col-auto md:text-sm">{chainText(tone)}</span>
      <span className="hidden flex-col md:flex">
        {tone.origin === "generated" ? <Provenance kind="generated" /> : tone.declared && <Provenance kind="declared" />}
        {tone.inferred && <Provenance kind="inferred" edited={tone.recipeEdited} />}
        {tone.author.managedCreator && tone.origin !== "generated" && <ManagedCreatorBadge />}
      </span>
      <span className="flex items-center justify-end gap-1 text-[13px] tabular-nums text-muted" title={`${tone.saveCount} saves, ${tone.remixCount} remixes`}><Icon name="bookmark" size={14} />{compact(tone.saveCount)}</span>
    </Link>
  );
}

export function ToneRows({ tones }: { tones: ToneView[] }) {
  return <div className="rows border-y border-line">{tones.map((t) => <ToneRow key={t.id} tone={t} />)}</div>;
}
