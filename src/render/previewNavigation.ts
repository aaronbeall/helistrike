/** Shared palette for baked navigation cells and the test browser key. */
export const NAV_COLORS = {
  Land: "#44cb83", Shallows: "#34d9dc", Water: "#279cef",
  Blocked: "#ff4856", Slope: "#ff913a", Deck: "#ffe071",
};

export function paintNavCell(
  g: CanvasRenderingContext2D, kind: keyof typeof NAV_COLORS, x: number, y: number, size = 1
) {
  g.fillStyle = NAV_COLORS[kind];
  g.fillRect(x, y, size, size);
}
