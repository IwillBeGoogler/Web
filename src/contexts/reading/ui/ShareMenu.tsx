import { LinkIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  const [pos, setPos] = useState({ left: 0, bottom: 0, width: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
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
      setPos({ left: r.left, bottom: innerHeight - r.top + 6, width: r.width });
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
        const to = e.relatedTarget as Node | null;
        if (!wrap.current?.contains(to) && !menu.current?.contains(to)) reveal(false);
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
      {open
        ? createPortal(
            <div
              ref={menu}
              role="menu"
              aria-label={t("share.menu")}
              style={{ left: pos.left, bottom: pos.bottom, minWidth: pos.width }}
              className="fixed z-50 flex flex-col divide-y divide-line overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-card shadow-lg"
              onMouseEnter={() => later(true, 0)}
              onMouseLeave={() => later(false, CLOSE_DELAY)}
            >
              {short ? (
                <button
                  type="button"
                  role="menuitem"
                  aria-label={t("share.short")}
                  className="key w-full justify-center rounded-none"
                  onClick={() => copy(short)}
                >
                  <span className="tracking-[0.08em] uppercase">{t("share.shortLabel")}</span>
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                aria-label={t("share.full")}
                className="key w-full justify-center rounded-none"
                onClick={() => copy(full())}
              >
                <span className="tracking-[0.08em] uppercase">{t("share.fullLabel")}</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
