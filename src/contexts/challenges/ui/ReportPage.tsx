import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FlameIcon } from "lucide-react";
import { useHead } from "@/shared/head";
import { useT } from "@/shared/i18n";
import { Bone, EmptyState, Loading } from "@/shared/ui/states";
import { challengeQuery, planQuery } from "../application/hooks";
import { cells } from "../domain/challenges";
import { progress } from "../domain/results";
import { Heatmap } from "./Heatmap";
import { Badges, ResultActions, WeekdayStats } from "./Results";
import { WeeklySummary } from "./WeeklySummary";

/** The summary of a challenge: final once it ends, running totals before. */
export function ReportPage({ id }: { id: number }) {
  const t = useT();
  const q = useQuery(challengeQuery(id));
  const plan = useQuery(planQuery(id)).data;
  useHead({ title: q.data ? `${t("challenge.report")}: ${q.data.title}` : undefined, noindex: true });
  if (q.isPending)
    return (
      <Loading>
        <Bone className="h-40 w-full" />
      </Loading>
    );
  if (q.isError) return <EmptyState icon={FlameIcon} heading="h1" title={t("challenge.notFound")} />;
  const c = q.data;
  const days = cells(c, plan);
  const p = progress(days);
  const stats: [string, string | number][] = [
    [t("challenge.stat.done"), `${p.onTime}/${p.total}`],
    [t("challenge.learnedShort"), `${p.learned}/${p.total}`],
    [t("challenge.stat.best"), c.stats.best_streak],
  ];
  return (
    <>
      <p className="text-sm">
        <Link to="/challenges/$id" params={{ id: String(c.id) }} className="underline underline-offset-2">
          {c.title}
        </Link>
      </p>
      <h1 className="mt-2 font-display text-[32px] font-bold tracking-tight">{t("challenge.report")}</h1>
      <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-line">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-card px-4 py-3">
            <dt className="kicker">{label}</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Badges bestStreak={c.stats.best_streak} />
      <section className="mt-8">
        <Heatmap challenge={c} plan={plan} />
      </section>
      <WeekdayStats cells={days} />
      <WeeklySummary challenge={c} cells={days} />
      {c.certificate_id ? (
        <p className="mt-6">
          <Link to="/certificates/$id" params={{ id: c.certificate_id }} className="underline underline-offset-2">
            {t("certificate.view")}
          </Link>
        </p>
      ) : null}
      <ResultActions challenge={c} plan={plan} cells={days} />
    </>
  );
}
