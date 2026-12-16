import { describe, expect, it } from "vitest";
import { extractDiagrams, parseDiagramBlock } from "./diagramBlocks";

describe("diagram blocks", () => {
  it("parses a bare slug and key: value lines", () => {
    expect(parseDiagramBlock("my-slug")).toEqual({ slug: "my-slug" });
    expect(parseDiagramBlock("slug: a1\nheight: 360\ncaption: Fig 1\ntheme: dark")).toEqual({ slug: "a1", height: 360, caption: "Fig 1", theme: "dark" });
  });
  it("rejects junk", () => {
    expect(parseDiagramBlock("")).toBeNull();
    expect(parseDiagramBlock("slug: ../x")).toBeNull();
    expect(parseDiagramBlock("hello world")).toBeNull();
    expect(parseDiagramBlock("slug: a\ntheme: neon")).toBeNull();
  });
  it("swaps valid blocks for hosts and leaves invalid ones", () => {
    const out = extractDiagrams('<p>x</p><pre><code class="language-diagram">slug: s1</code></pre><pre><code class="language-diagram">not valid!</code></pre>');
    expect(out.blocks).toEqual([{ slug: "s1" }]);
    expect(out.html).toContain('data-diagram="0"');
    expect(out.html).toContain("not valid!");
  });
});
