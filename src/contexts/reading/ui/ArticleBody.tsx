import { type Ref, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bionicDom, clearBionic } from "@/contexts/preferences/ui/bionic";
import { extractCode } from "../domain/codeBlocks";
import { extractDiagrams } from "../domain/diagramBlocks";
import { clearTerms, markTerms, type Term } from "../domain/glossary";
import { extractLive } from "../domain/liveBlocks";
import { typesetMath } from "../domain/math";
import { CodeTabs } from "./CodeTabs";
import { DiagramBlockView } from "./DiagramBlockView";
import { HtmlBlock } from "./HtmlBlock";
import { TermTooltip } from "./TermTooltip";

/**
 * Sanitized article HTML. Live HTML blocks (`pre > code.language-html-live-N`, which the server emits as escaped text)
 * are swapped for `HtmlBlock` sandboxed frames; their source never reaches this page's DOM. Code blocks (and `group=` language groups)
 * become `CodeTabs`: highlighted, with a copy button and shared language tabs.
 * `terms` (the article's glossary merged with the site's) get their first mention underlined, with a tooltip.
 * The HTML string is left as it is: the marking happens on the DOM, outside the live and code hosts.
 */
export function ArticleBody({
  html,
  bodyRef,
  terms,
  bionic = false,
}: {
  html: string;
  /** bionic reading is applied to the live DOM AFTER glossary marking: it splits words across nodes */
  bionic?: boolean;
  bodyRef?: Ref<HTMLDivElement>;
  terms?: readonly Term[] | undefined;
}) {
  const tipId = `glossary-tip-${useId().replace(/:/g, "")}`;
  const {
    html: markup,
    blocks,
    codes,
    diagrams,
  } = useMemo(() => {
    const live = extractLive(typesetMath(html));
    const dia = extractDiagrams(live.html);
    const code = extractCode(dia.html);
    return { html: code.html, blocks: live.blocks, codes: code.hosts, diagrams: dia.blocks };
  }, [html]);
  const el = useRef<HTMLDivElement | null>(null);
  const [hosts, setHosts] = useState<(Element | null)[]>([]);
  const [codeHosts, setCodeHosts] = useState<(Element | null)[]>([]);
  const [diagramHosts, setDiagramHosts] = useState<(Element | null)[]>([]);
  // the host divs exist only after the markup is in the DOM
  // biome-ignore lint/correctness/useExhaustiveDependencies: markup is what replaces the hosts
  useLayoutEffect(() => {
    setHosts(blocks.map((_, i) => el.current?.querySelector(`[data-live="${i}"]`) ?? null));
    setCodeHosts(codes.map((_, i) => el.current?.querySelector(`[data-code="${i}"]`) ?? null));
    setDiagramHosts(diagrams.map((_, i) => el.current?.querySelector(`[data-diagram="${i}"]`) ?? null));
  }, [markup, blocks, codes, diagrams]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: markup is what replaces the text nodes being marked
  useLayoutEffect(() => {
    const root = el.current;
    if (!root) return;
    // a code block that scrolls sideways must be reachable by keyboard (WCAG 2.1.1)
    for (const pre of root.querySelectorAll<HTMLElement>("pre, table"))
      if (pre.scrollWidth > pre.clientWidth && !pre.hasAttribute("tabindex")) pre.tabIndex = 0;
    const marked = !!terms?.length;
    if (marked) markTerms(root, terms, tipId);
    if (bionic) bionicDom(root);
    return () => {
      if (bionic) clearBionic(root);
      if (marked) clearTerms(root);
    };
  }, [markup, terms, tipId, bionic]);
  return (
    <>
      <div
        ref={(node) => {
          el.current = node;
          if (typeof bodyRef === "function") bodyRef(node);
          else if (bodyRef) bodyRef.current = node;
        }}
        className="prose-article mt-10"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized with DOMPurify; live blocks are replaced by empty hosts
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      {terms?.length ? <TermTooltip container={el} terms={terms} tipId={tipId} /> : null}
      {hosts.map((host, i) => {
        const b = blocks[i];
        return host && b ? createPortal(<HtmlBlock html={b.code} height={b.height} />, host, `${markup.length}-${i}`) : null;
      })}
      {codeHosts.map((host, i) => {
        const items = codes[i];
        return host && items ? createPortal(<CodeTabs items={items} />, host, `${markup.length}-c${i}`) : null;
      })}
      {diagramHosts.map((host, i) => {
        const b = diagrams[i];
        return host && b ? createPortal(<DiagramBlockView block={b} />, host, `${markup.length}-d${i}`) : null;
      })}
    </>
  );
}
