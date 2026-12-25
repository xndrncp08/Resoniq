/** A show's date as a block: weekday, day, month. Stored dates are plain days, so they're read in UTC. */
export default function DateBlock({ date, className = "", style }: { date: string; className?: string; style?: React.CSSProperties }) {
  const d = new Date(`${date.slice(0, 10)}T12:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en", { ...o, timeZone: "UTC" });
  return <time dateTime={date.slice(0, 10)} className={`date ${className}`} style={style}>{part({ weekday: "short" })} <b>{part({ day: "numeric" })}</b> {part({ month: "short" })}</time>;
}
