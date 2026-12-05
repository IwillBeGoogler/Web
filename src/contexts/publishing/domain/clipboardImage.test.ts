import { describe, expect, it } from "vitest";
import { coverFromClipboard } from "./clipboardImage";

const f = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });
const dt = (files: File[], items?: { kind: string; type: string; getAsFile: () => File | null }[]) => ({ files, items }) as unknown as DataTransfer;

describe("coverFromClipboard", () => {
  it("returns the first image file", () => {
    const png = f("a.png", "image/png");
    expect(coverFromClipboard(dt([f("t.txt", "text/plain"), png]))).toEqual({ file: png });
  });
  it("falls back to image items when files is empty", () => {
    const png = f("b.png", "image/png");
    const items = [
      { kind: "string", type: "text/plain", getAsFile: () => null },
      { kind: "file", type: "image/png", getAsFile: () => png },
    ];
    expect(coverFromClipboard(dt([], items))).toEqual({ file: png });
  });
  it("is null when no image is on the clipboard", () => {
    expect(coverFromClipboard(dt([f("t.txt", "text/plain")]))).toBeNull();
    expect(coverFromClipboard(null)).toBeNull();
  });
  it("reports type and size problems", () => {
    expect(coverFromClipboard(dt([f("a.bmp", "image/bmp")]))).toMatchObject({ problem: "type" });
    expect(coverFromClipboard(dt([f("a.png", "image/png", 5 * 1024 * 1024 + 1)]))).toMatchObject({ problem: "size" });
  });
});
