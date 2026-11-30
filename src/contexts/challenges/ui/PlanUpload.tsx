import { useState } from "react";
import { useT } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import { toast } from "@/shared/ui/toast";
import { useSavePlan } from "../application/hooks";
import type { ChallengeDetail } from "../domain/challenges";
import { type ParseResult, parsePlanMarkdown } from "../domain/plan";

const SHOWN = 5;

/** The owner replaces the plan from a Markdown file. */
export function PlanUpload({ challenge: c }: { challenge: ChallengeDetail }) {
  const t = useT();
  const save = useSavePlan(c.id);
  const [file, setFile] = useState<ParseResult>();
  const tooFar = file?.days.some((d) => d.day > c.days) ?? false;
  const ok = !!file?.days.length && !file.errors.length && !tooFar;
  return (
    <section className="panel mt-8 p-4">
      <h2 className="font-display text-lg font-bold">{t("challenge.plan.upload")}</h2>
      <p className="mt-1 font-mono text-[11px] text-muted">{t("challenge.plan.uploadHint")}</p>
      <input
        type="file"
        accept=".md,text/markdown"
        aria-label={t("challenge.plan.upload")}
        className="mt-3 block text-sm"
        onChange={async (e) => {
          const picked = e.target.files?.[0];
          setFile(picked ? parsePlanMarkdown(await picked.text()) : undefined);
        }}
      />
      {file ? (
        <>
          <p className="mt-3 text-sm">{t("challenge.plan.parsed", { n: file.days.length })}</p>
          <ul className="mt-1 text-sm text-danger">
            {file.errors.slice(0, SHOWN).map((x) => (
              <li key={`${x.line}${x.message}`}>
                {t("challenge.plan.errLine", { line: x.line })} {t(x.message)}
              </li>
            ))}
            {tooFar ? <li>{t("challenge.plan.err.dayOutOfRange")}</li> : null}
            {file.days.length ? null : <li>{t("challenge.plan.err.empty")}</li>}
          </ul>
          <Button
            size="sm"
            className="mt-3"
            disabled={!ok}
            loading={save.isPending}
            onClick={() =>
              save.mutate(file.days, {
                onSuccess: () => {
                  setFile(undefined);
                  toast.ok(t("challenge.plan.saved"));
                },
                onError: toast.error,
              })
            }
          >
            {t("challenge.plan.save")}
          </Button>
        </>
      ) : null}
    </section>
  );
}
