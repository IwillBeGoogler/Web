import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useT } from "@/shared/i18n";
import { copiesQuery } from "../application/social";

/** The source challenge and its public copies, best first; hidden while alone. */
export function Leaderboard({ id }: { id: number }) {
  const t = useT();
  const rows = useQuery(copiesQuery(id)).data ?? [];
  if (rows.length < 2) return null;
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-bold">{t("challenge.leaderboard")}</h2>
      <ol className="mt-2">
        {rows.map((r, i) => (
          <li key={r.challenge_id} className="flex items-center gap-3 border-b border-line py-2">
            <span className="w-6 font-mono text-[12px] text-muted tabular-nums">{i + 1}</span>
            <Link to="/challenges/$id" params={{ id: String(r.challenge_id) }} className="min-w-0 flex-1 font-bold hover:underline">
              @{r.author}
            </Link>
            <span className="font-mono text-[12px] text-muted tabular-nums">
              {t("challenge.progress", { done: r.days_done, of: r.days })} · {t("challenge.streakShort", { n: r.current_streak })}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
