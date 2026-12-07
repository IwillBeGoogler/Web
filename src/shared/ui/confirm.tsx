import { Dialog } from "radix-ui";
import { type FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/shared/i18n";
import { Button } from "./button";
import { inputBoxCls } from "./form";

/** In-app replacement for window.confirm / window.prompt: the browser's own dialogs never show. */
type Base = { title: string; message?: string; confirmLabel?: string; danger?: boolean };
type Ask =
  | (Base & { kind: "confirm"; resolve: (v: boolean) => void })
  | (Base & { kind: "prompt"; initial: string; label?: string; resolve: (v: string | null) => void });

let queue: Ask[] = [];
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};
const push = (a: Ask) => {
  queue = [...queue, a];
  emit();
};
const settle = (v: boolean | string | null) => {
  const [head, ...rest] = queue;
  if (!head) return;
  queue = rest;
  if (head.kind === "confirm") head.resolve(v === true || typeof v === "string");
  else head.resolve(typeof v === "string" ? v : null);
  emit();
};

export const confirm = (o: Base | string): Promise<boolean> =>
  new Promise((resolve) => push({ ...(typeof o === "string" ? { title: o } : o), kind: "confirm", resolve }));

export const prompt = (o: Base & { initial?: string; label?: string }): Promise<string | null> =>
  new Promise((resolve) => push({ ...o, initial: o.initial ?? "", kind: "prompt", resolve }));

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const current = () => queue[0] ?? null;

export function ConfirmHost() {
  const t = useT();
  const ask = useSyncExternalStore(subscribe, current, current);
  const [value, setValue] = useState("");
  useEffect(() => {
    if (ask?.kind === "prompt") setValue(ask.initial);
  }, [ask]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    settle(ask?.kind === "prompt" ? value : true);
  };
  return (
    <Dialog.Root open={ask !== null} onOpenChange={(o) => !o && settle(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-fade fixed inset-0 z-[60] bg-overlay" />
        <Dialog.Content
          role="alertdialog"
          className="dialog-pop fixed inset-x-0 bottom-0 z-[60] rounded-t-[var(--radius-md)] border border-line-strong bg-card md:inset-auto md:top-1/2 md:left-1/2 md:w-[440px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[var(--radius-md)] md:shadow-[4px_4px_0_0_var(--fg)]"
        >
          {ask && (
            <form onSubmit={submit} className="p-5 md:p-6">
              <Dialog.Title className="font-display text-lg font-bold tracking-[-0.02em] [overflow-wrap:anywhere]">{ask.title}</Dialog.Title>
              <Dialog.Description className={ask.message ? "mt-2 text-sm text-muted" : "sr-only"}>{ask.message ?? ask.title}</Dialog.Description>
              {ask.kind === "prompt" && (
                <label className="mt-4 block">
                  {ask.label && <span className="mb-1 block font-mono text-[12px] text-muted">{ask.label}</span>}
                  <input autoFocus className={inputBoxCls} value={value} onChange={(e) => setValue(e.target.value)} />
                </label>
              )}
              <div className="mt-6 flex justify-end gap-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline">
                    {t("dialog.cancel")}
                  </Button>
                </Dialog.Close>
                <Button type="submit" variant={ask.danger ? "danger" : "primary"} autoFocus={ask.kind === "confirm" && !ask.danger}>
                  {ask.confirmLabel ?? t("dialog.ok")}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
