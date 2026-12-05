import { z } from "zod";
import { http } from "@/shared/api";
import { dataEnvelope, type PageRequest, pageEnvelope } from "@/shared/http";
import {
  badgeSchema,
  type ChallengePatch,
  certificateSchema,
  challengeSchema,
  type DayLog,
  dayCommentSchema,
  dayLogSchema,
  detailSchema,
  inviteLinkSchema,
  invitePreviewSchema,
  type NewChallenge,
  placeSchema,
  type ReminderSettings,
  type Review,
  reviewSchema,
  standingSchema,
  telegramLinkSchema,
  telegramSchema,
} from "../domain/challenges";
import { type PlanDayInput, planSchema } from "../domain/plan";

export type Tab = "active" | "following" | "mine";

const done = () => undefined;
const rows = <S extends z.ZodType>(s: S) =>
  z
    .array(s)
    .nullable()
    .transform((v) => (v ?? []) as z.output<S>[]);

export const challengesRepository = {
  list: (tab: Tab, r: PageRequest, signal?: AbortSignal) =>
    http("/challenges", { query: { tab, limit: r.limit, cursor: r.cursor }, schema: pageEnvelope(challengeSchema), signal }),
  get: async (id: number, signal?: AbortSignal) => (await http(`/challenges/${id}`, { schema: dataEnvelope(detailSchema), signal })).data,
  /** The signed-in writer's running challenges, with their linked post ids. */
  running: async (signal?: AbortSignal) =>
    (
      await http("/me/challenges", {
        schema: dataEnvelope(rows(challengeSchema)),
        signal,
      })
    ).data,
  /** The day a post counts for; null when it counts in none (404). */
  async ofPost(postId: number, signal?: AbortSignal) {
    try {
      return (await http(`/posts/${postId}/challenge`, { schema: dataEnvelope(placeSchema), signal })).data;
    } catch (x) {
      if ((x as { status?: number }).status === 404) return null;
      throw x;
    }
  },
  create: async (body: NewChallenge) => (await http("/challenges", { method: "POST", body, schema: dataEnvelope(challengeSchema) })).data,
  update: async (id: number, body: ChallengePatch) => (await http(`/challenges/${id}`, { method: "PATCH", body, schema: dataEnvelope(challengeSchema) })).data,
  /** The caller's own copy of a public challenge, starting today. */
  copy: async (id: number, timezone: string) =>
    (await http(`/challenges/${id}/copy`, { method: "POST", body: { timezone }, schema: dataEnvelope(challengeSchema) })).data,
  remove: (id: number) => http(`/challenges/${id}`, { method: "DELETE" }).then(done),
  setReminders: (id: number, body: ReminderSettings) => http(`/challenges/${id}`, { method: "PATCH", body }).then(done),
  follow: (id: number, on: boolean) => http(`/challenges/${id}/follow`, { method: on ? "POST" : "DELETE" }).then(done),
  cheer: (id: number) => http(`/challenges/${id}/cheer`, { method: "POST" }).then(done),
  plan: async (id: number, signal?: AbortSignal) => (await http(`/challenges/${id}/plan`, { schema: dataEnvelope(planSchema), signal })).data,
  savePlan: async (id: number, days: PlanDayInput[]) =>
    (await http(`/challenges/${id}/plan`, { method: "PUT", body: { days }, schema: dataEnvelope(planSchema) })).data,
  tick: (id: number, day: number, key: string, on: boolean) => http(`/challenges/${id}/plan/${day}/items/${key}`, { method: on ? "PUT" : "DELETE" }).then(done),
  logs: async (id: number, signal?: AbortSignal) =>
    (
      await http(`/challenges/${id}/logs`, {
        schema: dataEnvelope(rows(dayLogSchema)),
        signal,
      })
    ).data,
  saveLog: (id: number, { day, ...body }: DayLog) => http(`/challenges/${id}/logs/${day}`, { method: "PUT", body }).then(done),
  rest: (id: number, date: string, on: boolean) =>
    (on ? http(`/challenges/${id}/rest`, { method: "POST", body: { date } }) : http(`/challenges/${id}/rest/${date}`, { method: "DELETE" })).then(done),
  pause: (id: number, start_date: string, days: number) => http(`/challenges/${id}/pause`, { method: "POST", body: { start_date, days } }).then(done),
  setCatalog: (id: number, in_catalog: boolean) => http(`/challenges/${id}`, { method: "PATCH", body: { in_catalog } }).then(done),
  catalog: (q: string, r: PageRequest, signal?: AbortSignal) =>
    http("/challenges/catalog", { query: { q: q || undefined, limit: r.limit, cursor: r.cursor }, schema: pageEnvelope(challengeSchema), signal }),
  copies: async (id: number, signal?: AbortSignal) => (await http(`/challenges/${id}/copies`, { schema: dataEnvelope(rows(standingSchema)), signal })).data,
  badges: async (username: string, signal?: AbortSignal) =>
    (await http(`/users/${encodeURIComponent(username)}/challenge-badges`, { schema: dataEnvelope(rows(badgeSchema)), signal })).data,
  invite: async (id: number, partner: boolean) =>
    (await http(`/challenges/${id}/invites`, { method: "POST", body: { partner }, schema: dataEnvelope(inviteLinkSchema) })).data,
  revokeInvites: (id: number) => http(`/challenges/${id}/invites`, { method: "DELETE" }).then(done),
  // the token goes in the body so that it reaches no server log
  invitePreview: async (token: string, signal?: AbortSignal) =>
    (await http("/challenge-invites/preview", { method: "POST", body: { token }, schema: dataEnvelope(invitePreviewSchema), signal })).data,
  acceptInvite: async (token: string, timezone: string) =>
    (await http("/challenge-invites/accept", { method: "POST", body: { token, timezone }, schema: dataEnvelope(challengeSchema) })).data,
  unpair: (id: number, partnerId: number) => http(`/challenges/${id}/partners/${partnerId}`, { method: "DELETE" }).then(done),
  commentCounts: async (id: number, signal?: AbortSignal) =>
    (await http(`/challenges/${id}/comment-counts`, { schema: dataEnvelope(z.record(z.string(), z.number())), signal })).data,
  comments: async (id: number, day: number, signal?: AbortSignal) =>
    (await http(`/challenges/${id}/days/${day}/comments`, { schema: dataEnvelope(rows(dayCommentSchema)), signal })).data,
  addComment: (id: number, day: number, body: string) => http(`/challenges/${id}/days/${day}/comments`, { method: "POST", body: { body } }).then(done),
  removeComment: (commentId: number) => http(`/challenge-comments/${commentId}`, { method: "DELETE" }).then(done),
  reviews: async (id: number, signal?: AbortSignal) => (await http(`/challenges/${id}/reviews`, { schema: dataEnvelope(rows(reviewSchema)), signal })).data,
  saveReview: (id: number, { week, answers }: Review) => http(`/challenges/${id}/weeks/${week}/review`, { method: "PUT", body: { answers } }).then(done),
  certificate: async (id: string, signal?: AbortSignal) =>
    (await http(`/certificates/${encodeURIComponent(id)}`, { schema: dataEnvelope(certificateSchema), signal })).data,
  claim: async (id: number) => (await http(`/challenges/${id}/certificate`, { method: "POST", schema: dataEnvelope(certificateSchema) })).data,
  telegram: async (signal?: AbortSignal) => (await http("/me/telegram", { schema: dataEnvelope(telegramSchema), signal })).data,
  telegramLink: async () => (await http("/me/telegram/link", { method: "POST", schema: dataEnvelope(telegramLinkSchema) })).data.url,
  telegramUnlink: () => http("/me/telegram", { method: "DELETE" }).then(done),
  /** day is the challenge date the post fills; empty means its publish date. */
  link: (id: number, postId: number, day = "") => http(`/challenges/${id}/posts/${postId}`, { method: "PUT", ...(day && { body: { day } }) }).then(done),
  unlink: (id: number, postId: number) => http(`/challenges/${id}/posts/${postId}`, { method: "DELETE" }).then(done),
  /** Moves a post from one challenge to another (0 means none), onto day when given. */
  async setPost(postId: number, from: number, to: number, day = "") {
    if (from === to && !(to && day)) return;
    if (from && from !== to) await challengesRepository.unlink(from, postId);
    if (to) await challengesRepository.link(to, postId, day);
  },
};
