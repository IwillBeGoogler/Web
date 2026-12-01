import QRCode from "qrcode";
import type { DayState } from "../domain/challenges";

const W = 1200;
const H = 630;
const FILL: Record<DayState, string> = {
  done: "#2f7d45",
  late: "#d97706",
  partial: "#fcd34d",
  missed: "#d4d4d8",
  today: "#18181b",
  future: "#ececef",
  rest: "#93c5fd",
  frozen: "#bae6fd",
  paused: "#c4b5fd",
};

export type ShareCard = { title: string; author: string; lines: string[]; states: DayState[]; url: string };

/** Draws the progress card. Only public numbers go in: no notes or reviews. */
export function drawShareCard(g: CanvasRenderingContext2D, card: ShareCard) {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#18181b";
  g.font = "bold 52px system-ui, sans-serif";
  g.fillText(card.title, 60, 100, W - 120);
  g.font = "28px system-ui, sans-serif";
  g.fillText(`@${card.author}`, 60, 148);
  g.font = "bold 36px system-ui, sans-serif";
  card.lines.forEach((line, i) => {
    g.fillText(line, 60, 225 + i * 52, 780);
  });
  // up to a year of days fits in 7 rows
  const columns = Math.max(1, Math.ceil(card.states.length / 7));
  const step = Math.min(26, Math.floor(780 / columns));
  card.states.forEach((state, i) => {
    g.fillStyle = FILL[state];
    g.fillRect(60 + Math.floor(i / 7) * step, 400 + (i % 7) * step, step - 3, step - 3);
  });
  const { modules } = QRCode.create(card.url);
  const dot = Math.floor(240 / modules.size);
  const left = W - 60 - dot * modules.size;
  const top = H - 60 - dot * modules.size;
  g.fillStyle = "#18181b";
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) g.fillRect(left + x * dot, top + y * dot, dot, dot);
  }
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // the click only starts the download
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Shares the card where the device can, else downloads it. */
export async function shareCard(card: ShareCard, name: string) {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d");
  if (!g) throw new Error("canvas unavailable");
  drawShareCard(g, card);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("canvas unavailable");
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    // closing the share sheet is not a failure
    await navigator.share({ files: [file], title: card.title }).catch((x: unknown) => {
      if ((x as { name?: string }).name !== "AbortError") throw x;
    });
    return;
  }
  saveFile(blob, file.name);
}
