import { screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { tokens } from "@/shared/api";
import { i18n } from "@/shared/i18n";
import { me, signIn } from "@/test/fixtures";
import { renderRouted } from "@/test/render";
import { api, server } from "@/test/server";
import sd100 from "../domain/__fixtures__/sd100.txt?raw";
import { ChallengePage } from "./ChallengePage";

const challenge = {
  id: 1,
  user_id: 99,
  author: "a",
  title: "SD",
  days: 100,
  visibility: "public",
  timezone: "UTC",
  start_date: "2026-02-27",
  stats: { days_done: 0, current_streak: 0, best_streak: 0, today: 2, ended: false, end_date: "2026-06-06" },
};
const day = (n: number) => ({
  day: n,
  week: "Week 1: Foundations",
  topic: `Topic ${n}`,
  items: [
    { key: `video${n}`, kind: "video", text: `Watch ${n}`, url: "https://example.com/v" },
    { key: `task${n}`, kind: "task", text: `Do ${n}` },
  ],
});
const plan = { days: [day(1), day(2)], owner_checks: { "2": ["video2"] }, my_checks: {} };

const serve = (data: unknown = plan) =>
  server.use(
    http.get(api("/challenges/1"), () => HttpResponse.json({ data: challenge })),
    http.get(api("/challenges/1/plan"), () => HttpResponse.json({ data })),
  );
const task = () => screen.findByRole("checkbox", { name: "Task: Do 2" });

describe("challenge plan", () => {
  afterEach(() => tokens.set(null));

  it("shows today's items, the owner's ticks and the week list", async () => {
    i18n.set("en");
    serve();
    await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("heading", { name: "Topic 2" })).toBeInTheDocument();
    expect(await task()).not.toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Task: Do 1" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Watch 2" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("1/2 done")).toBeInTheDocument();
    expect(screen.getByText("Topic 1")).toBeInTheDocument();
    expect(screen.queryByLabelText("Upload plan")).not.toBeInTheDocument();
  });

  it("ticks at once and sends it", async () => {
    i18n.set("en");
    signIn();
    let ticked = false;
    serve();
    server.use(
      http.get(api("/challenges/1/plan"), () => HttpResponse.json({ data: { ...plan, my_checks: ticked ? { "2": ["task2"] } : {} } })),
      http.put(api("/challenges/1/plan/2/items/task2"), () => {
        ticked = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = await renderRouted(<ChallengePage id={1} />);
    await user.click(await task());
    await waitFor(async () => expect(await task()).toBeChecked());
    await waitFor(() => expect(ticked).toBe(true));
  });

  it("undoes a refused tick", async () => {
    i18n.set("en");
    signIn();
    serve();
    server.use(http.put(api("/challenges/1/plan/2/items/task2"), () => HttpResponse.json({ status: 400, detail: "tick refused" }, { status: 400 })));
    const { user } = await renderRouted(<ChallengePage id={1} />);
    await user.click(await task());
    expect(await screen.findByText("tick refused")).toBeInTheDocument();
    await waitFor(async () => expect(await task()).not.toBeChecked());
  });

  it("asks a signed-out reader to sign in", async () => {
    i18n.set("en");
    serve();
    const { user } = await renderRouted(<ChallengePage id={1} />);
    await user.click(await task());
    expect(await task()).not.toBeChecked();
    expect(screen.getByText("Sign in to tick items off.")).toBeInTheDocument();
  });

  it("lets the owner upload a plan file and refuses a bad one", async () => {
    i18n.set("en");
    signIn();
    let sent: { days: unknown[] } | undefined;
    serve({ days: [], owner_checks: {}, my_checks: {} });
    server.use(
      http.get(api("/me"), () => HttpResponse.json({ data: { ...me, id: 99 } })),
      http.put(api("/challenges/1/plan"), async ({ request }) => {
        sent = (await request.json()) as { days: unknown[] };
        return HttpResponse.json({ data: plan });
      }),
    );
    const { user } = await renderRouted(<ChallengePage id={1} />);
    const input = await screen.findByLabelText("Upload plan");
    await user.upload(input, new File(["### Day 1: A\n- **Task:** a\n### Day 1: B\n- **Task:** b\n"], "bad.md", { type: "text/markdown" }));
    expect(await screen.findByText(/This day appears twice/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save plan" })).toBeDisabled();
    await user.upload(input, new File([sd100], "plan.md", { type: "text/markdown" }));
    expect(await screen.findByText("Days found: 100")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() => expect(sent?.days).toHaveLength(100));
    expect(await screen.findByRole("heading", { name: "Topic 2" })).toBeInTheDocument();
  });

  it("keeps the page when the plan fails", async () => {
    i18n.set("en");
    serve();
    server.use(http.get(api("/challenges/1/plan"), () => HttpResponse.json({ status: 500, detail: "boom" }, { status: 500 })));
    await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("heading", { name: "SD" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Daily plan" })).not.toBeInTheDocument();
  });
});
