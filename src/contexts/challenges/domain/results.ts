import type { Cell, ChallengeDetail, DayLog } from "./challenges";
import type { Plan } from "./plan";

export const BADGES = [7, 30, 50, 100] as const;

/** The streak lengths reached at least once. */
export const badges = (bestStreak: number) => BADGES.filter((n) => bestStreak >= n);

/** On time counts towards the streak; learned adds the days ticked later. */
export function progress(cells: Cell[]) {
  const onTime = cells.filter((c) => c.state === "done").length;
  return { onTime, learned: onTime + cells.filter((c) => c.state === "late" || c.late).length, total: cells.filter((c) => c.n > 0).length };
}

export type Week = { week: number; done: number; late: number; missed: number; minutes: number };

/** Totals of each week that has begun: day 1 to 7 is week 1. */
export function weeks(all: Cell[], logs: DayLog[]): Week[] {
  const out: Week[] = [];
  const spent = new Map(logs.map((l) => [l.day, l.minutes]));
  for (const c of all) {
    if (!c.n || c.state === "future") continue;
    const week = Math.ceil(c.n / 7);
    let row = out[week - 1];
    if (!row) {
      row = { week, done: 0, late: 0, missed: 0, minutes: 0 };
      out[week - 1] = row;
    }
    if (c.state === "done") row.done++;
    else if (c.state === "late") row.late++;
    else if (c.state === "missed" || c.state === "partial") row.missed++;
    row.minutes += spent.get(c.n) ?? 0;
  }
  return out;
}

export type Weekday = { weekday: number; done: number; late: number; missed: number };

/** Finished days by weekday, Monday first; today and later days are left out. */
export function weekdayStats(cells: Cell[]): Weekday[] {
  const out = Array.from({ length: 7 }, (_, weekday) => ({ weekday, done: 0, late: 0, missed: 0 }));
  for (const c of cells) {
    if (c.state !== "done" && c.state !== "late" && c.state !== "partial" && c.state !== "missed") continue;
    const row = out[(new Date(`${c.date}T00:00:00Z`).getUTCDay() + 6) % 7];
    if (row) row[c.state === "partial" ? "missed" : c.state] += 1;
  }
  return out;
}

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ");

/** The plan with the owner's ticks, day states and records, as Markdown. */
export function resultsMarkdown(c: ChallengeDetail, plan: Plan, cells: Cell[], stateName: (s: Cell["state"]) => string, logs: DayLog[] = []) {
  const p = progress(cells);
  const out = [`# ${oneLine(c.title)}`, "", `@${c.author} · ${c.start_date} – ${c.stats.end_date} · ${p.onTime}/${p.total} (+${p.learned - p.onTime})`, ""];
  const days = new Map(plan.days.map((d) => [d.day, d]));
  for (const cell of cells) {
    if (!cell.n) continue;
    const day = days.get(cell.n);
    if (!day && !cell.entry) continue;
    out.push(`## ${cell.n}. ${oneLine(day?.topic ?? cell.entry?.title ?? "")}`, "", `${cell.date} · ${stateName(cell.state)}`, "");
    const ticked = new Set(plan.owner_checks[cell.n]);
    for (const i of day?.items ?? []) {
      out.push(`- [${ticked.has(i.key) ? "x" : " "}] ${i.url ? `[${oneLine(i.text)}](${i.url})` : oneLine(i.text)}`);
    }
    const log = logs.find((l) => l.day === cell.n);
    if (log?.minutes) out.push("", `${log.minutes} min`);
    if (log?.proof_url) out.push("", log.proof_url);
    // the server sends notes to the owner only
    if (log?.note) out.push("", log.note);
    if (cell.entry) out.push("", `Story: ${oneLine(cell.entry.title)} (/@${cell.entry.author}/${cell.entry.slug})`);
    out.push("");
  }
  return out.join("\n");
}
