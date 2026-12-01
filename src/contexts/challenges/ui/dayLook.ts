import type { DayState } from "../domain/challenges";

/** One colour per day state, shared by the heatmap, its legend and the plan list. */
export const dayLook: Record<DayState, string> = {
  done: "border-accent bg-accent",
  late: "border-late bg-late",
  partial: "border-2 border-late",
  missed: "border-line bg-surface-2",
  today: "border-2 border-fg",
  future: "border-dashed border-line",
  rest: "border-2 border-accent",
  frozen: "border-2 border-sky-500 bg-sky-500/40",
  paused: "border-2 border-dotted border-muted",
};
