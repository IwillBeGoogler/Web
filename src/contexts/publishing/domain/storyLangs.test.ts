import { describe, expect, it } from "vitest";
import { emptyStory, STORY_LANGS, STORY_LANGUAGES, storyFormSchema } from "./story";

describe("story languages", () => {
  it("has 25 unique languages, each with a flag", () => {
    expect(STORY_LANGUAGES).toHaveLength(25);
    expect(new Set(STORY_LANGS).size).toBe(25);
    for (const l of STORY_LANGUAGES) expect(l.flag).toMatch(/^\p{Regional_Indicator}{2}$/u);
  });

  it("accepts any of them and rejects others", () => {
    const base = { ...emptyStory(), title: "T" };
    expect(storyFormSchema.safeParse({ ...base, lang: "ja" }).success).toBe(true);
    expect(storyFormSchema.safeParse({ ...base, lang: "xx" }).success).toBe(false);
  });
});
