import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileBadges } from "@/contexts/challenges/ui/ProfileBadges";
import { tokens } from "@/shared/api";
import { i18n } from "@/shared/i18n";
import { me, signIn } from "@/test/fixtures";
import { renderRouted } from "@/test/render";
import { api, server } from "@/test/server";
import { cells, detailSchema, needsComeback } from "../domain/challenges";
import { progress, weeks } from "../domain/results";
import { Catalog } from "./Catalog";
import { ChallengePage } from "./ChallengePage";
import { InvitePage } from "./InvitePage";
import { ReportPage } from "./ReportPage";

const today = new Date().toISOString().slice(0, 10);
const ago = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const base = {
  id: 1,
  user_id: 99,
  author: "a",
  title: "SD",
  days: 30,
  visibility: "public",
  timezone: "UTC",
  start_date: ago(1),
  stats: { days_done: 0, current_streak: 0, best_streak: 0, today: 2, ended: false, end_date: ago(-28), freezes_available: 1 },
};
const mine = {
  ...base,
  rest_left_this_month: 2,
  partners: [{ challenge_id: 5, user_id: 3, author: "mate", start_date: ago(1), days: 30, days_done: 1, current_streak: 1 }],
};
const plan = {
  days: [1, 2].map((n) => ({ day: n, week: "W", topic: `Topic ${n}`, items: [{ key: `k${n}`, kind: "task", text: `Do ${n}` }] })),
  owner_checks: {},
  my_checks: {},
};
const place = (id: number, author: string) => ({ challenge_id: id, user_id: id, author, start_date: ago(1), days: 30, days_done: 1, current_streak: 1 });

const sent: string[] = [];
const record = async ({ request }: { request: Request }) => {
  sent.push(`${request.method} ${new URL(request.url).pathname.replace(/^.*\/challenge/, "/challenge")} ${await request.text()}`);
  return new HttpResponse(null, { status: 204 });
};
const serve = (challenge: unknown = mine) =>
  server.use(
    http.get(api("/me"), () => HttpResponse.json({ data: { ...me, id: 99 } })),
    http.get(api("/challenges/1"), () => HttpResponse.json({ data: challenge })),
    http.get(api("/challenges/1/plan"), () => HttpResponse.json({ data: plan })),
    http.get(api("/challenges/1/logs"), () => HttpResponse.json({ data: [{ day: 1, minutes: 30 }] })),
    http.get(api("/challenges/1/copies"), () => HttpResponse.json({ data: [place(1, "a"), place(2, "rival")] })),
    http.get(api("/challenges/1/comment-counts"), () => HttpResponse.json({ data: { "2": 1 } })),
    http.get(api("/challenges/1/days/2/comments"), () =>
      HttpResponse.json({ data: [{ id: 7, day: 2, user_id: 3, author: "mate", body: "Nice work", created_at: `${today}T00:00:00Z` }] }),
    ),
    http.get(api("/challenges/1/reviews"), () => HttpResponse.json({ data: null })),
    http.post(api("/challenges/1/days/2/comments"), record),
    http.delete(api("/challenge-comments/7"), record),
    http.post(api("/challenges/1/rest"), record),
    http.post(api("/challenges/1/pause"), record),
    http.patch(api("/challenges/1"), record),
    http.delete(api("/challenges/1/invites"), record),
    http.delete(api("/challenges/1/partners/5"), record),
    http.put(api("/challenges/1/weeks/1/review"), record),
    http.post(api("/challenges/1/invites"), () => HttpResponse.json({ data: { token: "tok", partner: true, expires_at: today } }, { status: 201 })),
  );

describe("challenge social features", () => {
  afterEach(() => {
    tokens.set(null);
    sent.length = 0;
    vi.restoreAllMocks();
  });

  it("derives rest, frozen and paused cells", () => {
    const c = detailSchema.parse({
      ...base,
      days: 5,
      start_date: "2026-03-01",
      skips: [
        { date: "2026-03-02", kind: "pause" },
        { date: "2026-03-03", kind: "rest" },
      ],
      stats: { ...base.stats, today: 5, frozen: ["2026-03-04"] },
    });
    const all = cells(c);
    expect(all.map((x) => `${x.n}:${x.state}`)).toEqual(["1:missed", "0:paused", "2:rest", "3:frozen", "4:missed", "5:today"]);
    expect(needsComeback(all)).toBe(false);
    expect(needsComeback(cells({ ...c, skips: [], stats: { ...c.stats, frozen: [] } }))).toBe(true);
    expect(weeks(all, [{ day: 2, note: "", minutes: 15, proof_url: "" }])).toEqual([{ week: 1, done: 0, late: 0, missed: 2, minutes: 15 }]);
    const paused = cells({ ...c, skips: [{ date: "2026-03-02", kind: "pause" }], stats: { ...c.stats, today: 1, paused: true, frozen: [] } });
    expect(paused[0]?.state).toBe("missed");
    expect(paused[2]?.state).toBe("future");
  });

  it("counts a frozen day ticked later as learned", () => {
    const c = detailSchema.parse({ ...base, days: 3, start_date: "2026-03-01", stats: { ...base.stats, today: 3, frozen: ["2026-03-02"] } });
    const all = cells(c, { days: plan.days, owner_checks: { "2": ["k2"] } });
    expect(all[1]).toMatchObject({ state: "frozen", late: true });
    expect(progress(all)).toEqual({ onTime: 0, learned: 1, total: 3 });
  });

  it("lets the owner rest, pause, invite, list and unpair", async () => {
    i18n.set("en");
    signIn();
    serve();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { user } = await renderRouted(<ChallengePage id={1} />);
    expect(await screen.findByRole("heading", { name: "Leaderboard" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "@mate" })).toBeInTheDocument();
    await user.click(screen.getByText("Invite and settings"));
    expect(screen.getByText(/Streak freezes: 1/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Partner link (one person)" }));
    expect(await screen.findByDisplayValue(/\/invite#tok$/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Revoke all links" }));
    await user.click(screen.getByRole("checkbox", { name: "Show in the catalog" }));
    await user.click(screen.getByRole("button", { name: "Pause" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByText("Topic 2", { selector: "summary span" }));
    await user.click(await screen.findByRole("button", { name: "Make this a rest day" }));
    expect(await screen.findByText("Nice work")).toBeInTheDocument();
    await user.click(within(screen.getByRole("region", { name: "Comments" })).getByRole("button", { name: "Delete" }));
    await user.type(screen.getByRole("textbox", { name: "Add a comment" }), "Thanks");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(screen.getByRole("button", { name: "Report" }));
    expect(await screen.findByRole("dialog", { name: "Report comment" })).toBeInTheDocument();
    await waitFor(() => expect(sent).toHaveLength(7));
    expect(sent).toContain(`POST /challenges/1/rest {"date":"${today}"}`);
    expect(sent).toContain(`POST /challenges/1/pause {"start_date":"${today}","days":3}`);
    expect(sent).toContain('PATCH /challenges/1 {"in_catalog":true}');
    expect(sent).toContain('POST /challenges/1/days/2/comments {"body":"Thanks"}');
  });

  it("summarises weeks and saves the owner's review", async () => {
    i18n.set("en");
    signIn();
    serve();
    const { user } = await renderRouted(<ReportPage id={1} />);
    expect(await screen.findByText(/Week 1: 0 on time/)).toBeInTheDocument();
    await user.click(await screen.findByText("Weekly review (only you see it)"));
    await user.type(await screen.findByRole("textbox", { name: "What went well?" }), "Focus");
    await user.click(screen.getByRole("button", { name: "Save review" }));
    await waitFor(() => expect(sent).toContain('PUT /challenges/1/weeks/1/review {"answers":["Focus","","","",""]}'));
  });

  it("shows the catalog, profile badges and an invite", async () => {
    i18n.set("en");
    signIn();
    serve();
    server.use(
      http.get(api("/challenges/catalog"), () => HttpResponse.json({ data: [{ ...base, copy_count: 4 }], meta: { limit: 20, has_more: false } })),
      http.get(api("/users/a/challenge-badges"), () => HttpResponse.json({ data: [{ threshold: 7, challenge_id: 1, title: "SD" }] })),
      http.post(api("/challenge-invites/preview"), () =>
        HttpResponse.json({ data: { challenge_id: 1, author: "a", title: "Join me", days: 30, start_date: today, partner: true } }),
      ),
      http.post(api("/challenge-invites/accept"), async (x) => {
        await record(x);
        return HttpResponse.json({ data: { ...base, id: 2 } }, { status: 201 });
      }),
    );
    const list = await renderRouted(<Catalog />);
    expect(await screen.findByText(/4 copies/)).toBeInTheDocument();
    list.unmount();
    const badges = await renderRouted(<ProfileBadges username="a" />);
    expect(await screen.findByRole("link", { name: "7 day streak" })).toBeInTheDocument();
    badges.unmount();
    const { user } = await renderRouted(<InvitePage token="tok" />);
    expect(await screen.findByRole("heading", { name: "Join me" })).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Join" }));
    await waitFor(() => expect(sent.join()).toContain('"token":"tok"'));
  });

  it("refuses a link without a token", async () => {
    i18n.set("en");
    await renderRouted(<InvitePage token="" />);
    expect(await screen.findByRole("heading", { name: "This invite is not valid anymore" })).toBeInTheDocument();
  });
});
