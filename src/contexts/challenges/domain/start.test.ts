import { describe, expect, it } from "vitest";
import { dateIn, startsAt, timeLeft } from "./challenges";

describe("challenge start", () => {
  it("is midnight of the date in the challenge's zone", () => {
    expect(new Date(startsAt("2026-12-05", "Asia/Tashkent")).toISOString()).toBe("2026-12-04T19:00:00.000Z");
    expect(new Date(startsAt("2026-03-29", "Europe/Berlin")).toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(new Date(startsAt("2026-12-05", "UTC")).toISOString()).toBe("2026-12-05T00:00:00.000Z");
  });

  it("reads today in the zone", () => {
    const evening = Date.parse("2026-12-01T20:00:00Z");
    expect(dateIn("Asia/Tashkent", evening)).toBe("2026-12-02");
    expect(dateIn("UTC", evening, 1)).toBe("2026-12-02");
  });

  it("splits the time left", () => {
    expect(timeLeft(90_061_000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(timeLeft(-5)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
