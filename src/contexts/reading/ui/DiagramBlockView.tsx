import { lazy, Suspense } from "react";
import type { DiagramBlock } from "../domain/diagramBlocks";

const Viewer = lazy(() => import("@diagram-viewer").then((m) => ({ default: m.Viewer })));

/** A ```diagram block: the light viewer, loaded in its own chunk only when an article has one. */
export function DiagramBlockView({ block }: { block: DiagramBlock }) {
  return (
    <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading diagram" style={{ aspectRatio: "16 / 10" }} />}>
      <Viewer
        slug={block.slug}
        {...(block.height ? { height: block.height } : {})}
        {...(block.caption ? { caption: block.caption } : {})}
        {...(block.theme ? { theme: block.theme } : {})}
      />
    </Suspense>
  );
}
