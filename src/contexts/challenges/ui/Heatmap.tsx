import { postPath } from "@/contexts/reading/domain/post";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { type ChallengeDetail, cells, type DayState } from "../domain/challenges";
import type { Plan } from "../domain/plan";
import { dayLook } from "./dayLook";

const box = "block size-4 rounded-[var(--radius-xs)] border";
const LEGEND: DayState[] = ["done", "late", "partial", "missed", "today", "future", "rest", "frozen", "paused"];

type Props = { challenge: ChallengeDetail; plan?: Plan; onOpen?: (day: number) => void };

/** One square per day: it opens that day of the plan, else its story. */
export function Heatmap({ challenge, plan, onOpen }: Props) {
  const t = useT();
  const planned = new Set(plan?.days.map((d) => d.day));
  const all = cells(challenge, plan);
  const present = new Set(all.map((c) => c.state));
  return (
    <>
      <ol aria-label={t("challenge.heatmap")} className="flex flex-wrap gap-1">
        {all.map((c) => {
          const label = [c.n ? t("challenge.cell", { n: c.n, date: c.date }) : c.date, c.entry ? c.entry.title : t(`challenge.state.${c.state}`)].join(": ");
          const look = cn(box, dayLook[c.state]);
          return (
            <li key={c.date}>
              {onOpen && planned.has(c.n) ? (
                <button type="button" aria-label={label} title={label} className={cn(look, "cursor-pointer hover:opacity-70")} onClick={() => onOpen(c.n)} />
              ) : c.entry ? (
                // biome-ignore lint/a11y/useAnchorContent: a heatmap square; aria-label names it
                <a href={postPath(c.entry)} aria-label={label} title={label} className={cn(look, "hover:opacity-70")} />
              ) : (
                <span role="img" aria-label={label} title={label} className={look} />
              )}
            </li>
          );
        })}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
        {LEGEND.filter((s) => present.has(s)).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={cn(box, "size-3", dayLook[s])} aria-hidden />
            {t(`challenge.state.${s}`)}
          </li>
        ))}
      </ul>
    </>
  );
}
