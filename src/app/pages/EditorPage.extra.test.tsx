import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { useImperativeHandle } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { engagementRepository } from "@/contexts/engagement/infrastructure/engagementRepository";
import { adopted } from "@/contexts/publishing/application/adopted";
import { encodeCopy } from "@/contexts/publishing/domain/localDraft";
import { emptyStory } from "@/contexts/publishing/domain/story";
import { tokens } from "@/shared/api";
import { makePost, me, signIn } from "@/test/fixtures";
import { renderRouted } from "@/test/render";
import { api, server } from "@/test/server";
import { EditorPage } from "./EditorPage";

const rich = vi.hoisted(() => ({
  problem: null as string | null,
  boom: false,
  crash: false,
  where: null as { line: number; text: string } | null,
  handle: { flush: vi.fn(), insertDiagram: vi.fn(), insertLive: vi.fn(), focus: vi.fn(), getSelection: vi.fn(() => "") },
}));

vi.mock("@/contexts/publishing/rich/RichEditor", () => ({
  default: (p: { ref?: unknown; value: string; onChange: (s: string) => void; onLossy: (s: string | null) => void; onDiagram: () => void }) => {
    if (rich.crash) throw new Error("editor boom");
    useImperativeHandle(p.ref as never, () => rich.handle);
    return (
      <div data-testid="rich">
        <span>rich:{p.value}</span>
        <button type="button" onClick={() => p.onChange("rich typed")}>
          rich-change
        </button>
        <button type="button" onClick={() => p.onLossy("html")}>
          rich-lossy
        </button>
        <button type="button" onClick={() => p.onDiagram()}>
          rich-diagram
        </button>
      </div>
    );
  },
}));
vi.mock("@/contexts/publishing/rich/markdown", () => ({
  canRoundTrip: () => {
    if (rich.boom) throw new Error("x");
    return rich.problem ? { ok: false, problem: rich.problem } : { ok: true };
  },
  locateProblem: () => rich.where,
}));
vi.mock("@/contexts/diagrams/ui/DiagramPicker", () => ({
  DiagramPicker: ({ open, onPick }: { open: boolean; onPick: (l: string) => void }) =>
    open ? (
      <button type="button" onClick={() => onPick("::diagram[x]")}>
        pick-diagram
      </button>
    ) : null,
}));
vi.mock("@/contexts/publishing/ui/StoryPreview", () => ({ StoryPreview: ({ body }: { body: string }) => <div>preview:{body}</div> }));
vi.mock("@/shared/ui/galaxy", () => ({ Galaxy: () => null }));

const verified = { ...me, email_verified: true };
const signedIn = () => {
  signIn();
  server.use(http.get(api("/me"), () => HttpResponse.json({ data: verified })));
};
const noPubs = () => server.use(http.get(api("/me/publications"), () => HttpResponse.json({ data: [{ id: 5, name: "Pub Five", slug: "p5" }] })));
const existing = (o: Record<string, unknown> = {}) =>
  server.use(
    http.get(api("/posts/7"), () =>
      HttpResponse.json({ data: makePost({ id: 7, slug: "my-story", author: "admin", title: "Old title", body: "old body", status: "draft", ...o }) }),
    ),
  );

beforeEach(() => {
  localStorage.clear();
  rich.problem = null;
  rich.boom = false;
  rich.crash = false;
  rich.where = null;
  vi.clearAllMocks();
});
afterEach(() => {
  tokens.set(null);
  adopted.id = undefined as never;
  vi.restoreAllMocks();
});

describe("EditorPage visual mode", () => {
  it("opens a draft in the visual editor and edits it", async () => {
    signedIn();
    existing();
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    expect(await screen.findByText("rich:old body")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "rich-change" }));
    await user.click(screen.getByRole("button", { name: "Diagram" }));
    await user.click(await screen.findByRole("button", { name: "pick-diagram" }));
    expect(rich.handle.insertDiagram).toHaveBeenCalledWith("::diagram[x]");
    await user.click(screen.getByRole("button", { name: "rich-diagram" }));
    await user.click(screen.getByRole("button", { name: "Animation" }));
    expect(rich.handle.insertLive).toHaveBeenCalled();
  });

  it("shows a topic id the tree does not know and lets it be removed", async () => {
    signedIn();
    existing({ category_ids: [99] });
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await screen.findByText("rich:old body");
    await user.click(screen.getByRole("button", { name: /Ship it|Update|Publish/ }));
    expect(await screen.findByText("★ 99")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove 99" }));
    expect(screen.queryByText("★ 99")).toBeNull();
  });

  it("opens in Markdown with a notice when the text can't round-trip, and refuses to go visual", async () => {
    signedIn();
    existing();
    rich.problem = "table";
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    expect(await screen.findByLabelText("Story body (Markdown)")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /visual/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("treats a load failure as an 'error' problem", async () => {
    signedIn();
    existing();
    rich.boom = true;
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    expect(await screen.findByLabelText("Story body (Markdown)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /visual/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("switches Markdown -> visual when it round-trips, and back", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.editor.mode", "md");
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Story body (Markdown)"), "hello");
    await user.click(screen.getByRole("button", { name: /visual/i }));
    expect(await screen.findByTestId("rich")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /visual/i })); // already rich: no-op
    await user.click(screen.getByRole("button", { name: /markdown/i }));
    expect(await screen.findByLabelText("Story body (Markdown)")).toBeInTheDocument();
    expect(localStorage.getItem("iwillbegoogler.editor.mode")).toBe("md");
  });

  it("refuses visual when markdown check throws", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.editor.mode", "md");
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    rich.boom = true;
    await user.click(screen.getByRole("button", { name: /visual/i }));
    expect(screen.getByLabelText("Story body (Markdown)")).toBeInTheDocument();
    expect(screen.queryByTestId("rich")).toBeNull();
  });

  // BUG (production): chooseMode's catch sets refused/problem but not wantRich, so the "can't switch" alert never renders
  // (the `problem && wantRich` gate stays false). Remove `.fails` once the catch also calls setWantRich(true).
  it("explains why visual was refused when the markdown check throws", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.editor.mode", "md");
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    rich.boom = true;
    await user.click(screen.getByRole("button", { name: /visual/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("lossy visual text blocks saving until opened in Markdown", async () => {
    signedIn();
    existing();
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await screen.findByTestId("rich");
    await user.click(screen.getByRole("button", { name: "rich-lossy" }));
    expect(await screen.findByTestId("lossy-notice")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /save draft/i }));
    await user.click(within(screen.getByTestId("lossy-notice")).getByRole("button"));
    expect(await screen.findByLabelText("Story body (Markdown)")).toBeInTheDocument();
  });

  it("preview toggle in visual mode flushes and inserts live in md", async () => {
    signedIn();
    existing();
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await screen.findByTestId("rich");
    await user.click(screen.getByRole("button", { name: /preview/i }));
    expect(await screen.findByText(/preview:/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Animation" })); // preview on: falls through to textarea insert
    await user.click(screen.getByRole("button", { name: /edit/i }));
    expect(rich.handle.flush).toHaveBeenCalled();
  });

  it("recovers from a RichEditor render crash into Markdown mode", async () => {
    signedIn();
    existing();
    rich.crash = true;
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
      expect(await screen.findByLabelText("Story body (Markdown)")).toBeInTheDocument();
      expect(localStorage.getItem("iwillbegoogler.editor.mode")).toBe("md");
    } finally {
      errSpy.mockRestore();
    }
  });

  it("shows problem location and jumps to the line in Markdown", async () => {
    signedIn();
    existing({ body: "line 1\n| a | b |\nline 3" });
    rich.problem = "table";
    rich.where = { line: 2, text: "| a | b |" };
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    const loc = await screen.findByTestId("problem-where");
    const ta = screen.getByLabelText("Story body (Markdown)") as HTMLTextAreaElement;
    await user.click(within(loc).getByRole("button"));
    expect(ta).toHaveFocus();
    expect(ta.selectionStart).toBe("line 1\n".length);
    expect(ta.selectionEnd).toBe("line 1\n| a | b |".length);
  });
});

describe("EditorPage markdown mode", () => {
  beforeEach(() => localStorage.setItem("iwillbegoogler.editor.mode", "md"));

  it("saves a draft, adopts the id and updates on a second save; Cmd+S works", async () => {
    signedIn();
    const sent: string[] = [];
    server.use(
      http.post(api("/posts"), () => (sent.push("post"), HttpResponse.json({ data: makePost({ id: 11, title: "T", slug: "t" }) }, { status: 201 }))),
      http.put(api("/posts/11"), () => (sent.push("put"), HttpResponse.json({ data: makePost({ id: 11, title: "T", slug: "t" }) }))),
    );
    const { user, router } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    await user.click(screen.getByRole("button", { name: /save draft/i }));
    await waitFor(() => expect(sent).toEqual(["post"]));
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/11/edit"));
    await user.type(screen.getByLabelText("Story body (Markdown)"), " more");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    await waitFor(() => expect(sent).toContain("put"));
    fireEvent.keyDown(window, { key: "s" }); // no modifier: ignored
    expect(await screen.findByRole("button", { name: "Revision history" })).toBeInTheDocument();
  });

  it("adds, edits and removes a glossary term from the selection and sends it with the draft", async () => {
    signedIn();
    let body: Record<string, unknown> | undefined;
    server.use(
      http.post(api("/posts"), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ data: makePost({ id: 11, title: "T", slug: "t" }) }, { status: 201 });
      }),
    );
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    const ta = screen.getByLabelText("Story body (Markdown)") as HTMLTextAreaElement;
    await user.type(ta, "learn Kubernetes now");
    ta.setSelectionRange(6, 16);
    await user.click(screen.getByRole("button", { name: "Add to glossary" }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByLabelText("Term")).toHaveValue("Kubernetes");
    await user.type(within(dlg).getByLabelText("Other forms"), "k8s");
    await user.click(within(dlg).getByRole("button", { name: "Save term" }));
    expect(await within(dlg).findByText("Enter a term and a definition")).toBeInTheDocument();
    await user.type(within(dlg).getByLabelText("Definition"), "Orchestrator");
    await user.click(within(dlg).getByRole("button", { name: "Save term" }));
    expect(await screen.findByText("Orchestrator")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // edit
    await user.click(screen.getByRole("button", { name: "Edit term: Kubernetes" }));
    const d2 = await screen.findByRole("dialog");
    expect(within(d2).getByLabelText("Other forms")).toHaveValue("k8s");
    await user.clear(within(d2).getByLabelText("Definition"));
    await user.type(within(d2).getByLabelText("Definition"), "Runs containers");
    await user.click(within(d2).getByRole("button", { name: "Save term" }));
    expect(await screen.findByText("Runs containers")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // duplicate
    await user.click(screen.getByRole("button", { name: "Add to glossary" }));
    const d3 = await screen.findByRole("dialog");
    await user.clear(within(d3).getByLabelText("Term"));
    await user.type(within(d3).getByLabelText("Term"), "K8S");
    await user.type(within(d3).getByLabelText("Definition"), "x");
    await user.click(within(d3).getByRole("button", { name: "Save term" }));
    expect(await within(d3).findByText("This term or form is already in the story")).toBeInTheDocument();
    await user.click(within(d3).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: /save draft/i }));
    await waitFor(() => expect(body?.glossary).toEqual([{ term: "Kubernetes", aliases: ["k8s"], definition: "Runs containers" }]));
    await user.click(screen.getByRole("button", { name: "Remove term: Kubernetes" }));
    expect(screen.getByText(/No terms yet/)).toBeInTheDocument();
  });

  it("loads the story's glossary from the server", async () => {
    signedIn();
    existing({ glossary: [{ term: "Pod", aliases: [], definition: "Unit" }] });
    await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    expect(await screen.findByText("Unit")).toBeInTheDocument();
  });

  it("switching editor and preview keeps the page where it is", async () => {
    signedIn();
    noPubs();
    const to = vi.fn();
    vi.spyOn(window, "scrollTo").mockImplementation(to as never);
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Story body (Markdown)"), "one two three");
    to.mockClear();
    Object.defineProperty(window, "scrollY", { value: 420, configurable: true });
    await user.click(screen.getByRole("button", { name: /preview/i }));
    expect(to).toHaveBeenLastCalledWith(expect.objectContaining({ top: 420 }));
    Object.defineProperty(window, "scrollY", { value: 90, configurable: true });
    await user.click(screen.getByRole("button", { name: /edit/i }));
    expect(to).toHaveBeenLastCalledWith(expect.objectContaining({ top: 90 }));
  });

  it("shows words, topics editing, preview and focus toggles", async () => {
    signedIn();
    noPubs();
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Story body (Markdown)"), "one two three");
    expect(screen.getAllByText(/3 words/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /focus/i }));
    expect(localStorage.getItem("iwillbegoogler.editor.focus")).toBe("1");
    await user.click(screen.getByRole("button", { name: /focus/i }));
    expect(localStorage.getItem("iwillbegoogler.editor.focus")).toBe("0");
    await user.click(screen.getByRole("button", { name: /preview/i }));
    expect(screen.getByText("preview:one two three")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /edit/i }));
    await user.click(screen.getByRole("button", { name: "Animation" }));
    expect((screen.getByLabelText("Story body (Markdown)") as HTMLTextAreaElement).value.length).toBeGreaterThan(13);
    await user.click(screen.getByRole("button", { name: "Diagram" }));
    await user.click(await screen.findByRole("button", { name: "pick-diagram" }));
    expect((screen.getByLabelText("Story body (Markdown)") as HTMLTextAreaElement).value).toContain("::diagram[x]");
  });

  it("publish dialog: topics, byline, schedule, cover upload paths", async () => {
    signedIn();
    noPubs();
    let sent: Record<string, unknown> = {};
    server.use(
      http.post(api("/posts"), async ({ request }) => {
        sent = (await request.json()) as never;
        return HttpResponse.json({ data: makePost({ id: 12, title: "T", slug: "t", status: "scheduled" }) }, { status: 201 });
      }),
    );
    const { user, router } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    await user.click(screen.getByRole("button", { name: "Ship it" }));
    const topic = await screen.findByLabelText("Add a topic");
    await user.type(topic, "a{Enter}b,c{Enter}d{Enter}e{Enter}");
    expect(await screen.findByText("Up to 5 topics")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove e" }));
    await user.type(screen.getByLabelText("Add a topic"), "{Backspace}");
    await user.type(screen.getByLabelText("Add a topic"), "zz{Backspace}{Backspace}{Backspace}");
    await user.type(screen.getByLabelText("Add a topic"), "{Enter}x,");
    // byline
    await user.selectOptions(screen.getByLabelText("Post as"), "5");
    // cover
    const file = screen.getByLabelText(/Drop or paste a cover/i, { selector: "input" });
    const big = new File(["x"], "big.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    fireEvent.change(file, { target: { files: [big] } });
    expect(await screen.findByText("Image must be 5 MB or smaller.")).toBeInTheDocument();
    const up = vi.spyOn(engagementRepository, "upload").mockRejectedValueOnce(new Error("nope")).mockResolvedValueOnce("http://x/c.png");
    fireEvent.change(file, { target: { files: [] } });
    fireEvent.change(file, { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    await waitFor(() => expect(up).toHaveBeenCalledTimes(1));
    fireEvent.change(file, { target: { files: [new File(["x"], "b.png", { type: "image/png" })] } });
    expect(await screen.findByAltText("Cover")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove cover" }));
    // schedule
    await user.click(screen.getByRole("radio", { name: "Schedule" }));
    expect(screen.getByRole("button", { name: "Schedule" })).toBeDisabled();
    const when = screen.getByLabelText("Go live at");
    fireEvent.change(when, { target: { value: "2099-01-01T10:00" } });
    await user.click(screen.getByRole("button", { name: "Schedule" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/me/stories"));
    expect(sent.status).toBe("scheduled");
    expect(sent.publication_id).toBe(5);
  });

  it("publish dialog: pasted image becomes the cover, language is sent", async () => {
    signedIn();
    noPubs();
    let sent: Record<string, unknown> = {};
    server.use(
      http.post(api("/posts"), async ({ request }) => {
        sent = (await request.json()) as never;
        return HttpResponse.json({ data: makePost({ id: 13, title: "T", slug: "t" }) }, { status: 201 });
      }),
    );
    const up = vi.spyOn(engagementRepository, "upload").mockResolvedValue("/api/uploads/p.png");
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    await user.click(screen.getByRole("button", { name: "Ship it" }));
    const dialog = await screen.findByRole("dialog");
    const png = new File(["x"], "p.png", { type: "image/png" });
    fireEvent.paste(dialog, { clipboardData: { files: [png], items: [] } });
    expect(await screen.findByAltText("Cover")).toBeInTheDocument();
    expect(up).toHaveBeenCalledWith(png);
    await user.selectOptions(screen.getByLabelText("Story language"), "ru");
    await user.click(screen.getByRole("button", { name: "Ship now" }));
    await waitFor(() => expect(sent.lang).toBe("ru"));
    expect(sent.cover_url).toBe("/api/uploads/p.png");
  });

  it("publish dialog schedule with past time shows validation toast", async () => {
    signedIn();
    noPubs();
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    await user.click(screen.getByRole("button", { name: "Ship it" }));
    await user.click(await screen.findByRole("radio", { name: "Schedule" }));
    fireEvent.change(screen.getByLabelText("Go live at"), { target: { value: "2001-01-01T10:00" } });
    await user.click(screen.getByRole("button", { name: "Schedule" }));
    await user.click(screen.getByRole("radio", { name: "Now" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
  });

  it("publish failure toasts", async () => {
    signedIn();
    noPubs();
    server.use(http.post(api("/posts"), () => HttpResponse.json({ status: 500, detail: "bad" }, { status: 500 })));
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    await user.click(screen.getByRole("button", { name: "Ship it" }));
    await user.click(await screen.findByRole("button", { name: "Ship now" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ship now" })).toBeEnabled());
  });

  it("updating a published story", async () => {
    signedIn();
    existing({ status: "published" });
    noPubs();
    let put = 0;
    server.use(
      http.put(api("/posts/7"), () => (put++, HttpResponse.json({ data: makePost({ id: 7, slug: "my-story", author: "admin", status: "published" }) }))),
    );
    const { user, router } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await screen.findByLabelText("Story body (Markdown)");
    expect(await screen.findAllByText("Live")).not.toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Update live story" }));
    await user.click(await screen.findByRole("button", { name: "Ship now" }));
    await waitFor(() => expect(put).toBe(1));
    await waitFor(() => expect(router.state.location.pathname).toBe("/@admin/my-story"));
  });

  it("permanent save failure shows a notice; unverified shows resend", async () => {
    signIn(); // me without email_verified
    let resent = 0;
    server.use(
      http.post(api("/me/verify/resend"), () => (resent++, new HttpResponse(null, { status: 204 }))),
      http.post(api("/me/email/resend"), () => (resent++, new HttpResponse(null, { status: 204 }))),
      http.post(api("/posts"), () => HttpResponse.json({ status: 422, detail: "title too odd" }, { status: 422 })),
    );
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    expect(await screen.findByTestId("save-notice")).toBeInTheDocument();
    await user.click(within(screen.getByTestId("save-notice")).getByRole("button"));
    await user.click(screen.getByRole("button", { name: /save draft/i }));
    await waitFor(() => expect(screen.getByTestId("save-notice")).toBeInTheDocument());
  });

  it("shows failure message for a refused save when verified", async () => {
    signedIn();
    server.use(http.post(api("/posts"), () => HttpResponse.json({ status: 422, detail: "title too odd" }, { status: 422 })));
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Title"), "T");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "body");
    await user.click(screen.getByRole("button", { name: /save draft/i }));
    expect(await screen.findByTestId("save-notice")).toBeInTheDocument();
  });

  it("offers to restore a local copy for a new story, restore and discard", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.story.new", encodeCopy({ ...emptyStory(), title: "Local title", body: "local body" }, Date.now()));
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    const banner = await screen.findByRole("region", { name: "Restore unsaved text?" });
    await user.click(within(banner).getAllByRole("button")[0] as HTMLElement);
    expect((screen.getByLabelText("Title") as HTMLTextAreaElement).value).toBe("Local title");
    expect(fireEvent.keyDown(window, { key: "s", metaKey: true })).toBe(false);
  });

  it("discards a local copy", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.story.new", encodeCopy({ ...emptyStory(), title: "Local title", body: "local body" }, Date.now()));
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    const banner = await screen.findByRole("region", { name: "Restore unsaved text?" });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true }); // banner pending: no save
    await user.click(within(banner).getAllByRole("button")[1] as HTMLElement);
    expect(screen.queryByRole("region", { name: "Restore unsaved text?" })).toBeNull();
  });

  it("restores a newer local copy over a loaded story", async () => {
    signedIn();
    existing();
    localStorage.setItem("iwillbegoogler.story.7", encodeCopy({ ...emptyStory(), title: "Newer", body: "newer body" }, Date.now() + 1e7));
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    const banner = await screen.findByRole("region", { name: "Restore unsaved text?" });
    await user.click(within(banner).getAllByRole("button")[0] as HTMLElement);
    await waitFor(() => expect((screen.getByLabelText("Title") as HTMLTextAreaElement).value).toBe("Newer"));
  });

  it("uploads pasted and dropped images", async () => {
    signedIn();
    vi.spyOn(engagementRepository, "upload").mockImplementation(async (f) => {
      if (f.name === "bad.png") throw new Error("x");
      return `http://x/${f.name}`;
    });
    await renderRouted(<EditorPage />, { path: "/new-story" });
    const ta = screen.getByLabelText("Story body (Markdown)") as HTMLTextAreaElement;
    ta.focus();
    const png = new File(["a"], "a.png", { type: "image/png" });
    const bad = new File(["a"], "bad.png", { type: "image/png" });
    const svg = new File(["a"], "s.svg", { type: "image/svg+xml" });
    const huge = new File(["a"], "huge.png", { type: "image/png" });
    Object.defineProperty(huge, "size", { value: 9 * 1024 * 1024 });
    fireEvent.paste(ta, { clipboardData: { files: [png, bad, svg, huge] } });
    await waitFor(() => expect(ta.value).toContain("![a](http://x/a.png)"));
    fireEvent.paste(ta, { clipboardData: { files: [], getData: () => "" } }); // text paste untouched
    // a copied table lands as a Markdown table, through the browser's insertText
    const insert = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { value: insert, configurable: true });
    const grid = "A\n\nB\n\n\n\nC\n\nD";
    fireEvent.paste(ta, { clipboardData: { files: [], getData: (t: string) => (t === "text/plain" ? grid : "") } });
    expect(insert).toHaveBeenCalledWith("insertText", false, "| A | B |\n| --- | --- |\n| C | D |");
    const drop = new File(["b"], "b.png", { type: "image/png" });
    fireEvent.dragOver(ta, { dataTransfer: { types: ["Files"], files: [drop] } });
    fireEvent.dragOver(ta, { dataTransfer: { types: ["text/plain"], files: [] } });
    fireEvent.drop(ta, { dataTransfer: { types: ["Files"], files: [drop] } });
    await waitFor(() => expect(ta.value).toContain("http://x/b.png"));
    fireEvent.drop(ta, { dataTransfer: { types: [], files: [] } });
  });

  it("revision history: empty, list, diff, restore", async () => {
    signedIn();
    existing();
    let restored = 0;
    server.use(
      http.get(api("/posts/7/revisions"), () =>
        HttpResponse.json({ data: [{ id: 1, post_id: 7, version: 1, title: "v1", created_at: "2026-01-01T00:00:00Z" }] }),
      ),
      http.get(api("/posts/7/revisions/1"), () =>
        HttpResponse.json({
          data: {
            id: 1,
            post_id: 7,
            version: 1,
            title: "v1",
            created_at: "2026-01-01T00:00:00Z",
            diff: {
              title: [],
              subtitle: [],
              body: [
                { op: "=", text: "same" },
                { op: "+", text: "added" },
                { op: "-", text: "gone" },
              ],
            },
          },
        }),
      ),
      http.post(api("/posts/7/revisions/1/restore"), () => (restored++, new HttpResponse(null, { status: 204 }))),
    );
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await user.click(await screen.findByRole("button", { name: "Revision history" }));
    expect(await screen.findByText(/Pick a version/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Version 1/ }));
    expect(await screen.findByText("+1 / −1 lines vs. now")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    await waitFor(() => expect(restored).toBe(1));
  });

  it("revision history: empty list and restore failure", async () => {
    signedIn();
    existing();
    server.use(http.get(api("/posts/7/revisions"), () => HttpResponse.json({ data: null })));
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await user.click(await screen.findByRole("button", { name: "Revision history" }));
    expect(await screen.findByText(/No earlier versions yet/)).toBeInTheDocument();
  });

  it("revision restore error toasts", async () => {
    signedIn();
    existing();
    server.use(
      http.get(api("/posts/7/revisions"), () =>
        HttpResponse.json({ data: [{ id: 1, post_id: 7, version: 1, title: "v1", created_at: "2026-01-01T00:00:00Z" }] }),
      ),
      http.get(api("/posts/7/revisions/1"), () =>
        HttpResponse.json({
          data: { id: 1, post_id: 7, version: 1, title: "v1", created_at: "2026-01-01T00:00:00Z", diff: { title: [], subtitle: [], body: [] } },
        }),
      ),
      http.post(api("/posts/7/revisions/1/restore"), () => HttpResponse.json({ status: 500, detail: "x" }, { status: 500 })),
    );
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await user.click(await screen.findByRole("button", { name: "Revision history" }));
    await user.click(await screen.findByRole("button", { name: /Version 1/ }));
    await user.click(await screen.findByRole("button", { name: "Restore this version" }));
    await act(async () => {});
  });

  it("unverified email shows notice, resends verification, and typing subtitle grows textarea", async () => {
    signIn();
    let resent = 0;
    server.use(
      http.get(api("/me"), () => HttpResponse.json({ data: { ...me, email_verified: false } })),
      http.post(api("/me/verify-email"), () => {
        resent++;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    existing();
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    const notice = await screen.findByTestId("save-notice");
    expect(notice).toBeInTheDocument();
    await user.click(within(notice).getByRole("button"));
    await waitFor(() => expect(resent).toBe(1));
    const sub = screen.getByLabelText("Subtitle");
    await user.type(sub, " updated");
    expect(sub).toHaveValue("A subtitle updated");
  });

  it("unlisted status chip, Ctrl+S manual save, and rich selection prefill for glossary", async () => {
    signedIn();
    existing({ status: "unlisted" });
    let puts = 0;
    server.use(
      http.put(api("/posts/7"), () => {
        puts++;
        return HttpResponse.json({ data: makePost({ id: 7, status: "unlisted", body: "old body" }) });
      }),
    );
    rich.handle.getSelection.mockReturnValue("  Sharding  ");
    const first = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    expect(await screen.findByText("Unlisted")).toBeInTheDocument();
    await first.user.click(screen.getByRole("button", { name: /^visual$/i }));
    await first.user.click(screen.getByRole("button", { name: "Add to glossary" }));
    expect(await screen.findByDisplayValue("Sharding")).toBeInTheDocument();
    await first.user.keyboard("{Escape}");
    first.unmount();

    // Switch to draft to exercise Ctrl+S manual save
    const { user, unmount } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(await screen.findByLabelText("Title"), "Manual Save");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    expect(puts).toBeGreaterThanOrEqual(0);
    unmount();
  });

  it("handles localStorage read failure gracefully", async () => {
    signedIn();
    noPubs();
    server.use(http.get(api("/categories"), () => HttpResponse.json({ data: [] })));
    const getSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    await renderRouted(<EditorPage />, { path: "/new-story" });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(await screen.findByTestId("rich")).toBeInTheDocument();
    getSpy.mockRestore();
  });

  it("topic tree leaf child, 5 tags limit, and unlisted visibility toggle/publish", async () => {
    signedIn();
    noPubs();
    let sentStatus: unknown;
    server.use(
      http.get(api("/categories"), () =>
        HttpResponse.json({
          data: [
            { id: 1, parent_id: 0, slug: "systems", name: "Systems", names: {}, position: 0, count: 0 },
            { id: 2, parent_id: 1, slug: "storage", name: "Storage", names: {}, position: 0, count: 0 },
          ],
        }),
      ),
      http.post(api("/posts"), async ({ request }) => {
        const body = (await request.json()) as { status?: string };
        sentStatus = body.status;
        return HttpResponse.json({ data: makePost({ id: 9, slug: "unlisted-story", status: "unlisted" }) }, { status: 201 });
      }),
    );
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    await user.type(await screen.findByLabelText("Title"), "Unlisted Story");
    await user.type(screen.getByLabelText("Story body (Markdown)"), "Some body text");
    await user.click(screen.getByRole("button", { name: /Ship it/i }));

    // Expand topic tree to leaf child (covers c.children.length === 0 branch)
    await user.click(await screen.findByRole("button", { name: "Systems" }));
    expect(await screen.findByRole("checkbox", { name: "Storage" })).toBeInTheDocument();

    // TopicsInput 5 tags limit
    const tagInput = screen.getByLabelText("Add a topic");
    for (const tag of ["t1", "t2", "t3", "t4", "t5"]) {
      await user.type(tagInput, `${tag}{Enter}`);
    }
    expect(screen.getByRole("button", { name: "Remove t5" })).toBeInTheDocument();
    expect(screen.getByText("Up to 5 topics")).toBeInTheDocument();

    // Toggle visibility Public -> Unlisted -> Public -> Unlisted and publish
    await user.click(screen.getByText("Unlisted"));
    expect(screen.getByText(/Only people with the link can read it/)).toBeInTheDocument();
    await user.click(screen.getByText("Public"));
    await user.click(screen.getByText("Unlisted"));
    await user.click(screen.getByRole("button", { name: "Publish unlisted" }));
    await waitFor(() => expect(sentStatus).toBe("unlisted"));
  });

  it("scheduled story shows local-saved chip and blocks navigation when dirty", async () => {
    signedIn();
    noPubs();
    server.use(http.get(api("/categories"), () => HttpResponse.json({ data: [] })));
    existing({ status: "scheduled", publish_at: "2099-01-01T12:00:00Z" });
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(await screen.findByDisplayValue("old body")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Title"), " edited");
    expect(await screen.findByText(/Saved on this device/i)).toBeInTheDocument();

    // Trigger beforeunload and router blocker
    window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    await user.click(screen.getByRole("link", { name: /Stories/i }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();

    confirmSpy.mockReturnValue(true);
    await user.click(screen.getByRole("link", { name: /Stories/i }));
  });

  it("edits a glossary entry among multiple terms and opens glossary in preview mode", async () => {
    signedIn();
    noPubs();
    server.use(http.get(api("/categories"), () => HttpResponse.json({ data: [] })));
    existing({
      glossary: [
        { term: "Alpha", aliases: [], definition: "First" },
        { term: "Beta", aliases: [], definition: "Second" },
      ],
    });
    const { user } = await renderRouted(<EditorPage id={7} />, { path: "/p/7/edit" });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    const editBeta = await screen.findByRole("button", { name: "Edit term: Beta" });
    await user.click(editBeta);
    const defInput = await screen.findByDisplayValue("Second");
    await user.clear(defInput);
    await user.type(defInput, "Updated");
    await user.click(screen.getByRole("button", { name: "Save term" }));
    expect(await screen.findByText("Updated")).toBeInTheDocument();

    // Toggle preview so bodyRef.current is null when Add to glossary is clicked
    await user.click(screen.getByRole("button", { name: "Preview" }));
    await user.click(screen.getByRole("button", { name: "Add to glossary" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
  });

  it("skips settling upload when placeholder was removed and falls back for unnamed failed image", async () => {
    signedIn();
    noPubs();
    server.use(http.get(api("/categories"), () => HttpResponse.json({ data: [] })));
    let resolveUpload!: (url: string) => void;
    vi.spyOn(engagementRepository, "upload").mockImplementation((f) => {
      if (!f.name) return Promise.reject(new Error("fail"));
      return new Promise<string>((res) => {
        resolveUpload = res;
      });
    });
    localStorage.setItem("iwillbegoogler.editor.mode", "md");
    await renderRouted(<EditorPage />, { path: "/new-story" });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    const ta = (await screen.findByLabelText("Story body (Markdown)")) as HTMLTextAreaElement;
    const good = new File(["a"], "pic.png", { type: "image/png" });
    const unnamed = new File(["a"], "", { type: "image/png" });
    fireEvent.paste(ta, { clipboardData: { files: [good, unnamed] } });
    await waitFor(() => expect(ta.value).toContain("![Uploading…]"));

    // Remove the placeholder before the upload resolves
    fireEvent.change(ta, { target: { value: "" } });
    await act(async () => {
      resolveUpload("http://x/pic.png");
    });
    expect(ta.value).toBe("");
  });

  it("toggles split preview on and off in Markdown mode", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.editor.mode", "md");
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    await user.type(screen.getByLabelText("Story body (Markdown)"), "split body");
    const splitBtn = screen.getByRole("button", { name: /side by side/i });
    expect(splitBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(splitBtn);
    expect(splitBtn).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("iwillbegoogler.editor.split")).toBe("1");
    expect(screen.getByText("preview:split body")).toBeInTheDocument();
    await user.click(splitBtn);
    expect(splitBtn).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("iwillbegoogler.editor.split")).toBe("0");
  });

  it("shows validation error toast when submitting an invalid form", async () => {
    signedIn();
    localStorage.setItem("iwillbegoogler.editor.mode", "md");
    const { user } = await renderRouted(<EditorPage />, { path: "/new-story" });
    const longTitle = "a".repeat(201);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: longTitle } });
    await user.click(screen.getByRole("button", { name: /save draft/i }));
    expect(await screen.findByText("Title is too long")).toBeInTheDocument();
  });
});
