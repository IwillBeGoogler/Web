import { useMe } from "@/contexts/identity/application/session";
import { useT } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import { toast } from "@/shared/ui/toast";
import { useSocialMutations } from "../application/social";
import { type ChallengeDetail, type DayState, dateIn } from "../domain/challenges";

/** The owner takes a rest day today or ahead, and cancels one still to come. */
export function RestButton({ challenge: c, date, state }: { challenge: ChallengeDetail; date: string; state: DayState }) {
  const t = useT();
  const { me } = useMe();
  const { rest } = useSocialMutations();
  const today = dateIn(c.timezone);
  const take = (state === "today" || state === "future") && date >= today && !c.stats.ended;
  const cancel = state === "rest" && date > today;
  if (me?.id !== c.user_id || !(take || cancel)) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="mt-2"
      loading={rest.isPending}
      onClick={() => rest.mutate({ id: c.id, date, on: take }, { onError: toast.error })}
    >
      {t(take ? "challenge.rest.take" : "challenge.rest.cancel")}
    </Button>
  );
}
