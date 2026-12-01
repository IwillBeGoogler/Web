import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ReportDialog } from "@/contexts/engagement/ui/ReportDialog";
import { authDialog } from "@/contexts/identity/application/authDialog";
import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { shortDate } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { inputBoxCls } from "@/shared/ui/form";
import { toast } from "@/shared/ui/toast";
import { commentsQuery, useSocialMutations } from "../application/social";
import { type ChallengeDetail, MAX_COMMENT } from "../domain/challenges";

/** Public remarks under one day. */
export function DayComments({ challenge: c, day }: { challenge: ChallengeDetail; day: number }) {
  const t = useT();
  const { me } = useMe();
  const q = useQuery(commentsQuery(c.id, day));
  const { comment, removeComment } = useSocialMutations();
  const [body, setBody] = useState("");
  const [report, setReport] = useState<number>();
  if (!q.data) return null;
  return (
    <section className="py-3" aria-label={t("challenge.comments")}>
      <h3 className="kicker">{t("challenge.comments")}</h3>
      <ul>
        {q.data.map((m) => (
          <li key={m.id} className="border-b border-line py-2">
            <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
              <Link to="/@{$username}" params={{ username: m.author }} className="hover:underline">
                @{m.author}
              </Link>
              <span>{shortDate(m.created_at)}</span>
              {me && (me.id === m.user_id || me.id === c.user_id) ? (
                <button type="button" className="cursor-pointer underline" onClick={() => removeComment.mutate(m.id, { onError: toast.error })}>
                  {t("challenge.comments.delete")}
                </button>
              ) : null}
              {me && me.id !== m.user_id ? (
                <button type="button" className="cursor-pointer underline" onClick={() => setReport(m.id)}>
                  {t("challenge.comments.report")}
                </button>
              ) : null}
            </p>
            <p className="text-sm break-words whitespace-pre-line">{m.body}</p>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex flex-col items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!me) return authDialog.open("signin");
          if (body.trim()) comment.mutate({ id: c.id, day, body: body.trim() }, { onSuccess: () => setBody(""), onError: toast.error });
        }}
      >
        <textarea
          aria-label={t("challenge.comments.add")}
          placeholder={t("challenge.comments.add")}
          className={cn(inputBoxCls, "h-20 w-full py-2")}
          maxLength={MAX_COMMENT}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <Button type="submit" variant="outline" size="sm" loading={comment.isPending}>
          {t("challenge.comments.send")}
        </Button>
      </form>
      <ReportDialog target={report ? { type: "challenge_comment", id: report } : null} onClose={() => setReport(undefined)} />
    </section>
  );
}
