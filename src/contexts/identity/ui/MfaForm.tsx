import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRightIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { Field, inputCls as input, ServerError } from "@/shared/ui/form";
import { useLoginMfa } from "../application/session";
import { mfaInputSchema } from "../domain/account";

/** Second step of a sign-in: the code of an account with two-factor on, for the mfa_token the first step (password or social) returned. */
export function MfaForm({ mfaToken, onDone }: { mfaToken: string; onDone: () => void }) {
  const t = useT();
  const verify = useLoginMfa();
  const m = useForm<{ code: string }>({ resolver: zodResolver(mfaInputSchema), defaultValues: { code: "" } });
  return (
    <form noValidate className="space-y-4" onSubmit={m.handleSubmit((v) => verify.mutate({ mfaToken, code: v.code }, { onSuccess: onDone }))}>
      <ServerError error={verify.error} />
      <Field label={t("auth.code")} error={m.formState.errors.code?.message} hint={t("auth.mfaHint")}>
        {(a) => (
          <input
            {...a}
            className={cn(input, "h-9 font-mono text-[20px] tracking-[0.4em] tabular-nums")}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            {...m.register("code")}
          />
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full justify-between" loading={verify.isPending}>
        {t("auth.verify")}
        <ArrowRightIcon className="size-4" aria-hidden />
      </Button>
    </form>
  );
}
