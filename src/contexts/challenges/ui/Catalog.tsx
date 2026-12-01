import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FlameIcon } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useT } from "@/shared/i18n";
import { Button } from "@/shared/ui/button";
import { inputBoxCls } from "@/shared/ui/form";
import { Bone, EmptyState, Loading } from "@/shared/ui/states";
import { catalogQuery } from "../application/social";

/** Plans offered for copying; the copy button is on each challenge's page. */
export function Catalog() {
  const t = useT();
  const [search, setSearch] = useState("");
  const q = useInfiniteQuery(catalogQuery(useDeferredValue(search.trim())));
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <h1 className="font-display text-[32px] font-bold tracking-tight">{t("challenge.catalog")}</h1>
      <p className="mt-2 text-sm text-muted">{t("challenge.catalog.lead")}</p>
      <input
        type="search"
        aria-label={t("challenge.catalog.search")}
        placeholder={t("challenge.catalog.search")}
        maxLength={50}
        className={`${inputBoxCls} mt-4 w-full`}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {q.isPending ? (
        <Loading>
          <Bone className="mt-6 h-20 w-full" />
        </Loading>
      ) : q.isError && !items.length ? (
        <EmptyState icon={FlameIcon} title={t("page.error")} action={<Button onClick={() => q.refetch()}>{t("page.tryAgain")}</Button>} />
      ) : items.length ? (
        <ul className="mt-4">
          {items.map((c) => (
            <li key={c.id} className="border-b border-line py-5">
              <Link to="/challenges/$id" params={{ id: String(c.id) }} className="text-lg font-bold hover:underline">
                {c.title}
              </Link>
              {c.description ? <p className="mt-1 line-clamp-2 font-serif text-muted">{c.description}</p> : null}
              <p className="mt-1 font-mono text-[12px] text-muted">
                @{c.author} · {c.days} · {t("challenge.catalog.copies", { n: c.copy_count })}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={FlameIcon} title={t("challenge.empty")} />
      )}
      {q.hasNextPage ? (
        <div className="mt-4 text-center">
          <Button variant="outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {t("challenge.more")}
          </Button>
        </div>
      ) : null}
    </>
  );
}
