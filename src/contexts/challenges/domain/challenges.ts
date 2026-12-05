import { z } from "zod";
import type { MessageKey } from "@/shared/i18n";

export const MIN_DAYS = 7;
export const MAX_DAYS = 365;
export const LENGTHS = [30, 50, 100] as const;

const list = <S extends z.ZodType>(s: S) =>
  z
    .array(s)
    .nullable()
    .optional()
    .transform((v) => (v ?? []) as z.output<S>[]);

/** The reader's link to the Telegram bot; `enabled` false hides the feature. */
export const telegramSchema = z.object({ enabled: z.boolean(), linked: z.boolean().default(false), linked_at: z.string().nullish() });
export type TelegramStatus = z.infer<typeof telegramSchema>;
/** Only a Telegram deep link is ever opened. */
export const telegramLinkSchema = z.object({ url: z.url().startsWith("https://t.me/") });

export const visibilitySchema = z.enum(["public", "private"]);
export type Visibility = z.infer<typeof visibilitySchema>;

export const challengeSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  author: z.string().default(""),
  title: z.string(),
  description: z.string().default(""),
  days: z.number(),
  visibility: visibilitySchema,
  timezone: z.string(),
  start_date: z.string(),
  days_done: z.number().default(0),
  /** Rest and paused dates. */
  skips: list(z.object({ date: z.string(), kind: z.enum(["rest", "pause"]) })),
  in_catalog: z.boolean().default(false),
  copy_count: z.number().default(0),
  /** Linked posts, drafts too; only on the owner's running list. */
  post_ids: list(z.number()),
});
export type Challenge = z.infer<typeof challengeSchema>;

export const daySchema = z.object({
  date: z.string(),
  n: z.number(),
  post_id: z.number(),
  title: z.string(),
  slug: z.string(),
  author: z.string(),
  /** Published after the day it fills: shown late, not counted. */
  late: z.boolean().default(false),
});
export type Day = z.infer<typeof daySchema>;

/**
 * The days a post may fill when published: from the start to today (in the
 * challenge's zone), newest first, paused dates left out.
 */
export function postDays(c: Pick<Challenge, "start_date" | "days" | "skips">, today: string): { n: number; date: string }[] {
  const paused = new Set(c.skips.filter((s) => s.kind === "pause").map((s) => s.date));
  const start = Date.parse(`${c.start_date}T00:00:00Z`);
  const out: { n: number; date: string }[] = [];
  for (let i = 0, n = 0; n < c.days; i++) {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    if (date > today) break;
    if (paused.has(date)) continue;
    out.push({ n: ++n, date });
  }
  return out.reverse();
}

export const statsSchema = z.object({
  days_done: z.number(),
  current_streak: z.number(),
  best_streak: z.number(),
  today: z.number(),
  ended: z.boolean(),
  end_date: z.string(),
  paused: z.boolean().default(false),
  /** Missed dates a streak freeze covered. */
  frozen: list(z.string()),
  freezes_available: z.number().default(0),
});

/** A leaderboard row, also a partner's progress. */
export const standingSchema = z.object({
  challenge_id: z.number(),
  user_id: z.number(),
  author: z.string(),
  start_date: z.string(),
  days: z.number(),
  days_done: z.number(),
  current_streak: z.number(),
});
export type Standing = z.infer<typeof standingSchema>;

export const detailSchema = challengeSchema.extend({
  stats: statsSchema,
  entries: list(daySchema),
  /** Dates passed by ticking the whole plan day. */
  checked: list(z.string()),
  /** The public challenge this one was copied from. */
  copied_from: z.object({ id: z.number(), author: z.string(), title: z.string() }).optional(),
  copies: z.number().default(0),
  followers: z.number().default(0),
  is_following: z.boolean().default(false),
  cheers_today: z.number().default(0),
  cheered_today: z.boolean().default(false),
  /** Reminder settings; only the owner gets them. */
  reminders: z.boolean().optional(),
  remind_at: z.string().optional(),
  /** The issued certificate, revoked or not. */
  certificate_id: z.string().optional(),
  /** Owner only. */
  rest_left_this_month: z.number().optional(),
  partners: list(standingSchema),
});
export type ChallengeDetail = z.infer<typeof detailSchema>;

export const certificateSchema = z.object({
  id: z.string(),
  /** Missing once the challenge is deleted or while it is private. */
  challenge_id: z.number().optional(),
  holder_name: z.string(),
  username: z.string(),
  title: z.string(),
  days: z.number(),
  days_done: z.number(),
  best_streak: z.number(),
  start_date: z.string(),
  end_date: z.string(),
  issued_at: z.string(),
  revoked_at: z.string().optional(),
  revoke_reason: z.string().optional(),
});
export type Certificate = z.infer<typeof certificateSchema>;

export const CERTIFICATE_MIN_DAYS = 30;

/** Mirrors the server's rule: 30+ days, 90% done, ended (or the last day with every day done). */
export function canClaim({ days, stats: s }: ChallengeDetail) {
  return days >= CERTIFICATE_MIN_DAYS && s.days_done * 10 >= days * 9 && (s.ended || (s.today === days && s.days_done >= days));
}

/** The owner's record of one day; the note reaches only the owner. */
export const dayLogSchema = z.object({ day: z.number(), note: z.string().default(""), minutes: z.number().default(0), proof_url: z.string().default("") });
export type DayLog = z.infer<typeof dayLogSchema>;
export const MAX_NOTE = 4000;
export const MAX_MINUTES = 1440;

export const inviteLinkSchema = z.object({ token: z.string(), partner: z.boolean(), expires_at: z.string() });
export type InviteLink = z.infer<typeof inviteLinkSchema>;
export const invitePreviewSchema = z.object({
  challenge_id: z.number(),
  author: z.string(),
  title: z.string(),
  description: z.string().default(""),
  days: z.number(),
  start_date: z.string(),
  partner: z.boolean(),
});

export const dayCommentSchema = z.object({
  id: z.number(),
  day: z.number(),
  user_id: z.number(),
  author: z.string(),
  body: z.string(),
  created_at: z.string(),
});
export type DayComment = z.infer<typeof dayCommentSchema>;
export const MAX_COMMENT = 2000;

export const reviewSchema = z.object({ week: z.number(), answers: z.array(z.string()) });
export type Review = z.infer<typeof reviewSchema>;
export const MAX_ANSWER = 1000;

export const badgeSchema = z.object({ threshold: z.number(), challenge_id: z.number(), title: z.string() });

export const MAX_PAUSE_DAYS = 14;

export const placeSchema = z.object({ challenge: challengeSchema, day: z.number(), of: z.number() });
export type PostPlace = z.infer<typeof placeSchema>;

const msg = (k: MessageKey) => k;

/** Messages are i18n keys. */
export const challengeInputSchema = z.object({
  title: z.string().trim().min(1, msg("challenge.err.title")).max(120, msg("challenge.err.titleLong")),
  description: z.string().trim().max(1000, msg("challenge.err.descriptionLong")),
  days: z
    .number({ error: msg("challenge.err.days") })
    .int(msg("challenge.err.days"))
    .min(MIN_DAYS, msg("challenge.err.days"))
    .max(MAX_DAYS, msg("challenge.err.days")),
  visibility: visibilitySchema,
  start_date: z.iso.date(msg("challenge.err.startDate")),
});
export type ChallengeInput = z.infer<typeof challengeInputSchema>;
export type ReminderSettings = { reminders?: boolean; remind_at?: string };
export type NewChallenge = ChallengeInput & { timezone: string };
/** A start date is sent only when it is chosen or moved. */
export type ChallengePatch = Omit<ChallengeInput, "days" | "start_date"> & { start_date?: string };

export const localTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export const MAX_START_AHEAD = 365;

/** The calendar date "YYYY-MM-DD" in the zone, `ahead` days from now. */
export function dateIn(zone: string, now = Date.now(), ahead = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now + ahead * 86_400_000);
}

/** The instant the date begins in the zone, in epoch milliseconds. */
export function startsAt(date: string, zone: string) {
  const wall = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  const offset = (at: number) => {
    const p = Object.fromEntries(wall.formatToParts(at).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year ?? 0, (p.month ?? 1) - 1, p.day ?? 1, p.hour ?? 0, p.minute ?? 0, p.second ?? 0) - at;
  };
  const utc = Date.parse(`${date}T00:00:00Z`);
  // the second pass settles a clock change between the guess and the result
  return utc - offset(utc - offset(utc));
}

/** Whole days, hours, minutes and seconds left; zeros once passed. */
export function timeLeft(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return { days: Math.floor(s / 86_400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60 };
}

export type DayState = "done" | "late" | "partial" | "missed" | "today" | "future" | "rest" | "paused" | "frozen";
/** `late` marks a rest or frozen day whose items were all ticked afterwards. */
export type Cell = { n: number; date: string; state: DayState; entry: Day | undefined; late?: boolean };

/** What `cells` needs of the plan: each day's items and the owner's ticks. */
type Ticks = { days: { day: number; items: { key: string }[] }[]; owner_checks: Record<string, string[]> };

/**
 * One cell per date of the challenge, in order. A past day that did not count
 * is "late" when all its items were ticked afterwards, "partial" when some
 * were; neither counts for the streak or the certificate. A paused date has no
 * day number (`n` is 0) and moves the end later.
 */
export function cells(c: ChallengeDetail, plan?: Ticks): Cell[] {
  const done = new Map(c.entries.map((e) => [e.date, e]));
  const start = Date.parse(`${c.start_date}T00:00:00Z`);
  const checked = new Set(c.checked);
  const frozen = new Set(c.stats.frozen);
  const skips = new Map(c.skips.map((s) => [s.date, s.kind]));
  const days = new Map(plan?.days.map((d) => [d.day, d.items]));
  const unfinished = (n: number): DayState => {
    const items = days.get(n) ?? [];
    const keys = new Set(plan?.owner_checks[n]);
    const ticked = items.filter((i) => keys.has(i.key)).length;
    if (!ticked) return "missed";
    return ticked === items.length ? "late" : "partial";
  };
  const out: Cell[] = [];
  for (let i = 0, n = 0; n < c.days; i++) {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    if (skips.get(date) === "pause") {
      out.push({ n: 0, date, state: "paused", entry: undefined });
      continue;
    }
    n++;
    const entry = done.get(date);
    // during a pause "today" stays on the day before it, which is over
    const past = c.stats.ended || (c.stats.today > 0 && (n < c.stats.today || (c.stats.paused && n === c.stats.today)));
    let state: DayState;
    if ((entry && !entry.late) || checked.has(date)) state = "done";
    else if (entry?.late) state = "late";
    else if (skips.get(date) === "rest") state = "rest";
    else if (frozen.has(date)) state = "frozen";
    else if (n === c.stats.today && !past) state = "today";
    else state = past ? unfinished(n) : "future";
    const late = past && (state === "rest" || state === "frozen") && unfinished(n) === "late";
    out.push({ n, date, state, entry, ...(late && { late }) });
  }
  return out;
}

/** True after three or more past days in a row went undone. */
export function needsComeback(all: Cell[]) {
  const past = all.filter((c) => c.state === "done" || c.state === "late" || c.state === "partial" || c.state === "missed");
  return past.length >= 3 && past.slice(-3).every((c) => c.state !== "done");
}
