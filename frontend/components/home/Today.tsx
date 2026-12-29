import Link from "next/link";
import type { ReactNode } from "react";
import "@/components/home/today.css";
import "@/components/tone/tile.css";
import DateBlock from "@/components/gigs/DateBlock";
import Icon, { type IconName } from "@/components/icons/Icon";
import { Rungs } from "@/components/practice/TempoLadder";
import { painted, WORLDS } from "@/components/rig/worlds";
import ListenButton from "@/components/tone/ListenButton";
import { AmpPicture } from "@/components/tone/ToneTile";
import Skeleton from "@/components/ui/Skeleton";
import { inDays, daysBetween } from "@/lib/local-day";
import { nextRung } from "@/lib/practice";
import { patchFromTone } from "@/lib/studio/from-tone";
import { todayFor } from "@/lib/today";
import { WORK_PAINT } from "@/lib/work";

function Card({ paint, icon, what, name, href, note, children }: { paint: string; icon: IconName; what: string; name: string; href: string; note?: string | null; children?: ReactNode }) {
  return (
    <li style={painted(paint)}>
      <p className="today-what"><Icon name={icon} size={18} /> {what}</p>
      <h3 className="today-name"><Link href={href}>{name}</Link></h3>
      {note && <p className="today-note">{note}</p>}
      {children}
    </li>
  );
}

const Big = ({ icon }: { icon: IconName }) => <Icon name={icon} size={72} strokeWidth={1.25} className="today-foot -ml-1.5 self-start opacity-40" />;

export function TodaySkeleton() {
  return <div aria-hidden className="mb-10"><div className="mb-3 h-7" /><div className="today">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="!rounded-[10px]" />)}</div></div>;
}

/** The first thing on the feed for a member: where to start today. */
export default async function Today({ userId, day }: { userId: string; day: string }) {
  const { practice, show, idea, tone } = await todayFor(userId, day);
  const patch = tone && patchFromTone(tone.tone).patch;
  const p = practice?.passage;
  return (
    <section aria-labelledby="today-h" className="mb-10 font-body">
      <h2 id="today-h" className="head mb-3">Today</h2>
      <ul className="today">
        {show && (
          <Card paint={WORK_PAINT.Setlist} icon="sort" what={inDays(daysBetween(day, show.date))} name={show.name} href={`/gigs/${show.id}`} note={show.readiness ?? `${show.songs} ${show.songs === 1 ? "song" : "songs"}`}>
            <span className="today-foot"><DateBlock date={show.date} /></span>
          </Card>
        )}
        {p ? (
          <Card paint={WORK_PAINT.Practice} icon="clock" what={practice.due ? `Practise at ${nextRung(p.takes, p.targetBpm)}` : "Practised"} name={p.title} href={`/practice?passage=${p.id}`} note={practice.due ? null : "Done for now. Play it again if you like."}>
            <div className="today-foot"><Rungs passage={p} /></div>
          </Card>
        ) : <Card paint={WORK_PAINT.Practice} icon="clock" what="Practice" name="Work a passage up to speed" href="/practice" note="Give it a target tempo and climb a few BPM at a time."><Big icon="clock" /></Card>}
        {idea ? <Card paint={WORK_PAINT[idea.kind]} icon={idea.kind === "Riff" ? "mic" : "edit"} what="Pick it back up" name={idea.title} href={idea.href} note={idea.note}>
            {idea.peaks?.length ? (
              <svg aria-hidden className="today-foot h-14 w-full" viewBox={`0 0 ${idea.peaks.length} 2`} preserveAspectRatio="none">{idea.peaks.map((v, i) => <rect key={i} x={i + 0.15} width={0.7} y={1 - Math.max(0.03, v)} height={Math.max(0.06, v * 2)} fill="currentColor" />)}</svg>
            ) : idea.parts?.length ? (
              <span aria-hidden className="today-foot today-parts">{idea.parts.slice(0, 6).map((n, i) => <span key={i}>{n}</span>)}</span>
            ) : <Big icon={idea.kind === "Riff" ? "mic" : "edit"} />}
          </Card>
          : <Card paint={WORK_PAINT.Riff} icon="mic" what="Riffs" name="Record your first idea" href="/riffs" note="Your phone or laptop mic is enough."><Big icon="mic" /></Card>}
        {tone && patch && (
          <Card paint={WORLDS[patch.amp.model]} icon="amp" what="Tone of the day" name={tone.tone.name} href={`/t/${tone.tone.id}`} note={tone.why}>
            <AmpPicture model={patch.amp.model} className="today-amp" />
            <ListenButton id={tone.tone.id} name={tone.tone.name} patch={patch} />
          </Card>
        )}
      </ul>
    </section>
  );
}
