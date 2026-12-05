import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import type { Challenge } from "../domain/challenges";
import { ChallengeSelect } from "./ChallengeSelect";

const c = { id: 7, title: "SD", days: 30, timezone: "UTC", start_date: "2026-03-01", skips: [] } as unknown as Challenge;

describe("ChallengeSelect", () => {
  beforeEach(() => {
    i18n.set("en");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-03T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("shows the day select only once a challenge is picked", () => {
    const { rerender } = render(<ChallengeSelect challenges={[c]} value={0} onChange={() => {}} onDay={() => {}} />);
    expect(screen.queryByLabelText("Day")).toBeNull();
    rerender(<ChallengeSelect challenges={[c]} value={7} onChange={() => {}} onDay={() => {}} />);
    expect(screen.getByLabelText("Day")).toBeTruthy();
  });

  it("labels past days late, not today, and reports the pick", async () => {
    const onDay = vi.fn();
    render(<ChallengeSelect challenges={[c]} value={7} onChange={() => {}} day="" onDay={onDay} />);
    expect(screen.getByRole("option", { name: "Day 3 · 2026-03-03" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Day 2 · 2026-03-02 (late)" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Day 1 · 2026-03-01 (late)" })).toBeTruthy();
    vi.useRealTimers();
    await userEvent.selectOptions(screen.getByLabelText("Day"), "2026-03-02");
    expect(onDay).toHaveBeenCalledWith("2026-03-02");
  });
});
