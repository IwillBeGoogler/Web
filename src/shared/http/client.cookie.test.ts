import { describe, expect, it, vi } from "vitest";
import { createHttpClient } from "./client";
import { createTokenStore } from "./tokenStore";
import { isSameOriginApi } from "./transport";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const KEY = "iwillbegoogler.session";

type Call = { url: string; init: RequestInit | undefined };
const hdr = (c: Call, name: string) => new Headers(c.init?.headers as HeadersInit).get(name);

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    storage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  };
}

describe("cookie transport of the refresh token", () => {
  it("sends X-Refresh-Transport on auth calls for a relative or same-origin API, not on other calls", async () => {
    for (const baseUrl of [undefined, "/api", `${location.origin}/api`]) {
      const calls: Call[] = [];
      const fetch = vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        return json(200, {});
      });
      const client = createHttpClient({ tokens: createTokenStore(null), locale: () => "en", fetch: fetch as never, ...(baseUrl ? { baseUrl } : {}) });
      for (const p of ["/auth/login", "/auth/login/2fa", "/auth/register", "/auth/logout", "/me/password", "/posts"])
        await client(p, { method: "POST", body: {} });
      expect(calls.map((c) => hdr(c, "x-refresh-transport"))).toEqual(["cookie", "cookie", "cookie", "cookie", "cookie", null]);
    }
  });

  it("keeps the legacy behaviour for a cross-origin API", async () => {
    expect(isSameOriginApi("https://api.other.example/api")).toBe(false);
    const calls: Call[] = [];
    const tokens = createTokenStore(null);
    tokens.set({ token: "t1", expiresAt: "x", refreshToken: "r1", refreshExpiresAt: "y" });
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/auth/refresh")) return json(200, { data: { access_token: "t2", expires_at: "x", refresh_token: "r2", refresh_expires_at: "y" } });
      return calls.filter((c) => c.url.endsWith("/a")).length === 1 ? json(401, {}) : json(200, {});
    });
    const client = createHttpClient({ tokens, locale: () => "en", fetch: fetch as never, baseUrl: "https://api.other.example/api" });
    await client("/auth/login", { method: "POST", body: {}, noRefresh: true });
    await client("/a");
    expect(calls.every((c) => hdr(c, "x-refresh-transport") === null)).toBe(true);
    const refresh = calls.find((c) => c.url.endsWith("/auth/refresh"));
    expect(refresh?.init?.body).toBe(JSON.stringify({ refresh_token: "r1" }));
    expect(tokens.get()).toEqual({ token: "t2", expiresAt: "x", refreshToken: "r2", refreshExpiresAt: "y" });
  });

  it("refreshes with no body and persists nothing named refreshToken", async () => {
    const m = memoryStorage();
    const tokens = createTokenStore(m.storage, null);
    tokens.set({ token: "t1", expiresAt: "x" });
    let sent: Call | undefined;
    let n = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/auth/refresh")) {
        sent = { url, init };
        // a server that wrongly echoes one must still not get it stored
        return json(200, { data: { access_token: "t2", expires_at: "x", refresh_token: "leak" } });
      }
      return n++ === 0 ? json(401, {}) : json(200, {});
    });
    const client = createHttpClient({ tokens, locale: () => "en", fetch: fetch as never });
    await client("/a");
    expect(sent?.init?.body).toBeNull();
    expect(hdr(sent as Call, "x-refresh-transport")).toBe("cookie");
    expect(m.data.get(KEY)).not.toMatch(/refresh/i);
    expect(tokens.get()).toEqual({ token: "t2", expiresAt: "x" });
  });

  it("migrates a legacy stored refresh token once and rewrites the session without it", async () => {
    const m = memoryStorage();
    m.data.set(KEY, JSON.stringify({ token: "t1", expiresAt: "x", refreshToken: "legacy", refreshExpiresAt: "y" }));
    const tokens = createTokenStore(m.storage, null);
    const bodies: unknown[] = [];
    let n = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/auth/refresh")) {
        bodies.push(init?.body ?? null);
        return json(200, { data: { access_token: "t2", expires_at: "x" } });
      }
      return [401, 200, 401, 200][n++] === 401 ? json(401, {}) : json(200, {});
    });
    const client = createHttpClient({ tokens, locale: () => "en", fetch: fetch as never });
    await client("/a");
    expect(bodies).toEqual([JSON.stringify({ refresh_token: "legacy" })]);
    expect(m.data.get(KEY)).not.toMatch(/refresh/i);
    await client("/a"); // 401 again: the next refresh carries no body
    expect(bodies[1]).toBeNull();
  });

  it("clears the session when the migration refresh is refused", async () => {
    const tokens = createTokenStore(null);
    tokens.set({ token: "t1", expiresAt: "x", refreshToken: "legacy" });
    const expired = vi.fn();
    const fetch = vi.fn(async () => json(401, {}));
    const client = createHttpClient({ tokens, locale: () => "en", fetch: fetch as never, onSessionExpired: expired });
    await expect(client("/a")).rejects.toBeTruthy();
    expect(tokens.get()).toBeNull();
    expect(expired).toHaveBeenCalledOnce();
  });

  it("single-flights concurrent refreshes in one tab", async () => {
    const tokens = createTokenStore(null);
    tokens.set({ token: "t1", expiresAt: "x" });
    let refreshes = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/auth/refresh")) {
        refreshes++;
        return json(200, { data: { access_token: "t2", expires_at: "x" } });
      }
      return new Headers(init?.headers as HeadersInit).get("authorization") === "Bearer t2" ? json(200, {}) : json(401, {});
    });
    const client = createHttpClient({ tokens, locale: () => "en", fetch: fetch as never });
    await Promise.all([client("/a"), client("/b"), client("/c")]);
    expect(refreshes).toBe(1);
  });

  it("a second tab that waited for the lock uses the access token the first one stored and does not refresh", async () => {
    const m = memoryStorage();
    m.data.set(KEY, JSON.stringify({ token: "t1", expiresAt: "x" }));
    const tabB = createTokenStore(m.storage, null);
    // Web Locks: tab A holds the lock, rotates (cookie + storage), then releases to tab B
    let release!: () => void;
    const queue: Array<() => Promise<unknown>> = [];
    const locks = {
      request: (_n: string, fn: () => Promise<unknown>) =>
        new Promise((res) => {
          queue.push(async () => res(await fn()));
        }),
    };
    vi.stubGlobal("navigator", { ...navigator, locks, language: "en" });
    try {
      const fetch = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/auth/refresh")) throw new Error("tab B must not refresh");
        return new Headers(init?.headers as HeadersInit).get("authorization") === "Bearer t2" ? json(200, { ok: 1 }) : json(401, {});
      });
      const client = createHttpClient({ tokens: tabB, locale: () => "en", fetch: fetch as never });
      const p = client("/a");
      await vi.waitFor(() => expect(queue.length).toBe(1));
      // tab A finished: new access token in storage; no storage event reached tab B yet
      m.data.set(KEY, JSON.stringify({ token: "t2", expiresAt: "x" }));
      release = () => void queue[0]?.();
      release();
      expect(await p).toEqual({ ok: 1 });
      expect(fetch.mock.calls.filter(([u]) => String(u).endsWith("/auth/refresh"))).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
