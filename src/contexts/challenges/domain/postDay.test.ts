import { describe, expect, it } from "vitest";
import { type Challenge, postDays } from "./challenges";

const c = { start_date: "2026-03-01", days: 30, skips: [{ date: "2026-03-03", kind: "pause" }] } as Challenge;

describe("postDays", () => {
  it("lists the days from the start to today, newest first, without paused ones", () => {
    expect(postDays(c, "2026-03-04")).toEqual([
      { n: 3, date: "2026-03-04" },
      { n: 2, date: "2026-03-02" },
      { n: 1, date: "2026-03-01" },
    ]);
  });

  it("is empty before the start and stops at the last day", () => {
    expect(postDays(c, "2026-02-28")).toEqual([]);
    expect(postDays({ ...c, days: 2, skips: [] }, "2026-04-01")).toHaveLength(2);
  });
});
