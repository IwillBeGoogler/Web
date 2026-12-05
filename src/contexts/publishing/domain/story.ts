import { z } from "zod";
import { cleanEntry, entriesProblem } from "./glossary";

const bytes = (s: string) => new TextEncoder().encode(s).length;
const okUrl = (u: string) => !u || u.startsWith("/api/uploads/") || /^https?:\/\//i.test(u);
/** `<input type="datetime-local">` value is a future instant. */
const isFuture = (local: string, now = Date.now()) => {
  const t = new Date(local).getTime();
  return !Number.isNaN(t) && t > now;
};

/** datetime-local value <-> RFC 3339. */
export const toRFC3339 = (local: string) => (local ? new Date(local).toISOString() : null);
export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** The 25 languages a story can be written in; the codes match the backend's post.Langs. */
export const STORY_LANGUAGES = [
  { id: "uz", label: "O‘zbekcha", flag: "🇺🇿" },
  { id: "ru", label: "Русский", flag: "🇷🇺" },
  { id: "en", label: "English", flag: "🇬🇧" },
  { id: "zh", label: "中文", flag: "🇨🇳" },
  { id: "hi", label: "हिन्दी", flag: "🇮🇳" },
  { id: "es", label: "Español", flag: "🇪🇸" },
  { id: "fr", label: "Français", flag: "🇫🇷" },
  { id: "ar", label: "العربية", flag: "🇸🇦" },
  { id: "pt", label: "Português", flag: "🇧🇷" },
  { id: "bn", label: "বাংলা", flag: "🇧🇩" },
  { id: "ur", label: "اردو", flag: "🇵🇰" },
  { id: "id", label: "Bahasa Indonesia", flag: "🇮🇩" },
  { id: "de", label: "Deutsch", flag: "🇩🇪" },
  { id: "ja", label: "日本語", flag: "🇯🇵" },
  { id: "tr", label: "Türkçe", flag: "🇹🇷" },
  { id: "ko", label: "한국어", flag: "🇰🇷" },
  { id: "vi", label: "Tiếng Việt", flag: "🇻🇳" },
  { id: "it", label: "Italiano", flag: "🇮🇹" },
  { id: "fa", label: "فارسی", flag: "🇮🇷" },
  { id: "pl", label: "Polski", flag: "🇵🇱" },
  { id: "uk", label: "Українська", flag: "🇺🇦" },
  { id: "kk", label: "Қазақша", flag: "🇰🇿" },
  { id: "th", label: "ไทย", flag: "🇹🇭" },
  { id: "nl", label: "Nederlands", flag: "🇳🇱" },
  { id: "sw", label: "Kiswahili", flag: "🇰🇪" },
] as const;
export type StoryLang = (typeof STORY_LANGUAGES)[number]["id"];
export const STORY_LANGS = STORY_LANGUAGES.map((l) => l.id) as [StoryLang, ...StoryLang[]];
const storyLang = (l: string | null | undefined): StoryLang => STORY_LANGS.find((x) => x === l) ?? "uz";

export const normTags = (tags: string[]) => [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];

export const storyFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Give your story a title")
      .refine((s) => bytes(s) <= 200, "Title is too long"),
    subtitle: z
      .string()
      .trim()
      .refine((s) => bytes(s) <= 300, "Subtitle is too long"),
    body: z.string().refine((s) => bytes(s) <= 100_000, "Story is too long"),
    status: z.enum(["draft", "published", "unlisted", "scheduled"]),
    /** Original language of the story. */
    lang: z.enum(STORY_LANGS),
    publishAt: z.string(),
    publicationId: z.number().int().min(0),
    coverUrl: z.string().trim().refine(okUrl, "Use an uploaded image or an http(s) URL"),
    tags: z.array(z.string()).refine((t) => normTags(t).length <= 5, "Up to 5 topics"),
    /** Topic tree ids, the first is the main one. */
    categoryIds: z.array(z.number().int().positive()).max(5, "Up to 5 topics"),
    /** Terms explained in a tooltip while reading this story. */
    glossary: z.array(
      z.object({
        term: z.string(),
        aliases: z.array(z.string()),
        definition: z.string(),
      }),
    ),
  })
  .refine((v) => !entriesProblem(v.glossary), {
    path: ["glossary"],
    message: "Check the glossary terms",
  })
  .refine((v) => v.status === "draft" || v.body.trim().length > 0, {
    path: ["body"],
    message: "Write something before publishing",
  })
  .refine((v) => v.status !== "scheduled" || isFuture(v.publishAt), {
    path: ["publishAt"],
    message: "Pick a time in the future",
  });
export type StoryForm = z.infer<typeof storyFormSchema>;

export const emptyStory = (): StoryForm => ({
  title: "",
  subtitle: "",
  body: "",
  status: "draft",
  lang: "uz",
  coverUrl: "",
  tags: [],
  categoryIds: [],
  publishAt: "",
  publicationId: 0,
  glossary: [],
});

export const toDraft = (f: StoryForm) => ({
  lang: f.lang,
  title: f.title.trim(),
  subtitle: f.subtitle.trim(),
  body: f.body,
  status: f.status,
  cover_url: f.coverUrl.trim(),
  tags: normTags(f.tags),
  category_ids: f.categoryIds,
  publish_at: f.status === "scheduled" ? toRFC3339(f.publishAt) : null,
  publication_id: f.publicationId,
  glossary: f.glossary.map(cleanEntry),
});
export type DraftPayload = ReturnType<typeof toDraft>;

export const storyToForm = (p: {
  title: string;
  subtitle: string;
  body: string;
  status: string;
  lang?: string | undefined;
  cover_url: string;
  tags: string[];
  category_ids?: number[] | null | undefined;
  publish_at?: string | null | undefined;
  publication_id?: number | undefined;
  glossary?: StoryForm["glossary"] | null | undefined;
}): StoryForm => ({
  title: p.title,
  subtitle: p.subtitle,
  body: p.body,
  status: p.status === "draft" ? "draft" : p.status === "scheduled" ? "scheduled" : p.status === "unlisted" ? "unlisted" : "published",
  lang: storyLang(p.lang),
  coverUrl: p.cover_url,
  tags: p.tags,
  categoryIds: p.category_ids ?? [],
  publishAt: toLocalInput(p.publish_at),
  publicationId: p.publication_id ?? 0,
  glossary: (p.glossary ?? []).map((g) => ({
    term: g.term,
    aliases: [...g.aliases],
    definition: g.definition,
  })),
});
