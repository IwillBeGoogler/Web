import { BookOpenIcon, CheckIcon, PlayIcon, SquarePenIcon } from "lucide-react";
import { authDialog } from "@/contexts/identity/application/authDialog";
import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { toast } from "@/shared/ui/toast";
import { usePlanTick } from "../application/hooks";
import type { ChallengeDetail } from "../domain/challenges";
import type { Plan, PlanDay } from "../domain/plan";

const ICONS = { video: PlayIcon, resource: BookOpenIcon, task: SquarePenIcon };

/** One day's items; each reader ticks their own, the owner's ticks are marked for others. */
export function PlanChecklist({ challenge: c, plan, day }: { challenge: ChallengeDetail; plan: Plan; day: PlanDay }) {
  const t = useT();
  const { me } = useMe();
  const own = me?.id === c.user_id;
  const tick = usePlanTick(c.id, own);
  const mine = new Set(plan.my_checks[day.day]);
  const theirs = new Set(own ? [] : plan.owner_checks[day.day]);
  // the server refuses the owner's ticks on days still to come
  const locked = own && !c.stats.ended && day.day > c.stats.today;
  return (
    <ul className="border-t border-line">
      {locked ? <li className="pt-3 font-mono text-[11px] text-muted">{t("challenge.plan.locked")}</li> : null}
      {day.items.map((i) => {
        const Icon = ICONS[i.kind];
        return (
          <li key={i.key} className="flex items-start gap-3 border-b border-line py-4">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0 accent-[var(--color-accent)]"
              aria-label={`${t(`challenge.plan.kind.${i.kind}`)}: ${i.text}`}
              checked={!!me && mine.has(i.key)}
              // an earlier tick can still be removed
              disabled={locked && !mine.has(i.key)}
              onChange={(e) => (me ? tick.mutate({ day: day.day, key: i.key, done: e.target.checked }, { onError: toast.error }) : authDialog.open("signin"))}
            />
            <Icon className="mt-1 size-4 shrink-0 text-muted" aria-hidden />
            <span className={cn("min-w-0 flex-1 leading-relaxed break-words", mine.has(i.key) && "text-muted line-through")}>
              <span className="kicker block">{t(`challenge.plan.kind.${i.kind}`)}</span>
              {i.url ? (
                <a href={i.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-accent">
                  {i.text}
                </a>
              ) : (
                i.text
              )}
            </span>
            {theirs.has(i.key) ? (
              <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-muted" title={t("challenge.plan.ownerDone", { name: c.author })}>
                <CheckIcon className="size-3.5" aria-hidden />
                <span className="sr-only">{t("challenge.plan.ownerDone", { name: c.author })}</span>@{c.author}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
