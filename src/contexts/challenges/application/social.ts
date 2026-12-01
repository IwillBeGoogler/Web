import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { nextPageRequest, type PageRequest } from "@/shared/http";
import type { Review } from "../domain/challenges";
import { challengesRepository as repo } from "../infrastructure/challengesRepository";

const LIMIT = 20;

export const catalogQuery = (q: string) =>
  infiniteQueryOptions({
    queryKey: ["challenges", "catalog", q],
    queryFn: ({ pageParam, signal }) => repo.catalog(q, pageParam, signal),
    initialPageParam: { limit: LIMIT } as PageRequest,
    getNextPageParam: (l) => nextPageRequest(l.meta, LIMIT),
  });
export const copiesQuery = (id: number) => queryOptions({ queryKey: ["challenges", "copies", id], queryFn: ({ signal }) => repo.copies(id, signal) });
export const badgesQuery = (username: string) =>
  queryOptions({ queryKey: ["challenges", "badges", username], queryFn: ({ signal }) => repo.badges(username, signal) });
// outside ["challenges"]: accepting uses the link up, and a refetch would flash "invalid"
export const inviteQuery = (token: string) =>
  queryOptions({ queryKey: ["challenge-invite", token], queryFn: ({ signal }) => repo.invitePreview(token, signal), retry: false });
export const commentCountsQuery = (id: number) =>
  queryOptions({ queryKey: ["challenges", "comment-counts", id], queryFn: ({ signal }) => repo.commentCounts(id, signal) });
export const commentsQuery = (id: number, day: number) =>
  queryOptions({ queryKey: ["challenges", "comments", id, day], queryFn: ({ signal }) => repo.comments(id, day, signal) });
/** Keyed by the viewer: the owner's private reviews must not outlive a sign-out. */
export const reviewsQuery = (id: number, viewerId: number) =>
  queryOptions({ queryKey: ["challenges", "reviews", id, viewerId], queryFn: ({ signal }) => repo.reviews(id, signal) });

/** Every change to a challenge's social side refreshes the challenge data. */
export function useSocialMutations() {
  const qc = useQueryClient();
  const onSettled = () => qc.invalidateQueries({ queryKey: ["challenges"] });
  return {
    rest: useMutation({ mutationFn: (v: { id: number; date: string; on: boolean }) => repo.rest(v.id, v.date, v.on), onSettled }),
    pause: useMutation({ mutationFn: (v: { id: number; start: string; days: number }) => repo.pause(v.id, v.start, v.days), onSettled }),
    catalog: useMutation({ mutationFn: (v: { id: number; on: boolean }) => repo.setCatalog(v.id, v.on), onSettled }),
    invite: useMutation({ mutationFn: (v: { id: number; partner: boolean }) => repo.invite(v.id, v.partner) }),
    revoke: useMutation({ mutationFn: repo.revokeInvites }),
    accept: useMutation({ mutationFn: (v: { token: string; timezone: string }) => repo.acceptInvite(v.token, v.timezone), onSettled }),
    unpair: useMutation({ mutationFn: (v: { id: number; partnerId: number }) => repo.unpair(v.id, v.partnerId), onSettled }),
    comment: useMutation({ mutationFn: (v: { id: number; day: number; body: string }) => repo.addComment(v.id, v.day, v.body), onSettled }),
    removeComment: useMutation({ mutationFn: repo.removeComment, onSettled }),
    review: useMutation({ mutationFn: (v: { id: number; review: Review }) => repo.saveReview(v.id, v.review), onSettled }),
  };
}
