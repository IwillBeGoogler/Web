import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import type { Cell } from "../domain/challenges";
import type { Plan } from "../domain/plan";
import { dayLook } from "./dayLook";

/** Past days still to be learned; each opens in the plan. */
export function MissedDays({ cells, plan, onOpen }: { cells: Cell[]; plan: Plan; onOpen: (day: number) => void }) {
  const t = useT();
  const topics = new Map(plan.days.map((d) => [d.day, d.topic]));
  const open = cells.filter((c) => (c.state === "missed" || c.state === "partial") && topics.has(c.n));
  if (!open.length) return null;
  return (
    <details className="mt-6 rounded-[var(--radius-md)] border border-line-strong">
      <summary className="cursor-pointer px-3 py-3 font-bold sm:px-4">{t("challenge.missedDays", { n: open.length })}</summary>
      <ul>
        {open.map((c) => (
          <li key={c.n} className="border-t border-line">
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left hover:bg-surface-2 sm:px-4"
              onClick={() => onOpen(c.n)}
            >
              <span className={cn("size-3 shrink-0 rounded-[var(--radius-xs)] border", dayLook[c.state])} aria-hidden />
              <span className="font-mono text-[12px] text-muted tabular-nums">{c.date}</span>
              <span className="min-w-0 flex-1">{topics.get(c.n)}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
