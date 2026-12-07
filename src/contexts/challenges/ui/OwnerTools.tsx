import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useT } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import { confirm } from "@/shared/ui/confirm";
import { inputBoxCls } from "@/shared/ui/form";
import { toast } from "@/shared/ui/toast";
import { useSocialMutations } from "../application/social";
import { type ChallengeDetail, dateIn, MAX_PAUSE_DAYS } from "../domain/challenges";

function PauseForm({ challenge: c }: { challenge: ChallengeDetail }) {
  const t = useT();
  const { pause } = useSocialMutations();
  const today = dateIn(c.timezone);
  const [start, setStart] = useState(today);
  const [days, setDays] = useState("3");
  const n = Number(days);
  const valid = Number.isInteger(n) && n >= 1 && n <= MAX_PAUSE_DAYS && start >= today && start <= c.stats.end_date;
  return (
    <form
      noValidate
      className="mt-4 flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (valid && (await confirm(t("challenge.pause.confirm", { n })))) pause.mutate({ id: c.id, start, days: n }, { onError: toast.error });
      }}
    >
      <p className="w-full text-sm">
        <strong>{t("challenge.pause.heading")}.</strong> <span className="text-muted">{t("challenge.pause.rule")}</span>
      </p>
      <label className="text-sm">
        {t("challenge.pause.from")}
        <input
          type="date"
          className={`${inputBoxCls} mt-1 block`}
          min={today}
          max={c.stats.end_date}
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label className="text-sm">
        {t("challenge.pause.days")}
        <input type="number" className={`${inputBoxCls} mt-1 block w-24`} min={1} max={MAX_PAUSE_DAYS} value={days} onChange={(e) => setDays(e.target.value)} />
      </label>
      <Button type="submit" variant="outline" size="sm" disabled={!valid} loading={pause.isPending}>
        {t("challenge.pause.go")}
      </Button>
    </form>
  );
}

function Invites({ id }: { id: number }) {
  const t = useT();
  const { invite, revoke } = useSocialMutations();
  const url = invite.data ? `${location.origin}/invite#${invite.data.token}` : "";
  const make = (partner: boolean) => invite.mutate({ id, partner }, { onError: toast.error });
  return (
    <div className="mt-4">
      <p className="text-sm text-muted">{t("challenge.invite.rule")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => make(false)}>
          {t("challenge.invite.group")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => make(true)}>
          {t("challenge.invite.partner")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            revoke.mutate(id, {
              onSuccess: () => {
                invite.reset();
                toast.ok(t("challenge.invite.revoked"));
              },
              onError: toast.error,
            })
          }
        >
          {t("challenge.invite.revoke")}
        </Button>
      </div>
      {url ? (
        <div className="mt-2 flex gap-2">
          <input
            readOnly
            aria-label={t(invite.data?.partner ? "challenge.invite.partner" : "challenge.invite.group")}
            className={`${inputBoxCls} min-w-0 flex-1`}
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <Button size="sm" onClick={() => navigator.clipboard.writeText(url).then(() => toast.ok(t("challenge.invite.copied")), toast.error)}>
            {t("challenge.invite.copy")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** What only the owner sees: freezes, rest days, pause, invites, partners and the catalog. */
export function OwnerTools({ challenge: c, planned }: { challenge: ChallengeDetail; planned: boolean }) {
  const t = useT();
  const { catalog, unpair } = useSocialMutations();
  const canPause = !c.stats.ended && c.stats.today > 0 && !c.skips.some((s) => s.kind === "pause");
  return (
    <>
      {c.partners.length ? (
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold">{t("challenge.partners")}</h2>
          <ul className="mt-2">
            {c.partners.map((p) => (
              <li key={p.challenge_id} className="flex flex-wrap items-center gap-3 border-b border-line py-2">
                <Link to="/@{$username}" params={{ username: p.author }} className="font-bold hover:underline">
                  @{p.author}
                </Link>
                <span className="min-w-0 flex-1 font-mono text-[12px] text-muted tabular-nums">
                  {t("challenge.progress", { done: p.days_done, of: p.days })} · {t("challenge.streakShort", { n: p.current_streak })}
                </span>
                <Button variant="ghost" size="sm" onClick={() => unpair.mutate({ id: c.id, partnerId: p.challenge_id }, { onError: toast.error })}>
                  {t("challenge.partners.remove")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <details className="mt-6 rounded-[var(--radius-md)] border border-line-strong px-3 py-3 sm:px-4">
        <summary className="cursor-pointer font-bold">{t("challenge.owner.tools")}</summary>
        {c.stats.ended ? null : (
          <p className="mt-3 font-mono text-[12px] text-muted">
            {t("challenge.freezes", { n: c.stats.freezes_available })}
            {c.rest_left_this_month === undefined ? "" : ` · ${t("challenge.rest.left", { n: c.rest_left_this_month })}`}
          </p>
        )}
        <Invites id={c.id} />
        {c.visibility === "public" && planned ? (
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={c.in_catalog} onChange={(e) => catalog.mutate({ id: c.id, on: e.target.checked }, { onError: toast.error })} />
            {t("challenge.catalog.show")}
          </label>
        ) : null}
        {canPause ? <PauseForm challenge={c} /> : null}
      </details>
    </>
  );
}
