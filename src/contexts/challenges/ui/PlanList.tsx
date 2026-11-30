import { useState } from "react";
import { useMe } from "@/contexts/identity/application/session";
import { postPath } from "@/contexts/reading/domain/post";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import type { ChallengeDetail } from "../domain/challenges";
import { doneCount, type Plan, type PlanDay } from "../domain/plan";
import { PlanChecklist } from "./PlanChecklist";

type Props = { challenge: ChallengeDetail; plan: Plan };

function Day({ challenge: c, plan, day }: Props & { day: PlanDay }) {
  const t = useT();
  const { me } = useMe();
  // items are rendered only when open: a year of days is thousands of nodes
  const [open, setOpen] = useState(false);
  const story = c.entries.find((e) => e.n === day.day);
  return (
    <li className="border-t border-line px-3 py-2 sm:px-4">
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 py-1">
          <span
            className={cn(
              "w-24 shrink-0 rounded-[var(--radius-sm)] border px-2 py-0.5 text-center font-mono text-[12px] tabular-nums",
              day.day === c.stats.today ? "border-transparent bg-inverse font-bold text-on-inverse" : "border-line-strong text-muted",
            )}
          >
            {t("challenge.day", { n: day.day, of: c.days })}
          </span>
          <span className={day.day === c.stats.today ? "min-w-0 flex-1 font-bold" : "min-w-0 flex-1"}>{day.topic}</span>
          <span className="font-mono text-[12px] text-muted tabular-nums">
            {doneCount(day, me ? plan.my_checks : plan.owner_checks)}/{day.items.length}
          </span>
        </summary>
        {open ? <PlanChecklist challenge={c} plan={plan} day={day} /> : null}
      </details>
      {story ? (
        <a href={postPath(story)} className="text-sm underline underline-offset-2 hover:text-accent">
          {story.title}
        </a>
      ) : null}
    </li>
  );
}

/** The whole plan, grouped by week with today's week open. */
export function PlanList({ challenge: c, plan }: Props) {
  const t = useT();
  const weeks: { title: string; days: PlanDay[] }[] = [];
  for (const d of plan.days) {
    const last = weeks.at(-1);
    if (last?.title === d.week) last.days.push(d);
    else weeks.push({ title: d.week, days: [d] });
  }
  if (!weeks.length) return null;
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-bold">{t("challenge.plan.heading")}</h2>
      {weeks.map((w) => (
        <details
          key={w.days[0]?.day}
          className="mt-4 overflow-hidden rounded-[var(--radius-md)] border border-line-strong"
          open={w.days.some((d) => d.day === c.stats.today) || weeks.length === 1}
        >
          {/* the week is a filled band, its days are plain rows below it */}
          <summary className="cursor-pointer bg-surface-2 px-3 py-3 font-display text-lg font-bold sm:px-4">{w.title || t("challenge.plan.heading")}</summary>
          <ol>
            {w.days.map((d) => (
              <Day key={d.day} challenge={c} plan={plan} day={d} />
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}
