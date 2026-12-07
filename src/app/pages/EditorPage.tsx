import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, BookOpenTextIcon, Columns2Icon, HistoryIcon, ImageIcon, MaximizeIcon, SaveIcon, ShapesIcon, SparklesIcon, XIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useForm, useWatch } from "react-hook-form";
import { accountSecurityRepository } from "@/contexts/account/infrastructure/accountSecurityRepository";
import { runningChallengesQuery, useChallengeMutations } from "@/contexts/challenges/application/hooks";
import { ChallengeSelect } from "@/contexts/challenges/ui/ChallengeSelect";
import { myPublicationsQuery } from "@/contexts/collections/application/hooks";
import { DiagramPicker } from "@/contexts/diagrams/ui/DiagramPicker";
import { engagementRepository } from "@/contexts/engagement/infrastructure/engagementRepository";
import { useMe } from "@/contexts/identity/application/session";
import { displayName } from "@/contexts/identity/domain/account";
import { adopted } from "@/contexts/publishing/application/adopted";
import { useStorySaver } from "@/contexts/publishing/application/useStorySaver";
import { canAutosave, clockTime, type ServerStatus, sameStory } from "@/contexts/publishing/domain/autosave";
import { coverFromClipboard } from "@/contexts/publishing/domain/clipboardImage";
import type { GlossaryEntry } from "@/contexts/publishing/domain/glossary";
import { insertBlock, LIVE_STARTER } from "@/contexts/publishing/domain/insert";
import { type LocalCopy, localDraft, shouldOfferRestore } from "@/contexts/publishing/domain/localDraft";
import { gridTextToMarkdown, htmlTablesToMarkdown } from "@/contexts/publishing/domain/pasteTable";
import { diffStats } from "@/contexts/publishing/domain/revision";
import { emptyStory, normTags, STORY_LANGUAGES, type StoryForm, type StoryLang, storyFormSchema, storyToForm } from "@/contexts/publishing/domain/story";
import { type ImageResult, imageFiles, settlePlaceholder, shiftCaret, uploadImages } from "@/contexts/publishing/domain/uploadImages";
import { studioRepository } from "@/contexts/publishing/infrastructure/storyRepository";
import type { RichProblem } from "@/contexts/publishing/rich/markdown";
import type { RichHandle } from "@/contexts/publishing/rich/RichEditor";
import { GlossaryDialog, type GlossaryDraft, GlossaryPanel } from "@/contexts/publishing/ui/StoryGlossary";
import { StoryPreview } from "@/contexts/publishing/ui/StoryPreview";
import { postByIdQuery, topicsQuery } from "@/contexts/reading/application/queries";
import { postPath, readTime } from "@/contexts/reading/domain/post";
import { type TopicNode, topicName } from "@/contexts/reading/domain/topic";
import { reportError } from "@/shared/errorReporting";
import { ApiError, explainError } from "@/shared/http";
import { type MessageKey, useLang, useT } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { shortDate } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { confirm } from "@/shared/ui/confirm";
import { inputBoxCls } from "@/shared/ui/form";
import { Galaxy } from "@/shared/ui/galaxy";
import { Lens, Modal } from "@/shared/ui/modal";
import { Bone } from "@/shared/ui/states";
import { toast } from "@/shared/ui/toast";

// the visual editor (Tiptap, ProseMirror, marked) is its own chunk: it loads only when a story is opened in visual mode
const loadRichEditor = () => import("@/contexts/publishing/rich/RichEditor");
const loadRichMarkdown = () => import("@/contexts/publishing/rich/markdown");
const RichEditor = lazy(loadRichEditor);

const MODE_KEY = "iwillbegoogler.editor.mode";
const FOCUS_KEY = "iwillbegoogler.editor.focus";
const SPLIT_KEY = "iwillbegoogler.editor.split";
const readPref = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writePref = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {}
};

const MAX_COVER = 5 * 1024 * 1024;
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};

/** Pick up to 5 nodes of the topic tree; the first picked is the main one. */
function TopicTreePicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const t = useT();
  const lang = useLang();
  const q = useQuery(topicsQuery());
  const [open, setOpen] = useState<number | null>(null);
  const names = new Map<number, string>();
  const walk = (list: TopicNode[]) => {
    for (const n of list) {
      names.set(n.id, topicName(n, lang));
      walk(n.children);
    }
  };
  walk(q.data ?? []);
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]); // the checkbox is disabled at 5
  const row = (n: TopicNode, depth: number) => (
    <label key={n.id} className="flex cursor-pointer items-center gap-2 py-1 text-sm" style={{ paddingLeft: depth * 16 }}>
      <input type="checkbox" checked={value.includes(n.id)} disabled={!value.includes(n.id) && value.length >= 5} onChange={() => toggle(n.id)} />
      <span className="truncate">{topicName(n, lang)}</span>
    </label>
  );
  return (
    <div>
      <ul className="flex flex-wrap gap-2" aria-label={t("topics.pick")}>
        {value.map((id, i) => (
          <li key={id} className="tag">
            <span className="min-w-0 truncate">
              {i === 0 ? "★ " : ""}
              {names.get(id) ?? id}
            </span>
            <button
              type="button"
              aria-label={`Remove ${names.get(id) ?? id}`}
              className="grid size-5 place-items-center rounded-[2px] hover:bg-inverse hover:text-on-inverse"
              onClick={() => toggle(id)}
            >
              <XIcon className="size-3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 max-h-64 overflow-y-auto rounded-[var(--radius-sm)] border border-line-strong bg-card p-2">
        {(q.data ?? []).map((root) => (
          <div key={root.id}>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-expanded={open === root.id}
                aria-label={topicName(root, lang)}
                className="grid size-6 place-items-center text-muted hover:text-fg"
                onClick={() => setOpen(open === root.id ? null : root.id)}
              >
                {open === root.id ? "−" : "+"}
              </button>
              {row(root, 0)}
            </div>
            {open === root.id ? (
              <div className="ml-6">
                {root.children.map((c) => (
                  <div key={c.id}>
                    {row(c, 0)}
                    {c.children.length ? (
                      <details>
                        <summary className="cursor-pointer pl-4 font-mono text-[11px] text-muted">{c.children.length}</summary>
                        {c.children.map((g) => row(g, 1))}
                      </details>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function TopicsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const commit = () => {
    const next = normTags([...value, draft]);
    if (next.length > 5) return;
    onChange(next);
    setDraft("");
  };
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-card p-2 focus-within:border-fg focus-within:shadow-[2px_2px_0_0_var(--fg)]">
      {value.map((t) => (
        <span key={t} className="tag">
          <span className="min-w-0 truncate">#{t}</span>
          <button
            type="button"
            aria-label={`Remove ${t}`}
            className="grid size-5 place-items-center rounded-[2px] hover:bg-inverse hover:text-on-inverse"
            onClick={() => onChange(value.filter((x) => x !== t))}
          >
            <XIcon className="size-3" aria-hidden />
          </button>
        </span>
      ))}
      {value.length < 5 ? (
        <input
          value={draft}
          aria-label="Add a topic"
          placeholder="Add a topic…"
          className="min-w-24 flex-1 bg-transparent text-sm outline-none"
          onChange={(e) => setDraft(e.target.value.replace(",", ""))}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === ",") && draft.trim()) {
              e.preventDefault();
              commit();
            } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
          }}
        />
      ) : (
        <span className="self-center font-mono text-[11px] text-muted">Up to 5 topics</span>
      )}
      <span className="idx ml-auto self-center text-[11px]">{value.length}/5</span>
    </div>
  );
}

function PublishDialog({
  open,
  onOpenChange,
  form,
  onPublish,
  pending,
  initialVisibility = "published",
  challenge,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  form: ReturnType<typeof useForm<StoryForm>>;
  onPublish: (when: "now" | "later", visibility: "published" | "unlisted") => void;
  pending: boolean;
  initialVisibility?: "published" | "unlisted";
  /** Running challenges and the one picked; hidden when there is none. */
  challenge: Parameters<typeof ChallengeSelect>[0];
}) {
  const t = useT();
  const { me } = useMe();
  const pubs = useQuery({ ...myPublicationsQuery(), enabled: open });
  const publicationId = useWatch({ control: form.control, name: "publicationId" });
  const publishAt = useWatch({ control: form.control, name: "publishAt" });
  const [later, setLater] = useState(!!publishAt);
  const [visibility, setVisibility] = useState<"published" | "unlisted">(initialVisibility);
  const cover = useWatch({ control: form.control, name: "coverUrl" });
  const storyLang = useWatch({ control: form.control, name: "lang" });
  const tags = useWatch({ control: form.control, name: "tags" });
  const categoryIds = useWatch({ control: form.control, name: "categoryIds" });
  const title = useWatch({ control: form.control, name: "title" });
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const step = "tile overflow-hidden";
  const stepHead = "tile-head";
  const stepBody = "p-3";
  const status = (done: boolean | "optional") => (
    <span className="ml-auto">
      <span aria-hidden>{done === true ? "✓" : "—"}</span>
      <span className="sr-only">{done === true ? "complete" : "optional"}</span>
    </span>
  );
  const setCover = async (f: File) => {
    if (f.size > MAX_COVER) return setErr("Image must be 5 MB or smaller.");
    setErr("");
    setUploading(true);
    try {
      form.setValue("coverUrl", await engagementRepository.upload(f), { shouldDirty: true });
    } catch (x) {
      toast.error(x);
    } finally {
      setUploading(false);
    }
  };
  /** Ctrl/Cmd+V with an image on the clipboard sets it as the cover; text pastes go on as usual. */
  const onPaste = (e: React.ClipboardEvent) => {
    const pic = coverFromClipboard(e.clipboardData);
    if (!pic) return;
    e.preventDefault();
    if (pic.problem === "type") return setErr("Use a PNG, JPG, WebP or GIF image.");
    void setCover(pic.file);
  };
  const timeOk = !later || (!!publishAt && !form.formState.errors.publishAt);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-fade fixed inset-0 z-50 bg-overlay" />
        <Dialog.Content
          onPaste={onPaste}
          className="fixed inset-y-0 right-0 z-50 w-full max-w-[440px] overflow-y-auto border-l border-line-strong bg-card p-6 md:p-8"
        >
          <Dialog.Close asChild>
            <Button variant="ghost-icon" aria-label="Close" className="absolute top-4 right-4">
              <XIcon aria-hidden />
            </Button>
          </Dialog.Close>
          <Dialog.Title className="font-display text-2xl font-extrabold tracking-[-0.02em]">Ready to ship</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">Check these before it goes live.</Dialog.Description>
          <ol className="mt-6 space-y-3">
            <li className={step}>
              <div className={stepHead}>
                <span className="idx text-fg">01</span>
                <h3>Cover</h3>
                {status(!!cover)}
              </div>
              <div className={stepBody}>
                <label
                  className={`flex aspect-[16/9] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-dashed border-line-strong p-6 text-center font-mono text-[12px] text-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${cover ? "" : "hatch"}`}
                >
                  {cover ? (
                    <img src={cover} alt="Cover" className="size-full object-cover" />
                  ) : (
                    <>
                      <ImageIcon className="mb-2 size-6" aria-hidden />
                      {uploading ? "Uploading…" : "Drop or paste a cover image (PNG, JPG, WebP, GIF · max 5 MB)"}
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void setCover(f);
                    }}
                  />
                </label>
                {cover ? (
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => form.setValue("coverUrl", "", { shouldDirty: true })}>
                    Remove cover
                  </Button>
                ) : null}
                {err ? <p className="mt-2 font-mono text-[12px] text-danger">{err}</p> : null}
                <div aria-hidden className="mt-3 grid grid-cols-[1fr_auto] gap-3 border-t border-line pt-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-display text-[15px] leading-5 font-bold">{title || "Untitled"}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted">
                      {me ? `@${me.username}` : ""}
                      {tags[0] ? ` · #${tags[0]}` : ""}
                    </p>
                  </div>
                  {cover ? <img src={cover} alt="" className="h-12 w-16 rounded-[var(--radius-xs)] border border-line object-cover" /> : null}
                </div>
              </div>
            </li>
            <li className={step}>
              <div className={stepHead}>
                <span className="idx text-fg">02</span>
                <h3>Topics</h3>
                {status(tags.length > 0)}
              </div>
              <div className={stepBody}>
                <p className="font-mono text-[11px] text-muted">Up to 5 topics.</p>
                <div className="mt-2">
                  <TopicsInput value={tags} onChange={(v) => form.setValue("tags", v, { shouldDirty: true })} />
                </div>
                <p className="mt-4 font-mono text-[11px] text-muted">{t("topics.pick")}</p>
                <div className="mt-2">
                  <TopicTreePicker value={categoryIds} onChange={(v) => form.setValue("categoryIds", v, { shouldDirty: true })} />
                </div>
              </div>
            </li>
            <li className={step}>
              <div className={stepHead}>
                <span className="idx text-fg">03</span>
                <h3>Byline</h3>
                {status(true)}
              </div>
              <div className={stepBody}>
                <label className="block font-mono text-[11px] tracking-[0.1em] text-muted uppercase">
                  Post as
                  <select
                    className={cn(inputBoxCls, "mt-1 font-sans normal-case tracking-normal text-fg")}
                    value={publicationId}
                    onChange={(e) => form.setValue("publicationId", Number(e.target.value), { shouldDirty: true })}
                  >
                    <option value={0}>{me ? displayName(me) : "Your profile"}</option>
                    {pubs.data?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mt-3 block font-mono text-[11px] tracking-[0.1em] text-muted uppercase">
                  {t("publish.lang")}
                  <select
                    className={cn(inputBoxCls, "mt-1 font-sans normal-case tracking-normal text-fg")}
                    value={storyLang}
                    onChange={(e) => form.setValue("lang", e.target.value as StoryLang, { shouldDirty: true })}
                  >
                    {STORY_LANGUAGES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.flag} {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                {challenge.challenges.length ? (
                  <div className="mt-3">
                    <ChallengeSelect {...challenge} />
                  </div>
                ) : null}
              </div>
            </li>
            <li className={step}>
              <div className={stepHead}>
                <span className="idx text-fg">04</span>
                <h3>When</h3>
                {status(timeOk)}
              </div>
              <div className={stepBody}>
                <Lens
                  label="When to ship"
                  value={later ? "later" : "now"}
                  onChange={(v) => setLater(v === "later")}
                  items={[
                    ["now", "Now"],
                    ["later", "Schedule"],
                  ]}
                />
                {!later ? (
                  <div className="mt-4">
                    <Lens
                      label="Who can read it"
                      value={visibility}
                      onChange={(v) => setVisibility(v === "unlisted" ? "unlisted" : "published")}
                      items={[
                        ["published", "Public"],
                        ["unlisted", "Unlisted"],
                      ]}
                    />
                    <p className="mt-2 font-mono text-[11px] text-muted">
                      {visibility === "unlisted"
                        ? "Only people with the link can read it. Hidden from the feed, search, topics and your profile, and search engines skip it."
                        : "Anyone can find it in the feed, search and your profile."}
                    </p>
                  </div>
                ) : null}
                {later ? (
                  <label className="mt-3 block font-mono text-[11px] tracking-[0.1em] text-muted uppercase">
                    Go live at
                    <input
                      type="datetime-local"
                      className={cn(inputBoxCls, "mt-1 font-sans normal-case tracking-normal text-fg")}
                      value={publishAt}
                      min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
                      onChange={(e) => form.setValue("publishAt", e.target.value, { shouldDirty: true })}
                    />
                    {form.formState.errors.publishAt ? (
                      <span className="mt-1 block normal-case tracking-normal text-danger">{form.formState.errors.publishAt.message}</span>
                    ) : null}
                  </label>
                ) : null}
              </div>
            </li>
          </ol>
          <div className="sticky bottom-0 -mx-6 mt-8 border-t border-line-strong bg-card px-6 py-4 md:-mx-8 md:px-8">
            <Button
              variant="accent"
              className="w-full"
              loading={pending}
              disabled={later && !publishAt}
              onClick={() => onPublish(later ? "later" : "now", visibility)}
            >
              {later ? "Schedule" : visibility === "unlisted" ? "Publish unlisted" : "Ship now"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Revisions({
  id,
  open,
  onOpenChange,
  onRestored,
}: {
  id: number;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onRestored: (p: import("@/contexts/reading/domain/post").Post) => void;
}) {
  const list = useQuery({ queryKey: ["revisions", id], queryFn: ({ signal }) => studioRepository.revisions(id, signal), enabled: open });
  const [v, setV] = useState<number | null>(null);
  const detail = useQuery({ queryKey: ["revisions", id, v], queryFn: ({ signal }) => studioRepository.revision(id, v as number, signal), enabled: v !== null });
  const qc = useQueryClient();
  const restore = useMutation({
    mutationFn: (version: number) => studioRepository.restore(id, version),
    onSuccess: async () => {
      const p = await qc.fetchQuery({ ...postByIdQuery(id), staleTime: 0 });
      toast.ok("Version restored");
      onRestored(p);
    },
    onError: toast.error,
  });
  const ops = detail.data?.diff.body ?? [];
  const st = diffStats(ops);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Revision history" className="md:w-[720px]">
      {list.isPending ? (
        <Bone className="h-24 w-full" />
      ) : !list.data?.length ? (
        <p className="text-sm text-muted">No earlier versions yet. Every save that changes the text keeps the previous version here.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[200px_1fr]">
          <ul className="space-y-1">
            {list.data.map((r) => (
              <li key={r.version}>
                <button
                  type="button"
                  onClick={() => setV(r.version)}
                  aria-current={v === r.version || undefined}
                  className="w-full rounded-[var(--radius-xs)] px-3 py-2 text-left font-mono text-[12px] hover:bg-surface-2 aria-[current=true]:bg-inverse aria-[current=true]:text-on-inverse"
                >
                  Version {r.version}
                  <span className="block text-[11px] opacity-70">{shortDate(r.created_at)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-w-0">
            {v === null ? (
              <p className="text-sm text-muted">Pick a version to compare with the current text.</p>
            ) : detail.isPending ? (
              <Bone className="h-40 w-full" />
            ) : (
              <>
                <p className="font-mono text-[11px] text-muted">
                  +{st.added} / −{st.removed} lines vs. now
                </p>
                <pre className="mt-2 max-h-80 overflow-auto rounded-[var(--radius-sm)] border border-line-strong bg-card py-2 font-mono text-xs whitespace-pre-wrap">
                  {ops
                    .map((o, n) => ({ ...o, line: n + 1 }))
                    .map((o) => (
                      <div
                        key={o.line}
                        className={cn(
                          "grid grid-cols-[2.5rem_1fr] pr-3",
                          o.op === "+" ? "bg-surface-2 font-medium" : o.op === "-" ? "text-muted line-through" : "",
                        )}
                      >
                        <span aria-hidden className="idx pr-2 text-right select-none">
                          {o.line}
                        </span>
                        <span>
                          {o.op === "=" ? " " : o.op} {o.text}
                        </span>
                      </div>
                    ))}
                </pre>
                <Button variant="outline" size="sm" className="mt-3" loading={restore.isPending} onClick={() => restore.mutate(v)}>
                  Restore this version
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

const toServerStatus = (s: string): ServerStatus => (s === "draft" ? "draft" : s === "scheduled" ? "scheduled" : s === "unlisted" ? "unlisted" : "published");

/** A crash in the visual editor must not replace the page with the error screen: a small notice at the top, and the text opens in Markdown mode. */
class RichGuard extends Component<{ onFail: (e: unknown) => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    this.props.onFail(e);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function EditorPage({ id: routeId }: { id?: number }) {
  // the id this editor opened with; the route's id changes once a new story is created, and nothing must reload then
  const [id] = useState(routeId);
  const nav = useNavigate();
  const existing = useQuery({ ...postByIdQuery(id ?? 0), enabled: !!id });
  const [postId, setPostId] = useState(id);
  const uiLang = useLang();
  const [blank] = useState(() => ({ ...emptyStory(), lang: uiLang }));
  const form = useForm<StoryForm>({ resolver: zodResolver(storyFormSchema), defaultValues: blank });
  const bodyNow = () => form.getValues("body") ?? "";
  // what the server holds; "unsaved" is values vs this, never the form's own dirty flag (a save must not reset typed text)
  const [saved, setSaved] = useState<StoryForm>(blank);
  const [ready, setReady] = useState(!id);
  const [banner, setBanner] = useState<LocalCopy | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [preview, setPreview] = useState(false);
  // Swapping editor and preview keeps the page exactly where it is: the view area holds at least the height the
  // other view had (so the browser never clamps the scroll while the preview loads), and the scroll is put back.
  const viewRef = useRef<HTMLDivElement | null>(null);
  const keep = useRef<{ y: number; h: number } | null>(null);
  const [viewMinH, setViewMinH] = useState(0);
  const toggleView = () => {
    const h = viewRef.current?.offsetHeight ?? 0;
    keep.current = { y: window.scrollY, h };
    setViewMinH(h);
    setPreview(!preview);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view switch is the trigger
  useLayoutEffect(() => {
    const k = keep.current;
    if (!k) return;
    keep.current = null;
    window.scrollTo({ top: k.y, behavior: "instant" });
  }, [preview]);
  const [history, setHistory] = useState(false);
  const [diagramPicker, setDiagramPicker] = useState(false);
  const [glossaryDraft, setGlossaryDraft] = useState<GlossaryDraft | null>(null);
  // why the visual editor's text is not exactly what the author sees (null: it is); while set, nothing is sent to the server on its own
  const [lossy, setLossyState] = useState<RichProblem | null>(null);
  // the ref is current the moment flush() reports, before React re-renders: save/submit read it right after flushing
  const lossyRef = useRef<RichProblem | null>(null);
  const setLossy = useCallback((p: RichProblem | null) => {
    lossyRef.current = p;
    setLossyState(p);
  }, []);
  const t = useT();
  const { me } = useMe();
  const values = useWatch({ control: form.control }) as StoryForm;
  const body = values.body ?? "";
  const title = values.title ?? "";
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const caret = useRef<{ start: number; end: number } | null>(null);
  const bodyField = form.register("body");
  const richRef = useRef<RichHandle | null>(null);
  // visual editing is the default; a story it cannot hold exactly opens in Markdown (`problem`) whatever was chosen
  const [wantRich, setWantRich] = useState(() => readPref(MODE_KEY) !== "md");
  const [problem, setProblem] = useState<RichProblem | null>(null);
  const [refused, setRefused] = useState<RichProblem | null>(null);
  const [checking, setChecking] = useState(!!id);
  const [epoch, setEpoch] = useState(0);
  const [focus, setFocus] = useState(() => readPref(FOCUS_KEY) === "1");
  // Markdown mode on a wide screen: the rendered story beside the text, like a code editor's side preview
  const [split, setSplit] = useState(() => readPref(SPLIT_KEY) === "1");
  const checkSeq = useRef(0);
  const mode: "rich" | "md" = wantRich && !problem ? "rich" : "md";
  // biome-ignore lint/correctness/useExhaustiveDependencies: the mode switch is the trigger
  useLayoutEffect(() => {
    const k = keep.current;
    if (!k) return;
    keep.current = null;
    window.scrollTo({ top: k.y, behavior: "instant" });
  }, [mode]);
  // where in the text the visual editor's trouble is (shown in red, with a jump to it)
  const [where, setWhere] = useState<{ line: number; text: string } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the problem is the trigger; the text is read when it is set
  useEffect(() => {
    if (!problem || !wantRich) {
      setWhere(null);
      return;
    }
    let live = true;
    void loadRichMarkdown().then((m) => live && setWhere(m.locateProblem(form.getValues("body") ?? "")));
    return () => {
      live = false;
    };
  }, [problem, wantRich]);
  const goToLine = (line: number) => {
    const el = bodyRef.current;
    if (!el) return;
    const lines = el.value.split("\n");
    const from = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    el.focus();
    el.setSelectionRange(from, from + (lines[line - 1]?.length ?? 0));
  };
  const loaded = useRef(false);
  const leaving = useRef(false);

  const isUnlisted = existing.data?.status === "unlisted";
  const isPublished = existing.data?.status === "published" || isUnlisted;
  // a story loaded from the server is saved over only by the user's own action unless it is a draft
  const serverStatus: ServerStatus = !postId ? "new" : id ? (existing.data ? toServerStatus(existing.data.status) : "published") : "draft";

  /** Pending visual edits are written to the form first, so a save or a leave never misses the last keystrokes. */
  const getLatest = useCallback(() => {
    richRef.current?.flush();
    return form.getValues();
  }, [form]);

  /** New content arrived from outside the editor (load, restore, revision): is it safe to show visually? */
  const evaluate = useCallback(
    async (text: string) => {
      const seq = ++checkSeq.current;
      setLossy(null);
      if (readPref(MODE_KEY) === "md") {
        setProblem(null);
        setChecking(false);
        setEpoch((n) => n + 1);
        return;
      }
      setChecking(true);
      let p: RichProblem | null = null;
      try {
        const [m] = await Promise.all([loadRichMarkdown(), loadRichEditor()]);
        const r = m.canRoundTrip(text);
        p = r.ok ? null : r.problem;
      } catch {
        p = "error";
      }
      if (seq !== checkSeq.current) return;
      setRefused(null);
      setProblem(p);
      setEpoch((n) => n + 1);
      setChecking(false);
    },
    [setLossy],
  );

  const saver = useStorySaver({
    values,
    saved,
    setSaved,
    getLatest,
    postId,
    serverStatus,
    ready,
    paused: !!banner,
    hold: lossy !== null,
    releaseKey: me?.email_verified,
    onCreated: (p) => {
      setPostId(p.id);
      // same editor, new address: the route keeps this editor mounted, so the caret, the focus and the text stay
      adopted.id = p.id;
      leaving.current = true; // this move is not leaving: skip the unsaved-changes prompt
      void nav({ to: "/p/$id/edit", params: { id: String(p.id) }, replace: true }).finally(() => {
        leaving.current = false;
      });
    },
  });

  useEffect(() => {
    if (existing.data && !loaded.current) {
      loaded.current = true;
      const f = storyToForm(existing.data);
      form.reset(f);
      setSaved(f);
      setReady(true);
      void evaluate(f.body);
      const c = localDraft.read(id);
      if (shouldOfferRestore(c, { form: f, updatedAt: Date.parse(existing.data.updated_at) })) setBanner(c);
    }
  }, [existing.data, form, id, evaluate]);
  useEffect(() => {
    if (id) return;
    const c = localDraft.read(undefined);
    if (shouldOfferRestore(c, null)) setBanner(c);
  }, [id]);

  const restore = () => {
    if (!banner) return;
    setChecking(true); // the visual editor must not see the text before it is checked
    form.reset({ ...banner.form, status: saved.status });
    setBanner(null);
    void evaluate(banner.form.body);
  };
  const discard = () => {
    localDraft.clear(postId);
    setBanner(null);
  };

  const st = saver.status;
  const chip =
    st.kind === "saving"
      ? t("editor.saving")
      : st.kind === "failed"
        ? t("editor.saveFailed")
        : st.kind === "local"
          ? t("editor.savedLocal")
          : st.kind === "saved" && !isPublished
            ? t("editor.savedAt", { time: clockTime(st.at ?? Date.now()) })
            : isPublished
              ? isUnlisted
                ? "Unlisted"
                : "Live"
              : ready && (id || postId)
                ? "Saved"
                : "Draft";
  const failedChip = st.kind === "failed";
  // why a save failed, in words; a refusal that waiting will not fix (not verified, signed out) stays on screen
  const failure = st.kind === "failed" ? saver.error : null;
  const notVerified = (failure instanceof ApiError && failure.code === "EMAIL_NOT_VERIFIED") || (!!me && !me.email_verified);
  const refusedText = failure ? explainError(failure, t).text : "";
  const permanent = failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408 && failure.status !== 429;
  const resend = useMutation({
    mutationFn: accountSecurityRepository.resendVerification,
    onSuccess: () => toast.ok(t("editor.verify.sent")),
    onError: toast.error,
  });
  const glossary: GlossaryEntry[] = values.glossary ?? [];
  const setGlossary = (next: GlossaryEntry[]) => form.setValue("glossary", next, { shouldDirty: true });
  /** The text selected in whichever editor is showing: the term to prefill. */
  const selectedText = () => {
    if (mode === "rich" && !preview) return richRef.current?.getSelection().trim() ?? "";
    const el = bodyRef.current;
    return el ? el.value.slice(el.selectionStart, el.selectionEnd).trim() : "";
  };
  // the challenge picked in the publish dialog; null until the author touches it
  const running = useQuery({ ...runningChallengesQuery(), enabled: publishing && !!me });
  const [picked, setPicked] = useState<number | null>(null);
  // the challenge day the story fills; "" is its publish date
  const [pickedDay, setPickedDay] = useState("");
  const linked = (postId && running.data?.find((c) => c.post_ids.includes(postId))?.id) || 0;
  const { setPost: setChallengePost } = useChallengeMutations();
  /** After a save: moves the story to the picked challenge. A failure only warns, the story is saved. */
  const saveChallenge = async (id: number) => {
    if (picked === null && !pickedDay) return;
    // the post's current link: the server's list knows it, also for a story first saved from this dialog
    const from = running.data?.find((c) => c.post_ids.includes(id))?.id ?? 0;
    try {
      await setChallengePost.mutateAsync({ postId: id, from, to: picked ?? from, day: pickedDay });
      setPicked(null);
      setPickedDay("");
    } catch (e) {
      toast.error(e);
    }
  };
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  // the form is read after flushing the visual editor: an edit typed a moment ago still counts
  const unsaved = () => !sameStory(getLatest(), saved);
  useBlocker({
    shouldBlockFn: async () =>
      !leaving.current && unsaved() && !(await confirm({ title: "You have unsaved changes.", message: "Leave anyway?", confirmLabel: "Leave", danger: true })),
    enableBeforeUnload: () => unsaved(),
  });

  // a story opened (or a revision restored) fills the fields without typing: fit them to their text
  const titleText = form.watch("title");
  const subtitleText = form.watch("subtitle");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the texts are what changes the needed height
  useEffect(() => {
    for (const el of document.querySelectorAll<HTMLTextAreaElement>('textarea[aria-label="Title"], textarea[aria-label="Subtitle"]')) grow(el);
  }, [titleText, subtitleText]);
  // the Markdown body grows with its text, so the page scrolls, not a box inside it
  // biome-ignore lint/correctness/useExhaustiveDependencies: the text, mode and layout are what change the needed height
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const resize = () => {
      const y = window.scrollY;
      grow(el);
      if (window.scrollY !== y) window.scrollTo({ top: y });
    };
    resize();
    // the width can change without a window resize (side panes, focus mode), and the monospace font can swap in after
    // the first measure and wrap the lines anew; either would leave the box shorter than its text, with a scroll inside
    const ro = new ResizeObserver(resize);
    if (el.parentElement) ro.observe(el.parentElement);
    let live = true;
    void document.fonts?.ready.then(() => live && resize());
    window.addEventListener("resize", resize);
    return () => {
      live = false;
      ro.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [body, mode, preview, split, focus]);

  // Cmd/Ctrl+S saves now. It only ever saves a draft; published and scheduled stories keep a copy on this device until "Update".
  const saveNow = useRef(() => {});
  saveNow.current = () => {
    richRef.current?.flush();
    saver.flushLocal();
    if (banner || lossyRef.current || !canAutosave(serverStatus) || !saver.saveable()) return;
    saver.run(form.getValues(), "draft", "manual").catch(toast.error);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveNow.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = (s: "draft" | "published" | "unlisted" | "scheduled") => {
    const target = isPublished && s === "draft" ? (isUnlisted ? "unlisted" : "published") : s;
    richRef.current?.flush();
    if (lossyRef.current) {
      toast.error(t("rich.lossy.saveBlocked"));
      setPublishing(false);
      return;
    }
    form.setValue("status", target);
    return form.handleSubmit(
      async (v) => {
        try {
          const p = await saver.run(v, target, "manual");
          if (!p) return;
          if (target !== "draft") await saveChallenge(p.id);
          if (target === "scheduled") {
            leaving.current = true;
            toast.ok(`Scheduled for ${shortDate(v.publishAt)}`);
            void nav({ to: "/me/stories" });
          } else if (target === "published" || target === "unlisted") {
            leaving.current = true;
            toast.ok(
              isPublished
                ? "Your story is updated"
                : target === "unlisted"
                  ? "Your story is unlisted: only people with the link can read it"
                  : "Your story is live",
            );
            void nav({ to: postPath(p) as "/" });
          }
        } catch (e) {
          toast.error(e);
        }
      },
      (errs) => toast.error(Object.values(errs)[0]?.message ?? "Check the story"),
    )();
  };

  /** Visual or Markdown. Going visual re-checks the text as it is now, and is refused (with the reason) when the editor could not keep it exactly. */
  const chooseMode = async (to: "rich" | "md") => {
    if (to !== mode) {
      // the page stays where it is across the switch: same trick as Edit/Preview
      keep.current = { y: window.scrollY, h: viewRef.current?.offsetHeight ?? 0 };
      setViewMinH(keep.current.h);
    }
    if (to === "md") {
      richRef.current?.flush();
      setLossy(null);
      setWantRich(false);
      setRefused(null);
      writePref(MODE_KEY, "md");
      return;
    }
    if (mode === "rich") return;
    try {
      const [m] = await Promise.all([loadRichMarkdown(), loadRichEditor()]);
      const r = m.canRoundTrip(bodyNow());
      if (!r.ok) {
        setRefused(r.problem);
        setProblem(r.problem);
        setWantRich(true);
        return;
      }
    } catch {
      setRefused("error");
      setProblem("error");
      setWantRich(true);
      return;
    }
    setRefused(null);
    setProblem(null);
    setWantRich(true);
    setEpoch((n) => n + 1);
    writePref(MODE_KEY, "rich");
  };

  /** Pasted or dropped images: a placeholder at the caret now, the real link when the upload lands. */
  const addImages = (files: File[]) => {
    const el = bodyRef.current;
    let at = el ? { start: el.selectionStart, end: el.selectionEnd } : null;
    const setBody = (next: string, caretAt?: number) => {
      form.setValue("body", next, { shouldDirty: true });
      if (el && caretAt !== undefined && document.activeElement === el) requestAnimationFrame(() => el.setSelectionRange(caretAt, caretAt));
    };
    void uploadImages(files, engagementRepository.upload, {
      place: (_id, ph) => {
        const next = insertBlock(bodyNow(), ph, at);
        const end = next.indexOf(ph) + ph.length;
        at = { start: end, end };
        setBody(next, end + 2);
      },
      settle: (uid, md) => {
        const cur = bodyNow();
        const next = settlePlaceholder(cur, uid, md);
        if (next === cur) return;
        const ph = `![Uploading…](#upload-${uid})`;
        const idx = cur.indexOf(ph);
        const pos = el?.selectionStart ?? cur.length;
        setBody(next, shiftCaret(pos, idx, ph.length, md === null ? 0 : md.length));
      },
    }).then((results) => {
      const names = (p: ImageResult["problem"]) =>
        results
          .filter((r) => r.problem === p)
          .map((r) => r.file.name || "image")
          .join(", ");
      if (names("type")) toast.error(t("editor.img.type", { names: names("type") }));
      if (names("size")) toast.error(t("editor.img.size", { names: names("size") }));
      if (names("failed")) toast.error(t("editor.img.failed", { names: names("failed") }));
    });
  };

  return (
    <div className="min-h-dvh" data-focus-mode={focus || undefined}>
      <Galaxy planet={false} still />
      <header className="focus-dim sticky top-0 z-40 border-b sm:h-12 border-line-strong bg-card">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center gap-x-2 px-4 max-sm:py-1.5 max-sm:gap-y-1.5 sm:h-full sm:flex-nowrap sm:gap-3">
          <Link
            to="/me/stories"
            className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[12px] tracking-[0.12em] text-muted uppercase hover:text-fg"
          >
            <ArrowLeftIcon className="size-4" aria-hidden /> <span className="max-sm:sr-only">{t("editor.stories")}</span>
          </Link>
          <span
            title={chip}
            className={cn(
              "inline-flex h-7 min-w-0 shrink-0 overflow-hidden whitespace-nowrap max-sm:max-w-24 max-sm:shrink divide-x divide-line rounded-[var(--radius-xs)] border border-line-strong font-mono text-[11px] text-muted uppercase [&>span]:flex [&>span]:items-center [&>span]:gap-1.5 [&>span]:px-2",
              failedChip && "border-danger",
            )}
          >
            <span aria-live="polite" className={failedChip ? "text-danger" : undefined}>
              {st.kind === "saved" || chip === "Saved" || chip === "Live" ? <span aria-hidden className="size-1.5 bg-fg" /> : null}
              {st.kind === "saving" ? <span aria-hidden className="size-1.5 animate-pulse bg-fg" /> : null}
              {chip}
            </span>
            <span className="hidden! sm:flex!">{words} words</span>
            <span className="hidden! sm:flex!">{readTime(Math.ceil(words / 200))}</span>
          </span>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-3 overflow-x-auto max-sm:order-last max-sm:basis-full max-sm:justify-start [&>*]:shrink-0">
            {postId ? (
              <Button variant="ghost-icon" aria-label="Revision history" onClick={() => setHistory(true)}>
                <HistoryIcon aria-hidden />
              </Button>
            ) : null}
          </div>
          {/* outside the row that scrolls sideways: Save and publish are always in reach */}
          <div className="flex shrink-0 items-center gap-2 max-sm:ml-auto">
            {!isPublished ? (
              <Button variant="outline" size="sm" disabled={!title.trim()} loading={saver.saving && !publishing} onClick={() => submit("draft")}>
                <SaveIcon className="size-3.5 sm:hidden" aria-hidden />
                <span className="max-sm:sr-only">{t("editor.saveDraft")}</span>
              </Button>
            ) : null}
            <Button variant="accent" size="sm" disabled={!title.trim() || !body.trim()} onClick={() => setPublishing(true)}>
              {isPublished ? t("editor.update") : t("editor.ship")}
            </Button>
          </div>
        </div>
      </header>
      <div className="mx-auto flex gap-8 px-4 [max-width:min(100%,calc(var(--article-measure,80ch)+7rem+2rem))]">
        <p
          aria-hidden
          className="focus-hide sticky top-20 hidden h-fit w-20 shrink-0 space-y-2 pt-12 font-mono text-[10.5px] tracking-[0.1em] text-muted uppercase lg:block"
        >
          <span className="block">01 Title</span>
          <span className="block">02 Dek</span>
          <span className="block">03 Body</span>
        </p>
        <main id="main" className="article-column reading-glass mx-auto w-full min-w-0 px-4 pt-10 pb-24 md:px-6">
          <h1 className="sr-only">Story editor</h1>
          {banner ? (
            <section
              aria-label={t("editor.restore.title")}
              className="tile sticky top-14 z-30 mb-6 max-sm:top-24 flex flex-wrap items-center gap-3 bg-card p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{t("editor.restore.title")}</p>
                <p className="font-mono text-[11px] text-muted">{t("editor.restore.body")}</p>
              </div>
              <Button variant="accent" size="sm" onClick={restore}>
                {t("editor.restore.yes")}
              </Button>
              <Button variant="ghost" size="sm" onClick={discard}>
                {t("editor.restore.no")}
              </Button>
            </section>
          ) : null}
          {notVerified || (failure && permanent) ? (
            <section role="status" className="mb-6 flex flex-wrap items-center gap-3 border-l-[3px] border-fg pl-3 text-sm" data-testid="save-notice">
              <p className="min-w-0 flex-1">{notVerified ? t("editor.verify.needed") : `${refusedText} ${t("editor.keptLocal")}`}</p>
              {notVerified ? (
                <Button variant="outline" size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>
                  {t("editor.verify.resend")}
                </Button>
              ) : null}
            </section>
          ) : null}
          <textarea
            rows={1}
            aria-label="Title"
            placeholder={t("editor.titlePh")}
            className="w-full resize-none overflow-hidden bg-transparent font-display text-[40px] leading-[48px] font-bold tracking-tight outline-none placeholder:text-muted/60"
            {...form.register("title", { onChange: (e) => grow(e.target) })}
          />
          <textarea
            rows={1}
            aria-label="Subtitle"
            placeholder={t("editor.subtitlePh")}
            className="mt-2 w-full resize-none overflow-hidden bg-transparent font-sans text-[22px] leading-8 text-muted outline-none placeholder:text-muted/60"
            {...form.register("subtitle", { onChange: (e) => grow(e.target) })}
          />
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {/* portal: .reading-glass has backdrop-filter, which makes it the containing block of `fixed` children (bar landed at the article's end, off-screen) */}
            {createPortal(
              <span
                className="seg fixed bottom-6 left-1/2 z-40 max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center overflow-x-auto bg-bg shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
                role="group"
                aria-label={t("rich.mode.label")}
              >
                <button type="button" className="seg-item h-7" aria-pressed={mode === "rich"} onClick={() => void chooseMode("rich")}>
                  {t("rich.mode.visual")}
                </button>
                <button type="button" className="seg-item h-7" aria-pressed={mode === "md"} onClick={() => void chooseMode("md")}>
                  {t("rich.mode.md")}
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const el = mode === "md" ? bodyRef.current : null;
                    caret.current = el ? { start: el.selectionStart, end: el.selectionEnd } : null;
                    setDiagramPicker(true);
                  }}
                  aria-haspopup="dialog"
                >
                  <ShapesIcon className="size-3.5" aria-hidden /> {t("dg.insert")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (mode === "rich" && !preview) return richRef.current?.insertLive();
                    const el = bodyRef.current;
                    const sel = el ? { start: el.selectionStart, end: el.selectionEnd } : null;
                    form.setValue("body", insertBlock(bodyNow(), LIVE_STARTER, sel), { shouldDirty: true });
                  }}
                >
                  <SparklesIcon className="size-3.5" aria-hidden /> {t("live.insert")}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setGlossaryDraft({ index: -1, term: selectedText() })} aria-haspopup="dialog">
                  <BookOpenTextIcon className="size-3.5" aria-hidden /> {t("glossary.add")}
                </Button>
                <span className="contents">
                  <button
                    type="button"
                    className="seg-item h-7"
                    onClick={() => {
                      richRef.current?.flush();
                      toggleView();
                    }}
                    aria-pressed={preview}
                    aria-label={preview ? t("editor.edit") : t("editor.preview")}
                  >
                    <span aria-hidden className="grid [&>*]:col-start-1 [&>*]:row-start-1">
                      <span className={preview ? "invisible" : undefined}>{t("editor.preview")}</span>
                      <span className={preview ? undefined : "invisible"}>{t("editor.edit")}</span>
                    </span>
                  </button>
                </span>
              </span>,
              document.body,
            )}
            <button
              type="button"
              className="seg-item ml-auto inline-flex h-7 items-center gap-1.5 rounded-[var(--radius-xs)] border border-line-strong px-2 font-mono text-[11px] uppercase aria-pressed:bg-inverse aria-pressed:text-on-inverse"
              aria-pressed={focus}
              onClick={() => {
                setFocus(!focus);
                writePref(FOCUS_KEY, focus ? "0" : "1");
              }}
            >
              <MaximizeIcon className="size-3.5" aria-hidden /> {t("rich.focus")}
            </button>
            {mode === "md" ? (
              <button
                type="button"
                className="seg-item hidden h-7 items-center gap-1.5 rounded-[var(--radius-xs)] border border-line-strong px-2 font-mono text-[11px] uppercase aria-pressed:bg-inverse aria-pressed:text-on-inverse lg:inline-flex"
                aria-pressed={split}
                onClick={() => {
                  setSplit(!split);
                  writePref(SPLIT_KEY, split ? "0" : "1");
                }}
              >
                <Columns2Icon className="size-3.5" aria-hidden /> {t("rich.split")}
              </button>
            ) : null}
          </div>
          {problem && wantRich ? (
            <div role={refused ? "alert" : "status"} className="mt-3 border-l-[3px] border-danger pl-3 text-sm">
              <p className="text-muted">{t(refused ? "rich.md.refuse" : "rich.md.notice", { why: t(`rich.why.${problem}` as MessageKey) })}</p>
              {where ? (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-danger" data-testid="problem-where">
                  <span className="font-mono">{t("rich.md.where", { line: where.line })}</span>
                  <code className="min-w-0 truncate rounded-[2px] bg-danger/10 px-1.5 py-0.5">{where.text}</code>
                  <button type="button" className="underline" onClick={() => goToLine(where.line)}>
                    {t("rich.md.goto")}
                  </button>
                </p>
              ) : null}
            </div>
          ) : null}
          {lossy && mode === "rich" ? (
            <section role="status" className="mt-3 flex flex-wrap items-center gap-3 border-l-[3px] border-danger pl-3 text-sm" data-testid="lossy-notice">
              <p className="min-w-0 flex-1">{t("rich.lossy.notice", { why: t(`rich.why.${lossy}` as MessageKey) })}</p>
              <Button variant="outline" size="sm" onClick={() => void chooseMode("md")}>
                {t("rich.lossy.open")}
              </Button>
            </section>
          ) : null}
          <div
            ref={viewRef}
            style={viewMinH ? { minHeight: viewMinH } : undefined}
            className={mode === "md" && split && !preview ? "lg:relative lg:left-1/2 lg:w-[min(1400px,calc(100vw-3rem))] lg:-translate-x-1/2" : undefined}
          >
            {preview ? <StoryPreview body={body} glossary={glossary} /> : null}
            {mode === "rich" ? (
              checking || !ready ? (
                <Bone className="mt-6 h-64 w-full" />
              ) : (
                <div hidden={preview}>
                  <RichGuard
                    onFail={(e) => {
                      reportError(e);
                      toast.error(t("rich.crashed"));
                      void chooseMode("md");
                    }}
                  >
                    <Suspense fallback={<Bone className="mt-6 h-64 w-full" />}>
                      <RichEditor
                        ref={richRef}
                        value={body}
                        epoch={epoch}
                        onChange={(md) => form.setValue("body", md, { shouldDirty: true })}
                        onLossy={setLossy}
                        onDiagram={() => setDiagramPicker(true)}
                      />
                    </Suspense>
                  </RichGuard>
                </div>
              )
            ) : preview ? null : (
              <div className={split ? "lg:grid lg:grid-cols-2 lg:gap-6" : undefined}>
                <textarea
                  aria-label="Story body (Markdown)"
                  placeholder="Start writing — Markdown supported"
                  className="mt-6 min-h-[60vh] w-full resize-none overflow-hidden bg-transparent font-mono text-[16px] leading-7 outline-none placeholder:text-muted/60"
                  {...bodyField}
                  onPaste={(e) => {
                    const files = imageFiles(e.clipboardData.files);
                    if (!files.length) {
                      // a copied table lands as a Markdown table; other text pastes as usual
                      const md = htmlTablesToMarkdown(e.clipboardData.getData("text/html")) ?? gridTextToMarkdown(e.clipboardData.getData("text/plain"));
                      if (!md) return;
                      e.preventDefault();
                      // insertText keeps the browser's undo and fires the input event the form listens to
                      document.execCommand("insertText", false, md);
                      return;
                    }
                    e.preventDefault();
                    addImages(files);
                  }}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    const files = imageFiles(e.dataTransfer.files);
                    if (!files.length) return;
                    e.preventDefault();
                    addImages(files);
                  }}
                  ref={(el) => {
                    bodyField.ref(el);
                    bodyRef.current = el;
                  }}
                />
                {split ? (
                  <div className="hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
                    <StoryPreview body={body} glossary={glossary} />
                  </div>
                ) : null}
              </div>
            )}
          </div>
          {mode === "md" ? (
            <p className="focus-hide mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
              Markdown:
              {["**bold**", "_italic_", "# heading", "> quote", "``` code", "[link](url)"].map((k) => (
                <kbd key={k} className="kbd">
                  {k}
                </kbd>
              ))}
            </p>
          ) : null}
          <GlossaryPanel
            terms={glossary}
            onEdit={(i) => setGlossaryDraft({ index: i, term: "" })}
            onRemove={(i) => setGlossary(glossary.filter((_, k) => k !== i))}
          />
        </main>
      </div>
      <GlossaryDialog
        draft={glossaryDraft}
        terms={glossary}
        onClose={() => setGlossaryDraft(null)}
        onSave={(i, entry) => {
          setGlossary(i < 0 ? [...glossary, entry] : glossary.map((g, k) => (k === i ? entry : g)));
          setGlossaryDraft(null);
        }}
      />
      <DiagramPicker
        open={diagramPicker}
        onOpenChange={setDiagramPicker}
        onPick={(line) => {
          if (mode === "rich") return richRef.current?.insertDiagram(line);
          const cur = bodyNow();
          form.setValue("body", insertBlock(cur, line, caret.current), { shouldDirty: true });
          caret.current = null;
        }}
      />
      <PublishDialog
        open={publishing}
        onOpenChange={setPublishing}
        form={form}
        pending={saver.saving}
        onPublish={(when, visibility) => submit(when === "later" ? "scheduled" : visibility)}
        initialVisibility={isUnlisted ? "unlisted" : "published"}
        challenge={{
          challenges: running.data ?? [],
          value: picked ?? linked,
          onChange: (id) => {
            setPicked(id);
            setPickedDay("");
          },
          day: pickedDay,
          onDay: setPickedDay,
        }}
      />
      {postId ? (
        <Revisions
          id={postId}
          open={history}
          onOpenChange={setHistory}
          onRestored={(p) => {
            const f = storyToForm(p);
            setChecking(true);
            form.reset(f);
            setSaved(f);
            setHistory(false);
            void evaluate(f.body);
          }}
        />
      ) : null}
    </div>
  );
}
