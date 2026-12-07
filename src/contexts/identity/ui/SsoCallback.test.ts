import { describe, expect, it } from "vitest";
import { parseSsoFragment } from "./SsoCallback";

describe("parseSsoFragment", () => {
  it("reads the token and expiry", () => {
    expect(parseSsoFragment("#token=abc&expires_at=2030-01-01T00%3A00%3A00Z")).toEqual({ token: "abc", expiresAt: "2030-01-01T00:00:00Z" });
    // an access-token-only fragment is what the API sends now; a stray refresh_token is never read
    expect(parseSsoFragment("#access_token=acc")).toEqual({ token: "acc", expiresAt: "" });
    expect(parseSsoFragment("#access_token=acc&expires_at=e1&refresh_token=ref&refresh_expires_at=re1")).toEqual({ token: "acc", expiresAt: "e1" });
  });
  it("reads the two-factor challenge", () => {
    expect(parseSsoFragment("#mfa_token=chal")).toEqual({ mfaToken: "chal" });
    // a token wins over nothing, but a challenge never carries a session
    expect(parseSsoFragment("#mfa_token=")).toEqual({ error: "failed" });
  });
  it("reads an error code, defaulting to failed", () => {
    expect(parseSsoFragment("#error=domain")).toEqual({ error: "domain" });
    expect(parseSsoFragment("")).toEqual({ error: "failed" });
  });
});
