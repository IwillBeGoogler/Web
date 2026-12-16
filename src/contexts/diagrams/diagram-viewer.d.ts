/** Types of the light read-only viewer (`editor/src/viewer/Viewer.tsx`), which Vite aliases to `@diagram-viewer`. */
declare module "@diagram-viewer" {
  import type { ReactElement } from "react";
  export interface ViewerProps {
    slug: string;
    theme?: "light" | "dark" | "system";
    height?: number | string;
    apiBase?: string;
    caption?: string;
    deepLink?: boolean;
  }
  export function Viewer(props: ViewerProps): ReactElement;
}
