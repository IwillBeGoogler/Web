import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { inputBoxCls } from "@/shared/ui/form";
import { type Challenge, dateIn, postDays } from "../domain/challenges";

const labelCls = "block font-mono text-[11px] tracking-[0.1em] text-muted uppercase";
const selectCls = cn(inputBoxCls, "mt-1 font-sans normal-case tracking-normal text-fg");

/**
 * "Add to challenge" in the publish dialog; 0 means none. With a challenge
 * picked, the day the story fills: "" is its publish date, a past day shows late.
 */
export function ChallengeSelect({
  challenges,
  value,
  onChange,
  day = "",
  onDay,
}: {
  challenges: Challenge[];
  value: number;
  onChange: (id: number) => void;
  day?: string;
  onDay?: (date: string) => void;
}) {
  const t = useT();
  const picked = challenges.find((c) => c.id === value);
  const today = picked ? dateIn(picked.timezone, Date.now()) : "";
  return (
    <div className="space-y-3">
      <label className={labelCls}>
        {t("challenge.addTo")}
        <select className={selectCls} value={value} onChange={(e) => onChange(Number(e.target.value))}>
          <option value={0}>{t("challenge.none")}</option>
          {challenges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      {picked && onDay ? (
        <label className={labelCls}>
          {t("challenge.dayPick")}
          <select className={selectCls} value={day} onChange={(e) => onDay(e.target.value)}>
            <option value="">{t("challenge.dayAuto")}</option>
            {postDays(picked, today).map((d) => (
              <option key={d.date} value={d.date}>
                {t("challenge.dayPick")} {d.n} · {d.date}
                {d.date < today ? ` (${t("challenge.dayLate")})` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
