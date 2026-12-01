import { Link } from "@tanstack/react-router";
import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import type { ChallengeDetail } from "../domain/challenges";
import { doneCount, type Plan } from "../domain/plan";
import { PlanChecklist } from "./PlanChecklist";

/** What to do today; nothing outside the challenge or without a plan for the day. */
export function TodayPlan({ challenge: c, plan }: { challenge: ChallengeDetail; plan: Plan }) {
  const t = useT();
  const { me } = useMe();
  const day = plan.days.find((d) => d.day === c.stats.today);
  if (!day || c.stats.paused) return null;
  const own = me?.id === c.user_id;
  return (
    <section className="panel mt-8 p-4" aria-labelledby="plan-today">
      <p className="kicker">
        {t("challenge.plan.today")} · {t("challenge.day", { n: day.day, of: c.days })}
      </p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="plan-today" className="font-display text-xl font-bold">
          {day.topic}
        </h2>
        <span className="font-mono text-[12px] text-muted tabular-nums">
          {t("challenge.plan.progress", { done: doneCount(day, me ? plan.my_checks : plan.owner_checks), total: day.items.length })}
        </span>
      </div>
      <div className="mt-3">
        <PlanChecklist challenge={c} plan={plan} day={day} />
      </div>
      <p className="mt-3 font-mono text-[11px] text-muted">{me ? (own ? t("challenge.plan.passRule") : null) : t("challenge.plan.signInToTick")}</p>
      {own ? (
        <Button asChild variant="accent" size="sm" className="mt-4">
          <Link to="/new-story">{t("challenge.plan.writeStory")}</Link>
        </Button>
      ) : null}
    </section>
  );
}
