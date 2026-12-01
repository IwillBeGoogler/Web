import { useQuery } from "@tanstack/react-query";
import { AwardIcon, DownloadIcon, Share2Icon } from "lucide-react";
import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { toast } from "@/shared/ui/toast";
import { logsQuery } from "../application/hooks";
import type { Cell, ChallengeDetail } from "../domain/challenges";
import type { Plan } from "../domain/plan";
import { badges, progress, resultsMarkdown, weekdayStats } from "../domain/results";
import { saveFile, shareCard } from "../infrastructure/shareCard";
import { dayLook } from "./dayLook";

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export function Badges({ bestStreak }: { bestStreak: number }) {
  const t = useT();
  const earned = badges(bestStreak);
  if (!earned.length) return null;
  return (
    <ul aria-label={t("challenge.badges")} className="mt-4 flex flex-wrap gap-2">
      {earned.map((n) => (
        <li key={n} className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-card px-3 py-1 text-sm font-bold">
          <AwardIcon className="size-4 text-accent" aria-hidden />
          {t("challenge.badge", { n })}
        </li>
      ))}
    </ul>
  );
}

/** One bar per weekday: on time, late and missed shares of the finished days. */
export function WeekdayStats({ cells }: { cells: Cell[] }) {
  const t = useT();
  const rows = weekdayStats(cells);
  if (!rows.some((r) => r.done + r.late + r.missed)) return null;
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-bold">{t("challenge.weekdays")}</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((r) => {
          const total = r.done + r.late + r.missed;
          return (
            <li key={r.weekday} className="flex items-center gap-3">
              <span className="w-10 shrink-0 font-mono text-[12px] text-muted">{t(`challenge.weekday.${WEEKDAYS[r.weekday] ?? "mon"}`)}</span>
              <span className="flex h-4 min-w-0 flex-1 gap-px" aria-hidden>
                {(["done", "late", "missed"] as const).map((s) =>
                  r[s] ? <span key={s} className={cn("rounded-[var(--radius-xs)] border", dayLook[s])} style={{ width: `${(r[s] / total) * 100}%` }} /> : null,
                )}
              </span>
              <span className="w-14 shrink-0 text-right font-mono text-[12px] tabular-nums">
                {r.done}/{total}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Download the results, and for the owner share them as a picture. */
export function ResultActions({ challenge: c, plan, cells }: { challenge: ChallengeDetail; plan: Plan | undefined; cells: Cell[] }) {
  const t = useT();
  const { me } = useMe();
  const p = progress(cells);
  const logs = useQuery(logsQuery(c.id, me?.id ?? 0)).data ?? [];
  const minutes = logs.reduce((sum, l) => sum + l.minutes, 0);
  const name = `challenge-${c.id}`;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {minutes ? <p className="w-full text-sm text-muted">{t("challenge.log.total", { n: minutes })}</p> : null}
      {plan?.days.length ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => saveFile(new Blob([resultsMarkdown(c, plan, cells, (s) => t(`challenge.state.${s}`), logs)], { type: "text/markdown" }), `${name}.md`)}
        >
          <DownloadIcon className="size-4" aria-hidden />
          {t("challenge.export")}
        </Button>
      ) : null}
      {me?.id === c.user_id ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            shareCard(
              {
                title: c.title,
                author: c.author,
                lines: [
                  `${t("challenge.stat.done")}: ${p.onTime}/${p.total}`,
                  `${t("challenge.stat.best")}: ${c.stats.best_streak}`,
                  `${t("challenge.learnedShort")}: ${p.learned}/${p.total}`,
                ],
                states: cells.map((x) => x.state),
                url: `${location.origin}/challenges/${c.id}`,
              },
              name,
            ).catch(toast.error)
          }
        >
          <Share2Icon className="size-4" aria-hidden />
          {t("challenge.share")}
        </Button>
      ) : null}
    </div>
  );
}
