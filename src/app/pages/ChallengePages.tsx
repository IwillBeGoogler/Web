import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Wordmark } from "@/app/layout/Logo";
import { Catalog } from "@/contexts/challenges/ui/Catalog";
import { CertificatePage } from "@/contexts/challenges/ui/CertificatePage";
import { ChallengeForm } from "@/contexts/challenges/ui/ChallengeForm";
import { ChallengePage } from "@/contexts/challenges/ui/ChallengePage";
import { ChallengesList } from "@/contexts/challenges/ui/ChallengesList";
import { InvitePage } from "@/contexts/challenges/ui/InvitePage";
import { ReportPage } from "@/contexts/challenges/ui/ReportPage";
import { useHead } from "@/shared/head";
import { useT } from "@/shared/i18n";

const Shell = ({ children }: { children: React.ReactNode }) => (
  // reading-glass: the text sits on a frosted panel, not straight on the sky
  <main id="main" className="reading-glass mx-auto w-[calc(100%-1.5rem)] max-w-feed px-4 py-8 md:px-8">
    {children}
  </main>
);

export function ChallengesRoute() {
  const t = useT();
  useHead({ title: t("challenge.heading"), description: t("challenge.lead") });
  return (
    <Shell>
      <ChallengesList />
    </Shell>
  );
}

export function NewChallengeRoute() {
  const t = useT();
  const nav = useNavigate();
  useHead({ title: t("challenge.new"), noindex: true });
  return (
    <Shell>
      <h1 className="mb-6 font-display text-[32px] font-bold tracking-tight">{t("challenge.new")}</h1>
      <ChallengeForm onDone={(c) => void nav({ to: "/challenges/$id", params: { id: String(c.id) } })} />
    </Shell>
  );
}

export function ChallengeRoute({ id }: { id: number }) {
  return (
    <Shell>
      <ChallengePage key={id} id={id} />
    </Shell>
  );
}

export function ReportRoute({ id }: { id: number }) {
  return (
    <Shell>
      <ReportPage key={id} id={id} />
    </Shell>
  );
}

export function CatalogRoute() {
  const t = useT();
  useHead({ title: t("challenge.catalog"), description: t("challenge.catalog.lead") });
  return (
    <Shell>
      <Catalog />
    </Shell>
  );
}

export function InviteRoute() {
  const hash = useLocation({ select: (l) => l.hash });
  // The invite token is a bearer secret: keep it here, then scrub it from the address bar (history, referrers, analytics).
  const kept = useRef("");
  if (hash) kept.current = hash;
  const token = kept.current;
  useEffect(() => {
    if (hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [hash]);
  return (
    <Shell>
      <InvitePage key={token} token={token} />
    </Shell>
  );
}

export function CertificateRoute({ id }: { id: string }) {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-8 pb-24 md:px-6">
      <CertificatePage key={id} id={id} logo={<Wordmark />} />
    </main>
  );
}
