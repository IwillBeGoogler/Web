import { type ImageProblem, imageProblem } from "./uploadImages";

export type ClipboardCover = { file: File; problem?: Exclude<ImageProblem, "failed"> };

/** The image on the clipboard to use as a cover, with what is wrong with it; null when it holds no image. */
export function coverFromClipboard(data: DataTransfer | null | undefined): ClipboardCover | null {
  if (!data) return null;
  let file = Array.from(data.files ?? []).find((f) => f.type.startsWith("image/"));
  if (!file) {
    for (const it of Array.from(data.items ?? [])) {
      if (it.kind === "file" && it.type.startsWith("image/")) {
        const g = it.getAsFile();
        if (g) {
          file = g;
          break;
        }
      }
    }
  }
  if (!file) return null;
  const problem = imageProblem(file);
  return problem ? { file, problem } : { file };
}
