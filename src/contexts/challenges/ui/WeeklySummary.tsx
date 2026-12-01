import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { inputBoxCls } from "@/shared/ui/form";
import { toast } from "@/shared/ui/toast";
import { logsQuery } from "../application/hooks";
import { reviewsQuery, useSocialMutations } from "../application/social";
import { type Cell, type ChallengeDetail, MAX_ANSWER, type Review } from "../domain/challenges";
import { weeks } from "../domain/results";

const QUESTIONS = ["q1", "q2", "q3", "q4", "q5"] as const;

function ReviewForm({ id, review }: { id: number; review: Review }) {
  const t = useT();
  const { review: save } = useSocialMutations();
  const [answers, setAnswers] = useState(() => QUESTIONS.map((_, i) => review.answers[i] ?? ""));
  return (
    <form
      className="flex flex-col items-start gap-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ id, review: { week: review.week, answers } }, { onSuccess: () => toast.ok(t("challenge.log.saved")), onError: toast.error });
      }}
    >
      {QUESTIONS.map((q, i) => (
        <label key={q} className="w-full text-sm">
          {t(`challenge.week.${q}`)}
          <textarea
            className={cn(inputBoxCls, "mt-1 h-20 w-full py-2")}
            maxLength={MAX_ANSWER}
            value={answers[i]}
            onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))}
          />
        </label>
      ))}
      <Button type="submit" variant="outline" size="sm" loading={save.isPending}>
        {t("challenge.week.save")}
      </Button>
    </form>
  );
}

function OwnReview({ id, week }: { id: number; week: number }) {
  const t = useT();
  const { me } = useMe();
  const q = useQuery(reviewsQuery(id, me?.id ?? 0));
  const [open, setOpen] = useState(false);
  // nothing to show until loaded: an empty form must not overwrite a stored review
  if (!q.data) return null;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-sm underline underline-offset-2">{t("challenge.week.review")}</summary>
      {open ? <ReviewForm id={id} review={q.data.find((r) => r.week === week) ?? { week, answers: [] }} /> : null}
    </details>
  );
}

/** Each begun week's totals, newest first, with the owner's private review. */
export function WeeklySummary({ challenge: c, cells }: { challenge: ChallengeDetail; cells: Cell[] }) {
  const t = useT();
  const { me } = useMe();
  const logs = useQuery(logsQuery(c.id, me?.id ?? 0)).data ?? [];
  const rows = weeks(cells, logs).reverse();
  if (!rows.length) return null;
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-bold">{t("challenge.week.heading")}</h2>
      <ul>
        {rows.map((w) => (
          <li key={w.week} className="border-b border-line py-3">
            <p className="text-sm">{t("challenge.week.row", { n: w.week, done: w.done, late: w.late, missed: w.missed, minutes: w.minutes })}</p>
            {me?.id === c.user_id ? <OwnReview id={c.id} week={w.week} /> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
