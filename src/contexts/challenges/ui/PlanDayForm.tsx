import { Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { confirm } from "@/shared/ui/confirm";
import { inputBoxCls } from "@/shared/ui/form";
import { toast } from "@/shared/ui/toast";
import { useSavePlan } from "../application/hooks";
import type { ChallengeDetail } from "../domain/challenges";
import { PLAN_KINDS, type PlanDay, type PlanDayInput, type PlanKind } from "../domain/plan";

const MAX_ITEMS = 10;

type Row = { id: number; kind: PlanKind; text: string; url: string };
type Draft = { day: number; week: string; topic: string; items: Row[]; dirty: boolean };

let rows = 0;
const row = (kind: PlanKind, text = "", url = ""): Row => ({ id: ++rows, kind, text, url });

/** The stored day, or an empty one that keeps the week of the day before it. */
function draft(days: PlanDayInput[], n: number): Draft {
  const d = days.find((x) => x.day === n);
  if (d) return { day: n, week: d.week, topic: d.topic, items: d.items.map((i) => row(i.kind, i.text, i.url ?? "")), dirty: false };
  const week = days.findLast((x) => x.day < n)?.week ?? "";
  return { day: n, week, topic: "", items: [row("video"), row("resource"), row("task")], dirty: false };
}

const firstFree = (days: PlanDayInput[], length: number) => {
  const taken = new Set(days.map((d) => d.day));
  for (let n = 1; n <= length; n++) if (!taken.has(n)) return n;
  return 1;
};

/** The owner adds, changes or removes one day at a time. */
export function PlanDayForm({ challenge: c, days }: { challenge: ChallengeDetail; days: PlanDay[] }) {
  const t = useT();
  const id = useId();
  const save = useSavePlan(c.id);
  const [d, setDraft] = useState(() => draft(days, firstFree(days, c.days)));
  const stored = new Set(days.map((x) => x.day));
  const change = (patch: Partial<Draft>) => setDraft({ ...d, ...patch, dirty: true });
  const changeRow = (rowId: number, patch: Partial<Row>) => change({ items: d.items.map((i) => (i.id === rowId ? { ...i, ...patch } : i)) });
  // rows left completely empty are not part of the day
  const filled = d.items.filter((i) => i.text.trim() || i.url.trim());
  const badUrl = filled.some((i) => i.url.trim() && !i.url.trim().startsWith("https://"));
  const ok = !!d.topic.trim() && filled.length > 0 && filled.every((i) => i.text.trim()) && !badUrl;
  const field = cn(inputBoxCls, "w-full");

  const put = (next: PlanDayInput[], message: string, goTo: (saved: PlanDay[]) => number) =>
    save.mutate(next, {
      onSuccess: (plan) => {
        setDraft(draft(plan.days, goTo(plan.days)));
        toast.ok(message);
      },
      onError: toast.error,
    });
  const others = () => days.filter((x) => x.day !== d.day);

  return (
    <form
      className="mt-4 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        const day = {
          day: d.day,
          week: d.week.trim(),
          topic: d.topic.trim(),
          items: filled.map((i) => ({ kind: i.kind, text: i.text.trim(), ...(i.url.trim() ? { url: i.url.trim() } : {}) })),
        };
        put(
          [...others(), day].sort((a, b) => a.day - b.day),
          t("challenge.plan.daySaved", { n: d.day }),
          (saved) => firstFree(saved, c.days),
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <label className="text-sm" htmlFor={`${id}-day`}>
          {t("challenge.plan.dayNumber")}
          <select
            id={`${id}-day`}
            className={cn(field, "mt-1")}
            value={d.day}
            onChange={async (e) => {
              const day = Number(e.target.value);
              if (!d.dirty || (await confirm(t("challenge.plan.confirmReplace")))) setDraft(draft(days, day));
            }}
          >
            {Array.from({ length: c.days }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {stored.has(n) ? `${n} ✓` : n}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm" htmlFor={`${id}-week`}>
          {t("challenge.plan.week")}
          <input id={`${id}-week`} className={cn(field, "mt-1")} maxLength={120} value={d.week} onChange={(e) => change({ week: e.target.value })} />
        </label>
      </div>
      <label className="text-sm" htmlFor={`${id}-topic`}>
        {t("challenge.plan.topic")}
        <input id={`${id}-topic`} className={cn(field, "mt-1")} maxLength={120} value={d.topic} onChange={(e) => change({ topic: e.target.value })} />
      </label>
      <ol className="flex flex-col gap-3">
        {d.items.map((i, n) => (
          <li key={i.id} className="grid gap-2 border-t border-line pt-3 sm:grid-cols-[8rem_1fr_auto]">
            <select
              aria-label={t("challenge.plan.itemKind", { n: n + 1 })}
              className={field}
              value={i.kind}
              onChange={(e) => changeRow(i.id, { kind: e.target.value as PlanKind })}
            >
              {PLAN_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`challenge.plan.kind.${k}`)}
                </option>
              ))}
            </select>
            <div className="flex flex-col gap-2">
              <input
                aria-label={t("challenge.plan.itemText", { n: n + 1 })}
                placeholder={t("challenge.plan.itemText", { n: n + 1 })}
                className={field}
                maxLength={500}
                value={i.text}
                onChange={(e) => changeRow(i.id, { text: e.target.value })}
              />
              <input
                aria-label={t("challenge.plan.itemUrl", { n: n + 1 })}
                placeholder="https://"
                inputMode="url"
                className={field}
                maxLength={500}
                value={i.url}
                onChange={(e) => changeRow(i.id, { url: e.target.value })}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t("challenge.plan.removeItem", { n: n + 1 })}
              onClick={() => change({ items: d.items.filter((x) => x.id !== i.id) })}
            >
              <Trash2Icon className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      {badUrl ? <p className="text-sm text-danger">{t("challenge.plan.err.badUrl")}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={d.items.length >= MAX_ITEMS}
          onClick={() => change({ items: [...d.items, row("resource")] })}
        >
          {t("challenge.plan.addItem")}
        </Button>
        <Button type="submit" size="sm" disabled={!ok} loading={save.isPending}>
          {t("challenge.plan.saveDay")}
        </Button>
        {stored.has(d.day) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-danger"
            disabled={save.isPending}
            onClick={async () =>
              (await confirm({ title: t("challenge.plan.confirmDeleteDay", { n: d.day }), confirmLabel: t("challenge.delete"), danger: true })) &&
              put(others(), t("challenge.plan.dayDeleted", { n: d.day }), () => d.day)
            }
          >
            {t("challenge.plan.deleteDay")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
