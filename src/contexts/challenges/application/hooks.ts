import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { nextPageRequest, type PageRequest } from "@/shared/http";
import type { ChallengePatch, DayLog, ReminderSettings } from "../domain/challenges";
import { type Plan, type PlanDayInput, withTick } from "../domain/plan";
import { challengesRepository, type Tab } from "../infrastructure/challengesRepository";

const LIMIT = 20;

export const challengesQuery = (tab: Tab) =>
  infiniteQueryOptions({
    queryKey: ["challenges", "list", tab],
    queryFn: ({ pageParam, signal }) => challengesRepository.list(tab, pageParam, signal),
    initialPageParam: { limit: LIMIT } as PageRequest,
    getNextPageParam: (l) => nextPageRequest(l.meta, LIMIT),
  });
export const challengeQuery = (id: number) =>
  queryOptions({ queryKey: ["challenges", "one", id], queryFn: ({ signal }) => challengesRepository.get(id, signal) });
export const runningChallengesQuery = () =>
  queryOptions({ queryKey: ["challenges", "running"], queryFn: ({ signal }) => challengesRepository.running(signal) });
export const postChallengeQuery = (postId: number) =>
  queryOptions({ queryKey: ["challenges", "post", postId], queryFn: ({ signal }) => challengesRepository.ofPost(postId, signal) });

export const certificateQuery = (id: string) =>
  queryOptions({ queryKey: ["challenges", "certificate", id], queryFn: ({ signal }) => challengesRepository.certificate(id, signal) });

/** Refetched on every return to the tab: linking finishes in Telegram. */
export const telegramQuery = (userId: number) =>
  queryOptions({
    queryKey: ["telegram", userId],
    queryFn: ({ signal }) => challengesRepository.telegram(signal),
    refetchOnWindowFocus: "always",
  });

export function useTelegramMutations() {
  const qc = useQueryClient();
  return {
    link: useMutation({ mutationFn: challengesRepository.telegramLink }),
    unlink: useMutation({
      mutationFn: challengesRepository.telegramUnlink,
      onSettled: () => qc.invalidateQueries({ queryKey: ["telegram"] }),
    }),
  };
}

export function useChallengeMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["challenges"] });
  return {
    create: useMutation({ mutationFn: challengesRepository.create, onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: number; body: ChallengePatch }) => challengesRepository.update(id, body),
      onSuccess: refresh,
    }),
    setReminders: useMutation({
      mutationFn: ({ id, body }: { id: number; body: ReminderSettings }) => challengesRepository.setReminders(id, body),
      onSettled: refresh,
    }),
    copy: useMutation({
      mutationFn: ({ id, timezone }: { id: number; timezone: string }) => challengesRepository.copy(id, timezone),
      onSuccess: refresh,
    }),
    follow: useMutation({
      mutationFn: ({ id, on }: { id: number; on: boolean }) => challengesRepository.follow(id, on),
      onSettled: refresh,
    }),
    cheer: useMutation({ mutationFn: challengesRepository.cheer, onSettled: refresh }),
    remove: useMutation({
      mutationFn: challengesRepository.remove,
      // the deleted challenge's own query must not refetch into a 404
      onSuccess: (_, id) => {
        qc.removeQueries({ queryKey: ["challenges", "one", id] });
        return refresh();
      },
    }),
    claim: useMutation({ mutationFn: challengesRepository.claim, onSettled: refresh }),
    setPost: useMutation({
      mutationFn: ({ postId, from, to, day }: { postId: number; from: number; to: number; day?: string }) =>
        challengesRepository.setPost(postId, from, to, day),
      onSettled: refresh,
    }),
  };
}

export const planQuery = (id: number) => queryOptions({ queryKey: ["challenges", "plan", id], queryFn: ({ signal }) => challengesRepository.plan(id, signal) });

export function useSavePlan(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (days: PlanDayInput[]) => challengesRepository.savePlan(id, days),
    onSuccess: (plan) => qc.setQueryData(planQuery(id).queryKey, plan),
  });
}

/** Ticks at once and undoes it if the server refuses. */
export function usePlanTick(id: number, own: boolean) {
  const qc = useQueryClient();
  const key = planQuery(id).queryKey;
  type Tick = { day: number; key: string; done: boolean };
  const apply = (v: Tick, done: boolean) =>
    qc.setQueryData<Plan>(
      key,
      (p) =>
        p && {
          ...p,
          my_checks: withTick(p.my_checks, v.day, v.key, done),
          owner_checks: own ? withTick(p.owner_checks, v.day, v.key, done) : p.owner_checks,
        },
    );
  return useMutation({
    mutationFn: (v: Tick) => challengesRepository.tick(id, v.day, v.key, v.done),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      apply(v, v.done);
    },
    // undo only this tick: others may still be in flight
    onError: (_, v) => apply(v, !v.done),
    // the owner's tick can pass today, which changes the challenge's progress
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: key }), own && qc.invalidateQueries({ queryKey: challengeQuery(id).queryKey })]),
  });
}

/** Keyed by the viewer: the owner's private notes must not outlive a sign-out. */
export const logsQuery = (id: number, viewerId: number) =>
  queryOptions({ queryKey: ["challenges", "logs", id, viewerId], queryFn: ({ signal }) => challengesRepository.logs(id, signal) });

export function useSaveLog(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (log: DayLog) => challengesRepository.saveLog(id, log),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["challenges", "logs", id] }),
  });
}
