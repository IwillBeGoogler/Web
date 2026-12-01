import { screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tokens } from "@/shared/api";
import { i18n } from "@/shared/i18n";
import { me, signIn } from "@/test/fixtures";
import { renderRouted } from "@/test/render";
import { api, server } from "@/test/server";
import sd100 from "../domain/__fixtures__/sd100.txt?raw";
import { ChallengePage } from "./ChallengePage";
import { ReportPage } from "./ReportPage";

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
    http.get(api("/challenges/1/logs"), () => HttpResponse.json({ data: [] })),
  );
const task = () => screen.findByRole("checkbox", { name: "Task: Do 2" });

describe("challenge plan", () => {
  afterEach(() => {
    tokens.set(null);
    vi.restoreAllMocks();
  });

  it("shows today's items, the owner's ticks and the week list", async () => {
    i18n.set("en");
    serve();
    await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("heading", { name: "Topic 2" })).toBeInTheDocument();
    expect(await task()).not.toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Task: Do 1" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Watch 2" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("1/2 done")).toBeInTheDocument();
    expect(screen.getByText("Topic 1", { selector: "summary span" })).toBeInTheDocument();
    expect(screen.getByText("This week")).toBeInTheDocument();
    expect(screen.getByText("Topic 2", { selector: "summary span" }).closest("li")).toHaveAttribute("aria-current", "date");
    expect(screen.queryByLabelText("Load from a .md file")).not.toBeInTheDocument();
  });

  it("marks late days, lists the missed ones and opens a day from the heatmap", async () => {
    i18n.set("en");
    signIn();
    serve({ days: [day(1), day(2), day(3), day(4)], owner_checks: { "1": ["video1", "task1"], "2": ["video2"] }, my_checks: {} });
    server.use(
      http.get(api("/me"), () => HttpResponse.json({ data: { ...me, id: 99 } })),
      http.get(api("/challenges/1"), () => HttpResponse.json({ data: { ...challenge, stats: { ...challenge.stats, today: 3 } } })),
    );
    const { user } = await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("button", { name: "Day 1, 2026-02-27: late" })).toBeInTheDocument();
    expect(screen.getByText(/Learned 1\/100, 1 of them late/)).toBeInTheDocument();
    expect(screen.getByText("1 past days to catch up")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Day 4, 2026-03-02: upcoming" }));
    expect(await screen.findByRole("checkbox", { name: "Task: Do 4" })).toBeDisabled();
  });

  it("reports totals, badges and weekdays", async () => {
    i18n.set("en");
    serve();
    server.use(http.get(api("/challenges/1"), () => HttpResponse.json({ data: { ...challenge, stats: { ...challenge.stats, best_streak: 8 } } })));
    await renderRouted(<ReportPage id={1} />);
    expect(await screen.findByRole("heading", { name: "Results" })).toBeInTheDocument();
    expect(screen.getByText("7 day streak")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "By weekday" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Download results (.md)" })).toBeInTheDocument();
  });

  it("saves the owner's private note, time and proof", async () => {
    i18n.set("en");
    signIn();
    let sent: unknown;
    serve();
    server.use(
      http.get(api("/me"), () => HttpResponse.json({ data: { ...me, id: 99 } })),
      http.get(api("/challenges/1/logs"), () => HttpResponse.json({ data: [{ day: 2, note: "old", minutes: 10 }] })),
      http.put(api("/challenges/1/logs/2"), async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = await renderRouted(<ChallengePage id={1} />);
    await user.click(await screen.findByRole("button", { name: "Day 2, 2026-02-28: today" }));
    const note = await screen.findByLabelText("My note (only you see it)");
    expect(note).toHaveValue("old");
    await user.type(screen.getByLabelText("Proof link"), "http://x");
    expect(screen.getByText(/https/, { selector: "p.text-danger" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Proof link"));
    await user.type(screen.getByLabelText("Proof link"), "https://example.com/pr");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual({ note: "old", minutes: 10, proof_url: "https://example.com/pr" }));
  });

  it("counts down before the first day", async () => {
    i18n.set("en");
    serve();
    server.use(
      http.get(api("/challenges/1"), () => HttpResponse.json({ data: { ...challenge, start_date: "2999-01-01", stats: { ...challenge.stats, today: 0 } } })),
    );
    await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("timer")).toHaveTextContent("seconds");
    expect(screen.getByRole("heading", { name: "Starts on 2999-01-01" })).toBeInTheDocument();
    expect(screen.getByText("Not started")).toBeInTheDocument();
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
    const input = await screen.findByLabelText("Load from a .md file");
    await user.upload(input, new File(["### Day 1: A\n- **Task:** a\n### Day 1: B\n- **Task:** b\n"], "bad.md", { type: "text/markdown" }));
    expect(await screen.findByText(/This day appears twice/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save plan" })).toBeDisabled();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.upload(input, new File([sd100], "plan.md", { type: "text/markdown" }));
    expect(await screen.findByText("Days found: 100")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() => expect(sent?.days).toHaveLength(100));
    expect(await screen.findByRole("heading", { name: "Topic 2" })).toBeInTheDocument();
  });

  it("lets the owner write the plan by hand from the example or the current one", async () => {
    i18n.set("en");
    signIn();
    let sent: { days: { topic: string }[] } | undefined;
    serve();
    server.use(
      http.get(api("/me"), () => HttpResponse.json({ data: { ...me, id: 99 } })),
      http.put(api("/challenges/1/plan"), async ({ request }) => {
        sent = (await request.json()) as typeof sent;
        return HttpResponse.json({ data: plan });
      }),
    );
    const { user } = await renderRouted(<ChallengePage id={1} />);
    const text = await screen.findByRole("textbox", { name: "Plan text" });
    expect(screen.getByRole("link", { name: "Download template" })).toHaveAttribute("download", "plan-template.md");
    await user.click(screen.getByRole("button", { name: "Edit current plan" }));
    expect((text as HTMLTextAreaElement).value).toContain("### Day 2: Topic 2");
    await user.clear(text);
    await user.click(screen.getByRole("button", { name: "Start from the example" }));
    expect(screen.getByText("Days found: 2")).toBeInTheDocument();
    await user.clear(text);
    await user.type(text, "### Day 3: Mine{Enter}- **Task:** Write");
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() => expect(sent?.days).toMatchObject([{ day: 3, topic: "Mine" }]));
    await waitFor(() => expect(text).toHaveValue(""));
  });

  it("lets the owner add, change and delete one day", async () => {
    i18n.set("en");
    signIn();
    type Sent = { days: { day: number; topic: string; items: unknown[] }[] };
    let sent: Sent | undefined;
    serve();
    server.use(
      http.get(api("/me"), () => HttpResponse.json({ data: { ...me, id: 99 } })),
      http.put(api("/challenges/1/plan"), async ({ request }) => {
        sent = (await request.json()) as Sent;
        const saved = sent.days.map((d) => ({ ...d, items: d.items.map((i, n) => ({ ...(i as object), key: `k${d.day}${n}` })) }));
        return HttpResponse.json({ data: { days: saved, owner_checks: {}, my_checks: {} } });
      }),
    );
    const { user } = await renderRouted(<ChallengePage id={1} />);
    const day = await screen.findByRole("combobox", { name: "Day" });
    expect(day).toHaveValue("3");
    expect(screen.getByLabelText("Week title (optional)")).toHaveValue("Week 1: Foundations");
    const save = screen.getByRole("button", { name: "Save day" });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText("Topic"), "DNS");
    await user.type(screen.getByLabelText("Item 3: text"), "Run dig");
    await user.type(screen.getByLabelText("Item 1: link (optional)"), "http://x.dev");
    expect(screen.getByText("Links must start with https://")).toBeInTheDocument();
    expect(save).toBeDisabled();
    await user.clear(screen.getByLabelText("Item 1: link (optional)"));
    await user.click(save);
    await waitFor(() => expect(sent?.days.map((d) => d.day)).toEqual([1, 2, 3]));
    expect(sent?.days[2]?.items).toEqual([{ kind: "task", text: "Run dig" }]);
    await waitFor(() => expect(day).toHaveValue("4"));

    await user.selectOptions(day, "1");
    expect(screen.getByLabelText("Topic")).toHaveValue("Topic 1");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Delete day" }));
    await waitFor(() => expect(sent?.days.map((d) => d.day)).toEqual([2, 3]));
  });

  it("marks a checklist day done and copies someone's challenge", async () => {
    i18n.set("en");
    signIn();
    let copied: { timezone?: string } | undefined;
    serve();
    server.use(
      http.get(api("/challenges/1"), () =>
        HttpResponse.json({
          data: { ...challenge, checked: ["2026-02-27"], copies: 2, copied_from: { id: 7, author: "b", title: "Origin" } },
        }),
      ),
      http.post(api("/challenges/1/copy"), async ({ request }) => {
        copied = (await request.json()) as typeof copied;
        return HttpResponse.json({ data: { ...challenge, id: 2 } }, { status: 201 });
      }),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { user } = await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("button", { name: "Day 1, 2026-02-27: done" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Copied from @b: Origin" })).toBeInTheDocument();
    expect(screen.getByText(/Copies: 2/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy to my challenges" }));
    await waitFor(() => expect(copied?.timezone).toBeTruthy());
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
