import { useQuery } from "@tanstack/react-query";
import { MessageSquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/contexts/identity/application/session";
import { postPath } from "@/contexts/reading/domain/post";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { commentCountsQuery } from "../application/social";
import { type ChallengeDetail, cells, type DayState } from "../domain/challenges";
import { doneCount, type Plan, type PlanDay } from "../domain/plan";
import { DayComments } from "./DayComments";
import { DayLogPanel } from "./DayLogPanel";
import { dayLook } from "./dayLook";
import { PlanChecklist } from "./PlanChecklist";
import { RestButton } from "./RestButton";

type Props = { challenge: ChallengeDetail; plan: Plan };
/** A request to show a day; a new object asks again. */
export type Focus = { day: number };

type DayProps = Props & { day: PlanDay; state: DayState; date: string; comments: number; focus: Focus | undefined };

function Day({ challenge: c, plan, day, state, date, comments, focus }: DayProps) {
  const t = useT();
  const { me } = useMe();
  // items are rendered only when open: a year of days is thousands of nodes
  const [open, setOpen] = useState(false);
  const story = c.entries.find((e) => e.n === day.day);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || focus?.day !== day.day) return;
    // the week around the day has to open too
    for (let p: HTMLElement | null = el; p; p = p.parentElement) if (p instanceof HTMLDetailsElement) p.open = true;
    setOpen(true);
    el.scrollIntoView?.({ block: "center" });
  }, [focus, day.day]);
  return (
    <li
      aria-current={day.day === c.stats.today ? "date" : undefined}
      className={cn("border-t border-line px-3 py-2 sm:px-4", day.day === c.stats.today && "bg-surface-2 py-3 shadow-[inset_4px_0_0_0_var(--fg)]")}
    >
      <details ref={ref} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 py-1">
          <span
            className={cn(
              "w-24 shrink-0 rounded-[var(--radius-sm)] border px-2 py-0.5 text-center font-mono text-[12px] tabular-nums",
              day.day === c.stats.today ? "border-transparent bg-inverse font-bold text-on-inverse" : "border-line-strong text-muted",
            )}
          >
            {t("challenge.day", { n: day.day, of: c.days })}
          </span>
          <span
            className={cn("size-3 shrink-0 self-center rounded-[var(--radius-xs)] border", dayLook[state])}
            title={t(`challenge.state.${state}`)}
            aria-hidden
          />
          <span className={day.day === c.stats.today ? "min-w-0 flex-1 font-bold" : "min-w-0 flex-1"}>{day.topic}</span>
          {comments ? (
            <span className="flex items-center gap-1 font-mono text-[12px] text-muted tabular-nums" title={t("challenge.comments")}>
              <MessageSquareIcon className="size-3" aria-hidden />
              {comments}
            </span>
          ) : null}
          <span className="font-mono text-[12px] text-muted tabular-nums">
            {doneCount(day, me ? plan.my_checks : plan.owner_checks)}/{day.items.length}
          </span>
        </summary>
        {open ? (
          <>
            <PlanChecklist challenge={c} plan={plan} day={day} />
            <RestButton challenge={c} date={date} state={state} />
            <DayLogPanel challenge={c} day={day.day} />
            {c.visibility === "public" ? <DayComments challenge={c} day={day.day} /> : null}
          </>
        ) : null}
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
export function PlanList({ challenge: c, plan, focus }: Props & { focus?: Focus }) {
  const t = useT();
  const byDay = new Map(cells(c, plan).map((x) => [x.n, x]));
  const counts = useQuery({ ...commentCountsQuery(c.id), enabled: c.visibility === "public" }).data;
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
      {weeks.map((w) => {
        const current = w.days.some((d) => d.day === c.stats.today);
        return (
          <details
            key={w.days[0]?.day}
            className={cn("mt-4 overflow-hidden rounded-[var(--radius-md)] border", current ? "border-2 border-fg" : "border-line-strong")}
            open={current || weeks.length === 1}
          >
            {/* the week is a filled band, its days are plain rows below it; this week's band is inverted */}
            <summary className={cn("cursor-pointer px-3 py-3 font-display text-lg font-bold sm:px-4", current ? "bg-inverse text-on-inverse" : "bg-surface-2")}>
              {w.title || t("challenge.plan.heading")}
              {current ? (
                <span className="ml-3 rounded-[var(--radius-sm)] border border-current px-2 py-0.5 align-middle font-mono text-[11px] uppercase">
                  {t("challenge.plan.thisWeek")}
                </span>
              ) : null}
            </summary>
            <ol>
              {w.days.map((d) => (
                <Day
                  key={d.day}
                  challenge={c}
                  plan={plan}
                  day={d}
                  state={byDay.get(d.day)?.state ?? "future"}
                  date={byDay.get(d.day)?.date ?? ""}
                  comments={counts?.[d.day] ?? 0}
                  focus={focus}
                />
              ))}
            </ol>
          </details>
        );
      })}
    </section>
  );
}
