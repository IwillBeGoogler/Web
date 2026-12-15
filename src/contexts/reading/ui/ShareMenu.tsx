import { LinkIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Post, postPath, shortPath } from "@/contexts/reading/domain/post";
import { useT } from "@/shared/i18n";
import { toast } from "@/shared/ui/toast";

const OPEN_DELAY = 150;
const CLOSE_DELAY = 250;

const coarsePointer = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/**
 * "Copy link" key of the action deck. Hover (after a short intent delay), keyboard focus or a click reveals two options, the
 * full /@author/slug link and the short /s/<code> one; Escape closes. On touch devices with navigator.share a tap opens the
 * native share sheet with the short link instead.
 */
export function ShareMenu({ post }: { post: Post }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, bottom: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const full = () => location.origin + postPath(post);
  const short = shortPath(post) ? location.origin + shortPath(post) : "";

  const later = (show: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => show !== open && reveal(show), ms);
  };
  const reveal = (show: boolean) => {
    clearTimeout(timer.current);
    if (show && btn.current) {
      // fixed, not absolute: the deck scrolls sideways and would clip the menu
      const r = btn.current.getBoundingClientRect();
      setPos({ left: r.left, bottom: innerHeight - r.top + 6 });
    }
    setOpen(show);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = (url: string) => {
    reveal(false);
    navigator.clipboard?.writeText(url).then(
      () => toast.ok(t("share.copied")),
      () => toast.error(t("share.copyFailed")),
    );
  };
  const onClick = () => {
    if (short && coarsePointer() && typeof navigator.share === "function") {
      navigator.share({ title: post.title, url: short }).catch(() => {});
      return;
    }
    reveal(true);
  };

  return (
    <div
      ref={wrap}
      role="group"
      className="relative flex"
      onMouseEnter={() => later(true, OPEN_DELAY)}
      onMouseLeave={() => later(false, CLOSE_DELAY)}
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) reveal(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          reveal(false);
          btn.current?.focus();
        }
      }}
    >
      <button
        ref={btn}
        type="button"
        className="key"
        aria-label={t("share.copyLink")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onClick}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && reveal(true)}
      >
        <LinkIcon className="size-4" aria-hidden strokeWidth={1.5} />
        <span aria-hidden className="hidden tracking-[0.08em] uppercase sm:inline">
          {t("share.copyLink")}
        </span>
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={t("share.menu")}
          style={{ left: pos.left, bottom: pos.bottom }}
          className="fixed z-40 flex min-w-48 flex-col rounded-[var(--radius-md)] border border-line-strong bg-card p-1 shadow-[3px_3px_0_0_var(--fg)]"
        >
          <button type="button" role="menuitem" className="key justify-start" onClick={() => copy(full())}>
            {t("share.full")}
          </button>
          {short ? (
            <button type="button" role="menuitem" className="key justify-start" onClick={() => copy(short)}>
              {t("share.short")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
