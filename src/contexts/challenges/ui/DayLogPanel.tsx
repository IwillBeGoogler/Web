import { useQuery } from "@tanstack/react-query";
import { LockIcon } from "lucide-react";
import { useId, useState } from "react";
import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { inputBoxCls } from "@/shared/ui/form";
import { toast } from "@/shared/ui/toast";
import { logsQuery, useSaveLog } from "../application/hooks";
import { type ChallengeDetail, type DayLog, MAX_MINUTES, MAX_NOTE } from "../domain/challenges";

function LogForm({ id, log }: { id: number; log: DayLog }) {
  const t = useT();
  const field = useId();
  const save = useSaveLog(id);
  const [note, setNote] = useState(log.note);
  const [minutes, setMinutes] = useState(log.minutes ? String(log.minutes) : "");
  const [proof, setProof] = useState(log.proof_url);
  const spent = Number(minutes || 0);
  const badProof = !!proof.trim() && !proof.trim().startsWith("https://");
  const badMinutes = !Number.isInteger(spent) || spent < 0 || spent > MAX_MINUTES;
  return (
    <form
      noValidate
      className="flex flex-col gap-3 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (badProof || badMinutes) return;
        save.mutate(
          { day: log.day, note: note.trim(), minutes: spent, proof_url: proof.trim() },
          { onSuccess: () => toast.ok(t("challenge.log.saved")), onError: toast.error },
        );
      }}
    >
      <label className="text-sm" htmlFor={`${field}-note`}>
        <LockIcon className="mr-1 inline size-3.5" aria-hidden />
        {t("challenge.log.note")}
        <textarea
          id={`${field}-note`}
          className={cn(inputBoxCls, "mt-1 h-24 w-full py-2")}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <label className="text-sm" htmlFor={`${field}-minutes`}>
          {t("challenge.log.minutes")}
          <input
            id={`${field}-minutes`}
            type="number"
            min={0}
            max={MAX_MINUTES}
            className={cn(inputBoxCls, "mt-1 w-full")}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <label className="text-sm" htmlFor={`${field}-proof`}>
          {t("challenge.log.proof")}
          <input
            id={`${field}-proof`}
            inputMode="url"
            placeholder="https://"
            maxLength={500}
            className={cn(inputBoxCls, "mt-1 w-full")}
            value={proof}
            onChange={(e) => setProof(e.target.value)}
          />
        </label>
      </div>
      {badProof ? <p className="text-sm text-danger">{t("challenge.plan.err.badUrl")}</p> : null}
      {badMinutes ? <p className="text-sm text-danger">{t("challenge.log.badMinutes")}</p> : null}
      <Button type="submit" variant="outline" size="sm" className="w-fit" loading={save.isPending}>
        {t("challenge.log.save")}
      </Button>
    </form>
  );
}

/** The owner writes the day's record once it begins; others read time and proof. */
export function DayLogPanel({ challenge: c, day }: { challenge: ChallengeDetail; day: number }) {
  const t = useT();
  const { me } = useMe();
  const q = useQuery(logsQuery(c.id, me?.id ?? 0));
  // nothing to show until loaded: an empty form must not overwrite a stored note
  if (!q.data) return null;
  const log = q.data.find((l) => l.day === day);
  if (me?.id === c.user_id) {
    if (!c.stats.ended && day > c.stats.today) return null;
    return <LogForm key={day} id={c.id} log={log ?? { day, note: "", minutes: 0, proof_url: "" }} />;
  }
  if (!log?.minutes && !log?.proof_url) return null;
  return (
    <p className="flex flex-wrap gap-3 py-3 text-sm text-muted">
      {log.minutes ? <span>{t("challenge.log.spent", { n: log.minutes })}</span> : null}
      {log.proof_url ? (
        <a href={log.proof_url} target="_blank" rel="nofollow ugc noopener noreferrer" className="underline underline-offset-2">
          {t("challenge.log.proofLink")}
        </a>
      ) : null}
    </p>
  );
}
