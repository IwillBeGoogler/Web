import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n";
import { challengeQuery } from "../application/hooks";
import { type ChallengeDetail, startsAt, timeLeft } from "../domain/challenges";

/** Counts down to the first day; nothing once the challenge has begun. */
export function Countdown({ challenge: c }: { challenge: ChallengeDetail }) {
  const t = useT();
  const qc = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const waiting = !c.stats.ended && c.stats.today === 0;
  const target = startsAt(c.start_date, c.timezone);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  const due = waiting && now >= target;
  useEffect(() => {
    if (due) void qc.invalidateQueries({ queryKey: challengeQuery(c.id).queryKey });
  }, [due, qc, c.id]);
  if (!waiting) return null;
  const left = timeLeft(target - now);
  const parts = (["days", "hours", "minutes", "seconds"] as const).map((k) => [k, left[k]] as const);
  return (
    <section className="panel mt-8 p-4 text-center" aria-labelledby="countdown">
      <h2 id="countdown" className="kicker">
        {t("challenge.startsOn", { date: c.start_date })}
      </h2>
      <div role="timer" className="mt-3 grid grid-cols-4 gap-2">
        {parts.map(([unit, n]) => (
          <p key={unit}>
            <span className="block font-display text-[32px] font-bold tabular-nums md:text-[42px]">{String(n).padStart(2, "0")}</span>
            <span className="kicker">{t(`challenge.countdown.${unit}`)}</span>
          </p>
        ))}
      </div>
    </section>
  );
}
