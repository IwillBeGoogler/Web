import { useState } from "react";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { confirm } from "@/shared/ui/confirm";
import { inputBoxCls } from "@/shared/ui/form";
import { toast } from "@/shared/ui/toast";
import { useSavePlan } from "../application/hooks";
import type { ChallengeDetail } from "../domain/challenges";
import { PLAN_TEMPLATE, type PlanDay, parsePlanMarkdown, planToMarkdown } from "../domain/plan";
import { PlanDayForm } from "./PlanDayForm";

const SHOWN = 5;

/** The owner writes the plan by hand, or loads it from a Markdown file, and saves it. */
export function PlanUpload({ challenge: c, days }: { challenge: ChallengeDetail; days: PlanDay[] }) {
  const t = useT();
  const save = useSavePlan(c.id);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(!days.length);
  const parsed = text.trim() ? parsePlanMarkdown(text) : undefined;
  const tooFar = parsed?.days.some((d) => d.day > c.days) ?? false;
  const ok = !!parsed?.days.length && !parsed.errors.length && !tooFar;
  // never drop what was typed without asking
  const replace = async (next: string) => {
    if (!text.trim() || text === next || (await confirm(t("challenge.plan.confirmReplace")))) setText(next);
  };
  return (
    // closed once there is a plan: readers of the page come for the days
    <details className="panel mt-8 p-4" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-display text-lg font-bold">{t("challenge.plan.edit")}</summary>
      <PlanDayForm challenge={c} days={days} />
      <h3 className="mt-8 border-t border-line pt-4 font-display font-bold">{t("challenge.plan.bulk")}</h3>
      <p className="mt-2 text-sm">{t("challenge.plan.uploadHint")}</p>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-bold">{t("challenge.plan.example")}</summary>
        <pre className="mt-2 overflow-x-auto rounded-[var(--radius-md)] border border-line bg-surface-2 p-3 font-mono text-[12px]">{PLAN_TEMPLATE}</pre>
      </details>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => replace(PLAN_TEMPLATE)}>
          {t("challenge.plan.useTemplate")}
        </Button>
        {days.length ? (
          <Button variant="outline" size="sm" onClick={() => replace(planToMarkdown(days))}>
            {t("challenge.plan.editCurrent")}
          </Button>
        ) : null}
        <Button asChild variant="ghost" size="sm">
          <a href={`data:text/markdown;charset=utf-8,${encodeURIComponent(PLAN_TEMPLATE)}`} download="plan-template.md">
            {t("challenge.plan.download")}
          </a>
        </Button>
      </div>
      <label className="mt-3 block text-sm">
        {t("challenge.plan.upload")}
        <input
          type="file"
          accept=".md,text/markdown"
          className="mt-1 block text-sm"
          onChange={async (e) => {
            const input = e.currentTarget;
            const picked = input.files?.[0];
            if (!picked) return;
            replace(await picked.text());
            input.value = ""; // the same file can be picked again
          }}
        />
      </label>
      <textarea
        aria-label={t("challenge.plan.text")}
        placeholder={PLAN_TEMPLATE}
        spellCheck={false}
        rows={14}
        className={cn(inputBoxCls, "mt-3 h-auto w-full py-2 font-mono text-[12px]")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {parsed ? (
        <>
          <p className="mt-2 text-sm">{t("challenge.plan.parsed", { n: parsed.days.length })}</p>
          <ul className="mt-1 text-sm text-danger">
            {parsed.errors.slice(0, SHOWN).map((x) => (
              <li key={`${x.line}${x.message}`}>
                {t("challenge.plan.errLine", { line: x.line })} {t(x.message)}
              </li>
            ))}
            {tooFar ? <li>{t("challenge.plan.err.dayOutOfRange")}</li> : null}
            {parsed.days.length ? null : <li>{t("challenge.plan.err.empty")}</li>}
          </ul>
        </>
      ) : null}
      <Button
        size="sm"
        className="mt-3"
        disabled={!ok}
        loading={save.isPending}
        onClick={() =>
          parsed &&
          save.mutate(parsed.days, {
            onSuccess: () => {
              setText("");
              toast.ok(t("challenge.plan.saved"));
            },
            onError: toast.error,
          })
        }
      >
        {t("challenge.plan.save")}
      </Button>
    </details>
  );
}
