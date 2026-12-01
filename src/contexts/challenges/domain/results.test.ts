import { describe, expect, it, vi } from "vitest";
import { drawShareCard, shareCard } from "../infrastructure/shareCard";
import type { Cell, ChallengeDetail, DayState } from "./challenges";
import { badges, progress, resultsMarkdown, weekdayStats } from "./results";

// 2026-03-02 is a Monday
const cell = (n: number, state: DayState): Cell => ({ n, date: `2026-03-0${n + 1}`, state, entry: undefined });
const list = [cell(1, "done"), cell(2, "late"), cell(3, "partial"), cell(4, "today"), cell(5, "future")];

describe("challenge results", () => {
  it("counts progress, badges and weekdays", () => {
    expect(progress(list)).toEqual({ onTime: 1, learned: 2, total: 5 });
    expect(badges(31)).toEqual([7, 30]);
    const week = weekdayStats(list);
    expect(week[0]).toEqual({ weekday: 0, done: 1, late: 0, missed: 0 });
    expect(week[2]?.missed).toBe(1);
    expect(week[3]).toEqual({ weekday: 3, done: 0, late: 0, missed: 0 });
  });

  it("writes the plan with ticks and states", () => {
    const c = { title: "SD", author: "a", start_date: "2026-03-02", stats: { end_date: "2026-03-06" } } as ChallengeDetail;
    const plan = {
      days: [{ day: 1, week: "", topic: "Intro", items: [{ key: "k", kind: "task" as const, text: "Read", url: "https://example.com" }] }],
      owner_checks: { "1": ["k"] },
      my_checks: {},
    };
    const md = resultsMarkdown(c, plan, list, (s) => s);
    expect(md).toContain("## 1. Intro");
    expect(md).toContain("- [x] [Read](https://example.com)");
    expect(md).not.toContain("## 2.");
  });

  it("draws the card and reports a missing canvas", async () => {
    const g = { fillRect: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    const card = { title: "SD", author: "a", lines: ["one"], states: list.map((c) => c.state), url: "https://example.com/challenges/1" };
    drawShareCard(g, card);
    expect(g.fillText).toHaveBeenCalledWith("@a", 60, 148);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(shareCard(card, "x")).rejects.toThrow("canvas unavailable");
    vi.restoreAllMocks();
  });
});
