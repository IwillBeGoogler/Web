import { describe, expect, it } from "vitest";
import sd100 from "./__fixtures__/sd100.txt?raw";
import { doneCount, PLAN_TEMPLATE, parsePlanMarkdown, planToMarkdown, withTick } from "./plan";

const errorsOf = (md: string) => parsePlanMarkdown(md).errors.map((e) => e.message.replace("challenge.plan.err.", ""));

describe("parsePlanMarkdown", () => {
  it("reads the 100-day plan", () => {
    const { days, errors } = parsePlanMarkdown(sd100);
    expect(errors).toEqual([]);
    expect(days.map((d) => d.day)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    for (const d of days) expect(d.items.map((i) => i.kind)).toEqual(["video", "resource", "resource", "resource", "task"]);
    expect(days[0]).toMatchObject({ week: "Week 1: Foundations", topic: "What is system design" });
    expect(days[0]?.items[0]).toEqual({
      kind: "video",
      text: "How to Prepare for System Design Interviews w/ Meta Staff Engineer (Hello Interview)",
      url: "https://www.youtube.com/watch?v=Ru54dxzCyD0",
    });
    expect(days[0]?.items[4]?.url).toBeUndefined();
    expect(days[99]?.week).toBe("Week 15: Final");
  });

  it("reports mistakes", () => {
    const day = "### Day 1: A\n- **Task:** do\n";
    expect(errorsOf(day + day)).toEqual(["duplicateDay"]);
    expect(errorsOf("### Day 1: A\n")).toEqual(["noItems"]);
    expect(errorsOf("### Day 0: A\n- **Task:** do\n")).toEqual(["dayOutOfRange"]);
    expect(errorsOf(`### Day 1: A\n${"- **Task:** do\n".repeat(11)}`)).toEqual(["tooManyItems"]);
    expect(errorsOf(`### Day 1: ${"x".repeat(121)}\n- **Task:** do\n`)).toEqual(["tooLong"]);
    expect(errorsOf("### Day 1: A\n- **Video:** [v](http://x.dev)\n")).toEqual(["badUrl"]);
  });

  it("counts and toggles ticks", () => {
    const d = { day: 1, week: "", topic: "A", items: [{ key: "a", kind: "task" as const, text: "t", url: "" }] };
    const on = withTick({}, 1, "a", true);
    expect(doneCount(d, on)).toBe(1);
    expect(doneCount(d, withTick(on, 1, "a", false))).toBe(0);
  });
});

describe("planToMarkdown", () => {
  const parsed = (md: string) => {
    const r = parsePlanMarkdown(md);
    expect(r.errors).toEqual([]);
    return r.days;
  };
  const asPlan = (days: ReturnType<typeof parsed>) => days.map((d) => ({ ...d, items: d.items.map((i, n) => ({ key: String(n), url: "", ...i })) }));

  it("round-trips the template, the 100-day plan and awkward text", () => {
    for (const md of [PLAN_TEMPLATE, sd100]) expect(parsed(planToMarkdown(asPlan(parsed(md))))).toEqual(parsed(md));
    const odd = [
      { day: 1, week: "1-hafta", topic: "A", items: [{ kind: "video" as const, text: "a [b] (c)", url: "https://x.dev/Go_(lang)" }] },
      { day: 2, week: "", topic: "B", items: [{ kind: "task" as const, text: "do" }] },
    ];
    expect(parsed(planToMarkdown(asPlan(odd)))).toEqual(odd);
  });

  it("reports mistyped lines", () => {
    expect(errorsOf("### Dya 1: A\n")).toEqual(["badLine"]);
    expect(errorsOf("### Day 1: A\n- **Taks:** x\n- **Task:** y\n")).toEqual(["badLine"]);
  });
});
