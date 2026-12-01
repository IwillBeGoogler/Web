import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AwardIcon } from "lucide-react";
import { useT } from "@/shared/i18n";
import { badgesQuery } from "../application/social";

/** Streak badges from the user's public challenges. */
export function ProfileBadges({ username }: { username: string }) {
  const t = useT();
  const earned = useQuery(badgesQuery(username)).data ?? [];
  if (!earned.length) return null;
  return (
    <ul aria-label={t("challenge.badges")} className="mt-6 flex flex-wrap gap-2">
      {earned.map((b) => (
        <li key={b.threshold}>
          <Link
            to="/challenges/$id"
            params={{ id: String(b.challenge_id) }}
            title={b.title}
            className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-card px-3 py-1 text-sm font-bold hover:bg-surface-2"
          >
            <AwardIcon className="size-4 text-accent" aria-hidden />
            {t("challenge.badge", { n: b.threshold })}
          </Link>
        </li>
      ))}
    </ul>
  );
}
