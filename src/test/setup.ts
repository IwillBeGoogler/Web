import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { server } from "./server";

// CI runners are slower than laptops: wait longer for async UI before calling it a failure
configure({ asyncUtilTimeout: 4000 });

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
});
afterAll(() => server.close());

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
window.scrollTo = () => {};

globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
} as unknown as typeof IntersectionObserver;
window.matchMedia ??= (q: string) =>
  ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;

// Component tests answer the in-app confirm/prompt through window.confirm/prompt spies; confirm.test.tsx covers the dialog itself.
vi.mock("@/shared/ui/confirm", async (orig) => {
  const real = await orig<typeof import("@/shared/ui/confirm")>();
  return {
    ...real,
    confirm: async (o: string | { title: string }) => window.confirm(typeof o === "string" ? o : o.title),
    prompt: async (o: { title: string; initial?: string }) => window.prompt(o.title, o.initial),
  };
});
