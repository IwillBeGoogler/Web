import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { redactPath, resetTracking, startActiveTime, track, useReadTime, useTagManager } from "./analytics";
import { tokens } from "./api";
import { consent } from "./consent";

const sent = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => JSON.parse(c[1].body as string));

describe("track", () => {
  afterEach(() => {
    consent.reset();
    resetTracking();
  });

  it("sends nothing without consent", () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    track({ name: "page_view", path: "/" }, f);
    consent.set("necessary");
    track({ name: "page_view", path: "/a" }, f);
    expect(f).not.toHaveBeenCalled();
    expect(localStorage.getItem("iwillbegoogler.visitor")).toBeNull();
  });

  it("sends with a stable visitor id after consent, once per path", () => {
    consent.set("all");
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    track({ name: "page_view", path: "/" }, f);
    track({ name: "page_view", path: "/" }, f);
    track({ name: "read_time", post_id: 7, value: 42 }, f);
    const [a, b] = sent(f);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[0]?.[0]).toBe("/api/events");
    expect(a).toMatchObject({ name: "page_view", path: "/" });
    expect(b).toMatchObject({ name: "read_time", post_id: 7, value: 42 });
    expect(a.visitor).toBe(b.visitor);
    expect(a.visitor).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  });

  it("forgets the visitor id when consent is withdrawn", () => {
    consent.set("all");
    track({ name: "signup_open" }, vi.fn().mockResolvedValue(new Response()));
    expect(localStorage.getItem("iwillbegoogler.visitor")).not.toBeNull();
    consent.set("necessary");
    expect(localStorage.getItem("iwillbegoogler.visitor")).toBeNull();
  });
});

describe("track edge cases", () => {
  afterEach(() => {
    consent.reset();
    resetTracking();
    tokens.set(null);
    vi.restoreAllMocks();
  });

  it("adds the bearer token and swallows send failures", async () => {
    consent.set("all");
    tokens.set({ token: "tk", expiresAt: "2030-01-01T00:00:00Z" });
    const f = vi.fn().mockRejectedValue(new Error("offline"));
    track({ name: "signup_open" }, f);
    const [, init] = f.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tk");
    await Promise.resolve();
  });

  it("sends nothing when storage is unavailable", () => {
    consent.set("all");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const f = vi.fn();
    track({ name: "signup_open" }, f);
    expect(f).not.toHaveBeenCalled();
  });

  it("survives storage errors when consent is withdrawn", () => {
    consent.set("all");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => consent.set("necessary")).not.toThrow();
  });

  it("uses the global fetch by default", () => {
    consent.set("all");
    const f = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", f);
    track({ name: "signup_open" });
    expect(f).toHaveBeenCalledWith("/api/events", expect.objectContaining({ method: "POST" }));
    vi.unstubAllGlobals();
  });
});

describe("useReadTime", () => {
  const setVisibility = (v: "visible" | "hidden") => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const spy = () => {
    consent.set("all");
    const f = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", f);
    return f;
  };
  afterEach(() => {
    consent.reset();
    resetTracking();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("does nothing without a post id", () => {
    const f = spy();
    renderHook(() => useReadTime(undefined)).unmount();
    expect(f).not.toHaveBeenCalled();
  });

  it("reports visible seconds on unmount, pagehide and hide, skipping short reads", () => {
    vi.useFakeTimers();
    const f = spy();
    const { unmount } = renderHook(() => useReadTime(7));
    vi.advanceTimersByTime(5000);
    setVisibility("hidden"); // flush 5s
    expect(f).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000); // hidden: not counted
    setVisibility("visible");
    vi.advanceTimersByTime(4000);
    window.dispatchEvent(new Event("pagehide")); // 4s
    expect(f).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1000);
    unmount(); // 1s: too short
    expect(f).toHaveBeenCalledTimes(2);
    const values = f.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string).value);
    expect(values).toEqual([5, 4]);
  });

  it("starts the clock at zero when mounted in a hidden tab", () => {
    vi.useFakeTimers();
    const f = spy();
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    const { unmount } = renderHook(() => useReadTime(7));
    vi.advanceTimersByTime(10_000);
    unmount();
    expect(f).not.toHaveBeenCalled();
  });
});

describe("Tag Manager", () => {
  const wrap = (id: string) => {
    const client = new QueryClient();
    client.setQueryData(["config"], { gtm_container_id: id });
    return ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
  };
  const gtm = () => document.head.querySelectorAll('script[src*="googletagmanager.com/gtm.js"]');

  afterEach(() => {
    consent.reset();
    resetTracking();
    for (const s of gtm()) s.remove();
    window.dataLayer = undefined;
  });

  it("stays off without consent", () => {
    consent.set("necessary");
    renderHook(() => useTagManager(), { wrapper: wrap("GTM-ABC123") });
    expect(gtm()).toHaveLength(0);
  });

  it("stays off without a container id or with an invalid one", () => {
    consent.set("all");
    renderHook(() => useTagManager(), { wrapper: wrap("") });
    renderHook(() => useTagManager(), { wrapper: wrap("bad id") });
    expect(gtm()).toHaveLength(0);
  });

  it("loads once after consent and forwards page views to the dataLayer", () => {
    consent.set("all");
    renderHook(() => useTagManager(), { wrapper: wrap("GTM-ABC123") });
    renderHook(() => useTagManager(), { wrapper: wrap("GTM-ABC123") });
    expect(gtm()).toHaveLength(1);
    expect(gtm()[0]?.getAttribute("src")).toContain("id=GTM-ABC123");
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    track({ name: "page_view", path: "/x" }, f);
    expect(window.dataLayer).toEqual(
      expect.arrayContaining([expect.objectContaining({ event: "gtm.js" }), expect.objectContaining({ event: "page_view", page_path: "/x" })]),
    );
  });
});

describe("startActiveTime", () => {
  afterEach(() => {
    consent.reset();
    resetTracking();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reports visible seconds on the site when the tab hides, skips blips, and stops on cleanup", () => {
    consent.set("all");
    vi.useFakeTimers();
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", f);
    let state: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    const stop = startActiveTime();
    vi.advanceTimersByTime(90_000);
    state = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(60_000); // hidden time does not count
    state = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(1000);
    stop(); // 1 s: below the 3 s floor, not sent
    expect(sent(f)).toEqual([expect.objectContaining({ name: "active_time", value: 90 })]);
  });
});

describe("redactPath", () => {
  it("replaces the share token and drops query and fragment", () => {
    expect(redactPath("/d/s/abc123")).toBe("/d/s/:token");
    expect(redactPath("/d/s/abc123/?x=1#frag")).toBe("/d/s/:token/");
    expect(redactPath("https://x.test/d/s/abc123?a=b#c")).toBe("/d/s/:token");
    expect(redactPath("/invite#secret")).toBe("/invite");
    expect(redactPath("/reset-password?token=secret")).toBe("/reset-password");
    expect(redactPath("/p/hello")).toBe("/p/hello");
  });

  it("never sends a share token to the first-party endpoint or dataLayer", () => {
    consent.set("all");
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    track({ name: "page_view", path: "/d/s/SECRET" }, f);
    expect(sent(f)[0]).toMatchObject({ path: "/d/s/:token" });
    consent.reset();
    resetTracking();
  });
});
