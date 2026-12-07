import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.unmock("@/shared/ui/confirm");
const { ConfirmHost, confirm, prompt } = await import("./confirm");

describe("in-app confirm/prompt", () => {
  it("confirm resolves true on the action, false on Cancel, and never calls window.confirm", async () => {
    const native = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    render(<ConfirmHost />);
    const yes = confirm({ title: "Delete “X”?", message: "This can't be undone.", confirmLabel: "Delete", danger: true });
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Delete “X”?");
    expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await expect(yes).resolves.toBe(true);
    const no = confirm("Leave?");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await expect(no).resolves.toBe(false);
    expect(native).not.toHaveBeenCalled();
  });

  it("Escape cancels; queued asks show one after another", async () => {
    const user = userEvent.setup();
    render(<ConfirmHost />);
    const a = confirm("First");
    const b = confirm("Second");
    await screen.findByRole("heading", { name: "First" });
    await user.keyboard("{Escape}");
    await expect(a).resolves.toBe(false);
    await user.click(await screen.findByRole("button", { name: "OK" }));
    await expect(b).resolves.toBe(true);
  });

  it("prompt returns the edited text, or null when cancelled", async () => {
    const user = userEvent.setup();
    render(<ConfirmHost />);
    const p = prompt({ title: "TeX source", initial: "a+b" });
    const box = await screen.findByRole("textbox");
    expect(box).toHaveValue("a+b");
    await user.clear(box);
    await user.type(box, "c*d{Enter}");
    await expect(p).resolves.toBe("c*d");
    const q = prompt({ title: "TeX source" });
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await expect(q).resolves.toBeNull();
  });
});
