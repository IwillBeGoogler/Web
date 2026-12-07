/** Where the API lives for the browser (nginx proxies it same-origin in production). */
export const API_BASE = "/api";

/**
 * The refresh token lives in an HttpOnly cookie only when the API is
 * same-origin (a relative base, or the page's own origin): a cross-origin API
 * would never receive the cookie, so that setup keeps the legacy body tokens.
 */
export const isSameOriginApi = (base: string): boolean => {
  if (base.startsWith("/") && !base.startsWith("//")) return true;
  try {
    return typeof location !== "undefined" && new URL(base, location.href).origin === location.origin;
  } catch {
    return false;
  }
};

/** Request header that asks the API for cookie transport of the refresh token. */
export const REFRESH_TRANSPORT_HEADER = "X-Refresh-Transport";

/** Calls that hand out, rotate or end a refresh token (/me/password returns a fresh session too). */
const COOKIE_PATHS = new Set(["/auth/login", "/auth/login/2fa", "/auth/register", "/auth/refresh", "/auth/logout", "/me/password"]);
export const usesRefreshTransport = (path: string): boolean => COOKIE_PATHS.has(path.split(/[?#]/)[0] ?? "");
