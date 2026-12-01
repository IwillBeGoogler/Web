import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FlameIcon } from "lucide-react";
import { authDialog } from "@/contexts/identity/application/authDialog";
import { useMe } from "@/contexts/identity/application/session";
import { useHead } from "@/shared/head";
import { useT } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import { Bone, EmptyState, Loading } from "@/shared/ui/states";
import { toast } from "@/shared/ui/toast";
import { inviteQuery, useSocialMutations } from "../application/social";
import { localTimezone } from "../domain/challenges";

export function InvitePage({ token }: { token: string }) {
  const t = useT();
  const nav = useNavigate();
  const { me } = useMe();
  const q = useQuery({ ...inviteQuery(token), enabled: !!token });
  const { accept } = useSocialMutations();
  useHead({ title: t("challenge.invite.heading"), noindex: true });
  if (token && q.isPending)
    return (
      <Loading>
        <Bone className="h-40 w-full" />
      </Loading>
    );
  if (!q.data) return <EmptyState icon={FlameIcon} heading="h1" title={t("challenge.invite.invalid")} />;
  const i = q.data;
  return (
    <>
      <p className="kicker">{t("challenge.invite.heading")}</p>
      <h1 className="mt-2 font-display text-[32px] leading-tight font-bold">{i.title}</h1>
      <p className="mt-2 text-sm text-muted">{t("challenge.invite.from", { name: i.author, days: i.days, date: i.start_date })}</p>
      {i.description ? <p className="mt-3 font-serif text-lg whitespace-pre-line">{i.description}</p> : null}
      {i.partner ? <p className="panel mt-4 p-4 text-sm">{t("challenge.invite.asPartner")}</p> : null}
      <Button
        className="mt-6"
        loading={accept.isPending}
        onClick={() =>
          me
            ? accept.mutate(
                { token, timezone: localTimezone() },
                { onSuccess: (c) => void nav({ to: "/challenges/$id", params: { id: String(c.id) } }), onError: toast.error },
              )
            : authDialog.open("signin")
        }
      >
        {t(me ? "challenge.invite.accept" : "challenge.invite.signIn")}
      </Button>
    </>
  );
}
