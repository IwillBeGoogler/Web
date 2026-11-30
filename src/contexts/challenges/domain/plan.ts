import { z } from "zod";
import type { MessageKey } from "@/shared/i18n";

export const PLAN_KINDS = ["video", "resource", "task"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

export const planItemSchema = z.object({ key: z.string(), kind: z.enum(PLAN_KINDS), text: z.string(), url: z.string().default("") });
export type PlanItem = z.infer<typeof planItemSchema>;
export const planDaySchema = z.object({ day: z.number(), week: z.string().default(""), topic: z.string(), items: z.array(planItemSchema) });
export type PlanDay = z.infer<typeof planDaySchema>;

/** Day number (as a string) to ticked item keys. */
const checks = z
  .record(z.string(), z.array(z.string()))
  .nullish()
  .transform((v) => v ?? {});
export const planSchema = z.object({
  days: z
    .array(planDaySchema)
    .nullish()
    .transform((v) => v ?? []),
  owner_checks: checks,
  my_checks: checks,
});
export type Plan = z.infer<typeof planSchema>;
export type Checks = Plan["my_checks"];

export type PlanDayInput = { day: number; week: string; topic: string; items: { kind: PlanKind; text: string; url?: string }[] };
export type PlanError = { line: number; message: MessageKey };
export type ParseResult = { days: PlanDayInput[]; errors: PlanError[] };

/** How many of the day's items are ticked. */
export const doneCount = (d: PlanDay, c: Checks) => {
  const keys = new Set(c[d.day]);
  return d.items.filter((i) => keys.has(i.key)).length;
};

/** The ticks with one item set or cleared. */
export function withTick(c: Checks, day: number, key: string, done: boolean): Checks {
  const rest = (c[day] ?? []).filter((k) => k !== key);
  return { ...c, [day]: done ? [...rest, key] : rest };
}

// the server's limits, so a bad file is reported before it is sent
const MAX_ITEMS = 10;
const MAX_TOPIC = 120;
const MAX_TEXT = 500;

const WEEK = /^## (.+)$/;
const DAY = /^### (?:[☐☑✅] )?Day (\d+): (.+)$/u;
const ITEM = /^- \*\*(Video|Resource(?: \d+)?|Task):\*\* (.+)$/;
const LINKED = /^\[(.*)\]\((\S+)\)(.*)$/;

/**
 * Reads a plan written as "## Week title" and "### Day N: Topic" headings
 * with "- **Video:**", "- **Resource 1:**" and "- **Task:**" lines.
 */
export function parsePlanMarkdown(md: string): ParseResult {
  const days: PlanDayInput[] = [];
  const errors: PlanError[] = [];
  const lines = new Map<PlanDayInput, number>();
  let week = "";
  let day: PlanDayInput | undefined;
  for (const [i, raw] of md.split("\n").entries()) {
    const line = raw.trimEnd();
    const fail = (message: MessageKey) => errors.push({ line: i + 1, message });
    if (line === "##" || line.startsWith("## ")) {
      week = (WEEK.exec(line)?.[1] ?? "").trim();
      day = undefined;
      continue;
    }
    if (line.startsWith("### ")) {
      const m = DAY.exec(line);
      day = undefined;
      if (!m) {
        fail("challenge.plan.err.badLine");
        continue;
      }
      day = { day: Number(m[1]), week, topic: (m[2] ?? "").trim(), items: [] };
      if (days.some((d) => d.day === day?.day)) fail("challenge.plan.err.duplicateDay");
      if (day.day < 1) fail("challenge.plan.err.dayOutOfRange");
      if (day.topic.length > MAX_TOPIC || week.length > MAX_TOPIC) fail("challenge.plan.err.tooLong");
      lines.set(day, i + 1);
      days.push(day);
      continue;
    }
    const m = day ? ITEM.exec(line) : null;
    // a mistyped item must not vanish silently
    if (day && !m && line.startsWith("- ")) fail("challenge.plan.err.badLine");
    if (!day || !m) continue;
    const label = m[1] ?? "";
    const rest = (m[2] ?? "").trim();
    const kind: PlanKind = label === "Video" ? "video" : label === "Task" ? "task" : "resource";
    const link = LINKED.exec(rest);
    const text = link ? `${link[1] ?? ""}${link[3] ?? ""}`.trim() : rest;
    const url = link?.[2];
    if (url && !url.startsWith("https://")) fail("challenge.plan.err.badUrl");
    if (text.length > MAX_TEXT || (url?.length ?? 0) > MAX_TEXT) fail("challenge.plan.err.tooLong");
    day.items.push(url ? { kind, text, url } : { kind, text });
    if (day.items.length === MAX_ITEMS + 1) fail("challenge.plan.err.tooManyItems");
  }
  for (const d of days) if (!d.items.length) errors.push({ line: lines.get(d) ?? 0, message: "challenge.plan.err.noItems" });
  return { days, errors };
}

/** An example to start from. The item labels are fixed; everything else is free text. */
export const PLAN_TEMPLATE = `## Week 1: Basics

### Day 1: What is system design

- **Video:** [Introduction video](https://www.youtube.com/watch?v=Ru54dxzCyD0)
- **Resource 1:** [System Design Primer](https://github.com/donnemartin/system-design-primer)
- **Resource 2:** [roadmap.sh](https://roadmap.sh/system-design)
- **Task:** Write a post with your goal.

### Day 2: Scalability

- **Resource 1:** Read chapter 1 of your book
- **Task:** List 5 things that break first at 100x traffic.
`;

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ");

/** The plan as the Markdown that parsePlanMarkdown reads. */
export function planToMarkdown(days: PlanDay[]) {
  let week = "";
  let resource = 0;
  const out: string[] = [];
  for (const d of days) {
    // an untitled "## " closes the previous week
    if (d.week !== week) out.push(`## ${oneLine(d.week)}`, "");
    week = d.week;
    out.push(`### Day ${d.day}: ${oneLine(d.topic)}`, "");
    resource = 0;
    for (const i of d.items) {
      const label = i.kind === "video" ? "Video" : i.kind === "task" ? "Task" : `Resource ${++resource}`;
      out.push(`- **${label}:** ${i.url ? `[${oneLine(i.text)}](${i.url})` : oneLine(i.text)}`);
    }
    out.push("");
  }
  return out.join("\n");
}
