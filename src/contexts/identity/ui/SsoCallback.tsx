import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { tokens } from "@/shared/api";
import { useT } from "@/shared/i18n";
import { Loading } from "@/shared/ui/states";
import { MfaForm } from "./MfaForm";

type SsoFragment = { token: string; expiresAt: string } | { mfaToken: string } | { error: string };

/**
 * What /api/auth/oauth/{provider}/callback put in the URL fragment (never the query, so it is not sent to any server or logged):
 * a session, or an mfa_token when the account has two-factor on, or an error code.
 */
export function parseSsoFragment(hash: string): SsoFragment {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const token = p.get("access_token") || p.get("token");
  // the refresh token never travels in the URL: the API set it as an HttpOnly cookie
  if (token) return { token, expiresAt: p.get("expires_at") ?? "" };
  const mfaToken = p.get("mfa_token");
  if (mfaToken) return { mfaToken };
  return { error: p.get("error") ?? "failed" };
}

const SSO_PENDING = "iwillbegoogler.sso.pending";
const SSO_MAX_AGE_MS = 10 * 60 * 1000;

/** Remember (this tab only) that the user started a social login, so the callback accepts only a token it asked for. */
export function markSsoStarted() {
  try {
    sessionStorage.setItem(SSO_PENDING, String(Date.now()));
  } catch {
    /* storage blocked: the callback will refuse, the user can sign in with a password */
  }
}

/** True once per started login: a crafted #token link (login CSRF) opened in a tab that never started SSO is refused. */
export function takeSsoStarted(now = Date.now()): boolean {
  try {
    const at = Number(sessionStorage.getItem(SSO_PENDING));
    sessionStorage.removeItem(SSO_PENDING);
    return at > 0 && now - at < SSO_MAX_AGE_MS;
  } catch {
    return false;
  }
}

let ssoResult: { hash: string; r: SsoFragment } | null = null;

/** Landing page of a single sign-on: store the token like a normal login, scrub it from the address bar, go home. */
export function SsoCallbackPage() {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [result] = useState(() => {
    // StrictMode runs this initializer twice and takeSsoStarted() is single-use: answer the same hash once
    const hash = window.location.hash;
    if (ssoResult?.hash === hash) return ssoResult.r;
    const p = parseSsoFragment(hash);
    const r = ("token" in p || "mfaToken" in p) && !takeSsoStarted() ? { error: "failed" } : p;
    ssoResult = { hash, r };
    return r;
  });
  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname);
    if (!("token" in result)) return; // a challenge stays until its code is entered
    tokens.set({ token: result.token, expiresAt: result.expiresAt });
    void qc.invalidateQueries();
    void navigate({ to: "/", replace: true });
  }, [result, qc, navigate]);
  if ("token" in result) return <Loading>{null}</Loading>;
  if ("mfaToken" in result)
    return (
      <main id="main" className="mx-auto max-w-[400px] px-4 py-16 md:py-24">
        <h1 className="mb-6 font-display text-[26px] leading-8 font-bold tracking-tight">{t("auth.signIn")}</h1>
        <MfaForm mfaToken={result.mfaToken} onDone={() => void navigate({ to: "/", replace: true })} />
      </main>
    );
  const known = result.error === "unverified" ? "unverified" : "failed";
  return (
    <main id="main" className="mx-auto max-w-[400px] px-4 py-16 text-center md:py-24">
      <h1 className="font-display text-[26px] leading-8 font-bold tracking-tight">{t("auth.ssoFailedTitle")}</h1>
      <p role="alert" className="mt-4 text-sm text-muted">
        {t(`auth.sso.${known}` as "auth.sso.failed")}
      </p>
      <Link to="/" className="mt-6 inline-block underline decoration-line-strong underline-offset-4 hover:text-fg">
        {t("page.backHome")}
      </Link>
    </main>
  );
}
