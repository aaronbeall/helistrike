// Landscape sources are baked nose-up. The previous section meets the bottom edge.
function keys(base: string) {
  return [base, base + "_broken_left", base + "_broken_right", base + "_broken_both"];
}

export const BRIDGE_ENDS: Record<string, string[]> = {
  building_bridge: keys("building_bridge"),
  building_bridge_steel: keys("building_bridge_steel"),
};

export const BRIDGE_CUTS = ["end", "start", "both"] as const;
