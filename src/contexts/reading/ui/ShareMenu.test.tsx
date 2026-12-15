import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postSchema } from "@/contexts/reading/domain/post";
import { makePost } from "@/test/fixtures";
import { ShareMenu } from "./ShareMenu";

const post = postSchema.parse(makePost({ author: "ali", slug: "hello-1", short_code: "aB3dE" }));
const full = `${location.origin}/@ali/hello-1`;
const short = `${location.origin}/s/aB3dE`;

const clip = () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
};

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
});

describe("ShareMenu", () => {
  it("opens on click and copies the full and the short link with a toast", async () => {
    const user = userEvent.setup(); // installs its own clipboard, so ours goes in after
    const writeText = clip();
    render(
      <>
        <ShareMenu post={post} />
        <Toaster />
      </>,
    );
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    await user.click(screen.getByRole("menuitem", { name: "Copy short link" }));
    expect(writeText).toHaveBeenLastCalledWith(short);
    expect(await screen.findByText("Link copied")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    await user.click(screen.getByRole("menuitem", { name: "Copy full link" }));
    expect(writeText).toHaveBeenLastCalledWith(full);
  });

  it("opens on hover after an intent delay and closes after leaving", () => {
    vi.useFakeTimers();
    render(<ShareMenu post={post} />);
    const btn = screen.getByRole("button", { name: "Copy link" });
    fireEvent.mouseEnter(btn.parentElement as HTMLElement);
    expect(screen.queryByRole("menu")).toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(btn).toHaveAttribute("aria-expanded", "true");
    fireEvent.mouseLeave(btn.parentElement as HTMLElement);
    act(() => void vi.advanceTimersByTime(300));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("a quick pass over the key does not open it", () => {
    vi.useFakeTimers();
    render(<ShareMenu post={post} />);
    const wrap = screen.getByRole("button", { name: "Copy link" }).parentElement as HTMLElement;
    fireEvent.mouseEnter(wrap);
    act(() => void vi.advanceTimersByTime(50));
    fireEvent.mouseLeave(wrap);
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("Escape closes the menu and returns focus to the key", async () => {
    const user = userEvent.setup();
    render(<ShareMenu post={post} />);
    const btn = screen.getByRole("button", { name: "Copy link" });
    await user.click(btn);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(btn).toHaveFocus();
  });

  it("offers only the full link while the post has no short code", async () => {
    const user = userEvent.setup();
    render(<ShareMenu post={postSchema.parse(makePost({ author: "ali" }))} />);
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    expect(screen.getByRole("menuitem", { name: "Copy full link" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Copy short link" })).toBeNull();
  });

  it("on a touch device with navigator.share, a tap shares the short link", async () => {
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const mm = vi
      .spyOn(window, "matchMedia")
      .mockImplementation((q) => ({ matches: q.includes("coarse"), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    const user = userEvent.setup();
    render(<ShareMenu post={post} />);
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: post.title, url: short }));
    expect(screen.queryByRole("menu")).toBeNull();
    mm.mockRestore();
  });
});
