/**
 * Diagram blocks: a fenced block with language `diagram` in a story embeds a published diagram (read-only viewer).
 *
 *     ```diagram
 *     slug: my-diagram-slug
 *     height: 360
 *     caption: Figure 1. The request path
 *     theme: dark
 *     ```
 *
 * A body of just the slug on one line works too. The server renders the fence as `<pre><code class="language-diagram">text</code></pre>`;
 * this reads it back strictly (text only) and leaves anything that has no valid slug as an ordinary code block.
 */
export type DiagramBlock = { slug: string; height?: number; caption?: string; theme?: "light" | "dark" };

const SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;

export function parseDiagramBlock(text: string): DiagramBlock | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const out: Partial<DiagramBlock> = {};
  if (lines.length === 1 && SLUG.test(lines[0] ?? "")) return { slug: lines[0] as string };
  for (const line of lines) {
    const m = /^(slug|height|caption|theme)\s*[:=]\s*(.*)$/i.exec(line);
    if (!m) return null;
    const key = (m[1] as string).toLowerCase();
    const val = (m[2] as string).trim();
    if (key === "slug") {
      if (!SLUG.test(val)) return null;
      out.slug = val;
    } else if (key === "height") {
      if (!/^\d{2,4}$/.test(val)) return null;
      out.height = Math.min(1000, Math.max(160, Number(val)));
    } else if (key === "caption") out.caption = val.slice(0, 300);
    else if (val === "light" || val === "dark") out.theme = val;
    else return null;
  }
  return out.slug ? (out as DiagramBlock) : null;
}

/** Swaps each valid diagram block for an empty `<div data-diagram="i">` host; `blocks[i]` holds its settings. */
export function extractDiagrams(html: string): { html: string; blocks: DiagramBlock[] } {
  if (typeof DOMParser === "undefined" || !html.includes("language-diagram")) return { html, blocks: [] };
  const root = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body.firstElementChild as HTMLElement;
  const blocks: DiagramBlock[] = [];
  for (const code of root.querySelectorAll("pre > code.language-diagram")) {
    const pre = code.parentElement;
    const b = parseDiagramBlock(code.textContent ?? "");
    if (!b || !pre || pre.children.length !== 1) continue;
    const host = root.ownerDocument.createElement("div");
    host.setAttribute("data-diagram", String(blocks.length));
    blocks.push(b);
    pre.replaceWith(host);
  }
  return { html: root.innerHTML, blocks };
}
