import { describe, expect, it } from "vitest";
import { emptyStory, storyFormSchema, storyToForm, toDraft } from "./story";

const ok = { ...emptyStory(), title: "Hello", body: "text" };

describe("story", () => {
  it("needs a title within 200 bytes", () => {
    expect(storyFormSchema.safeParse({ ...ok, title: " " }).success).toBe(false);
    expect(storyFormSchema.safeParse({ ...ok, title: "ж".repeat(101) }).success).toBe(false);
  });
  it("needs a body to publish but not to save a draft", () => {
    expect(storyFormSchema.safeParse({ ...ok, body: "", status: "published" }).success).toBe(false);
    expect(storyFormSchema.safeParse({ ...ok, body: "", status: "draft" }).success).toBe(true);
  });
  it("limits tags to 5 and checks the cover URL", () => {
    expect(storyFormSchema.safeParse({ ...ok, tags: ["a", "b", "c", "d", "e", "f"] }).success).toBe(false);
    expect(storyFormSchema.safeParse({ ...ok, coverUrl: "javascript:x" }).success).toBe(false);
    expect(storyFormSchema.safeParse({ ...ok, coverUrl: "/api/uploads/a.png" }).success).toBe(true);
  });
  it("maps to the API draft with normalised tags", () => {
    const f = storyFormSchema.parse({
      ...ok,
      tags: ["Go", "go", " DevOps "],
      status: "published",
    });
    expect(toDraft(f)).toEqual({
      lang: "uz",
      title: "Hello",
      subtitle: "",
      body: "text",
      status: "published",
      cover_url: "",
      tags: ["go", "devops"],
      category_ids: [],
      publish_at: null,
      publication_id: 0,
      glossary: [],
    });
  });
  it("maps a post back to the form", () => {
    expect(
      storyToForm({
        title: "T",
        subtitle: "S",
        body: "B",
        status: "draft",
        cover_url: "c",
        tags: ["x"],
      }),
    ).toEqual({
      lang: "uz",
      title: "T",
      subtitle: "S",
      body: "B",
      status: "draft",
      coverUrl: "c",
      tags: ["x"],
      categoryIds: [],
      publishAt: "",
      publicationId: 0,
      glossary: [],
    });
  });
  it("round-trips glossary terms and cleans them for the API", () => {
    const g = [{ term: " Pod ", aliases: ["pods", "pods", " "], definition: " Unit " }];
    const f = storyFormSchema.parse({ ...ok, glossary: g });
    expect(toDraft(f).glossary).toEqual([{ term: "Pod", aliases: ["pods"], definition: "Unit" }]);
    expect(
      storyToForm({
        title: "T",
        subtitle: "",
        body: "",
        status: "draft",
        cover_url: "",
        tags: [],
        glossary: [{ term: "A", aliases: ["b"], definition: "d" }],
      }).glossary,
    ).toEqual([{ term: "A", aliases: ["b"], definition: "d" }]);
    expect(
      storyFormSchema.safeParse({
        ...ok,
        glossary: [g[0], { ...g[0], term: "POD" }],
      }).success,
    ).toBe(false);
  });
});

describe("scheduling", () => {
  it("needs a future time and sends RFC 3339", () => {
    expect(storyFormSchema.safeParse({ ...ok, status: "scheduled", publishAt: "" }).success).toBe(false);
    expect(
      storyFormSchema.safeParse({
        ...ok,
        status: "scheduled",
        publishAt: "2001-01-01T10:00",
      }).success,
    ).toBe(false);
    const f = storyFormSchema.parse({
      ...ok,
      status: "scheduled",
      publishAt: "2099-05-06T07:08",
      publicationId: 3,
    });
    expect(toDraft(f).publish_at).toBe(new Date("2099-05-06T07:08").toISOString());
    expect(toDraft(f).publication_id).toBe(3);
    expect(
      storyToForm({
        title: "T",
        subtitle: "",
        body: "",
        status: "scheduled",
        cover_url: "",
        tags: [],
        publish_at: new Date("2099-05-06T07:08").toISOString(),
      }).publishAt,
    ).toBe("2099-05-06T07:08");
  });
});

describe("story language", () => {
  it("defaults to uz, is sent as lang and read back", () => {
    expect(emptyStory().lang).toBe("uz");
    expect(toDraft({ ...emptyStory(), lang: "ru" }).lang).toBe("ru");
    const p = { title: "t", subtitle: "", body: "", status: "draft", cover_url: "", tags: [] };
    expect(storyToForm({ ...p, lang: "en" }).lang).toBe("en");
    expect(storyToForm({ ...p, lang: "xx" }).lang).toBe("uz");
    expect(storyToForm(p).lang).toBe("uz");
  });
});
