import { useEffect, useId, useState } from "react";

/**
 * Draws Mermaid source as an SVG string. The library loads on first use, in its own chunk, and draws in "strict" mode (its own
 * sanitizing, no click handlers). Rejects when the source does not parse; the error node mermaid leaves in the page is removed.
 */
export async function drawMermaid(id: string, code: string): Promise<string> {
  try {
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: document.documentElement.classList.contains("dark") ? "dark" : "default",
    });
    return (await mermaid.render(id, code)).svg;
  } catch (e) {
    document.getElementById(`d${id}`)?.remove();
    throw e;
  }
}

/**
 * A ```mermaid block as a diagram. While the library loads, or if the source does not parse, the reader sees the source as text.
 */
export function MermaidBlock({ code }: { code: string }) {
  const id = `mmd-${useId().replace(/:/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setSvg(null);
    drawMermaid(id, code).then(
      (out) => {
        if (live) setSvg(out);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [code, id]);
  if (!svg) {
    return (
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable code block must be reachable by keyboard
      <pre tabIndex={0} className="mermaid-source">
        <code>{code}</code>
      </pre>
    );
  }
  return (
    <figure className="mermaid-figure" aria-label="Diagram">
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: SVG drawn by mermaid in strict mode from the code above */}
      <div dangerouslySetInnerHTML={{ __html: svg }} />
    </figure>
  );
}
