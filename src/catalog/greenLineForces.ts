import type { Group, Point } from "../worldgen/design";
import { Rng } from "../util/rng";

// Approach roads, fire support positions and offshore patrols, in flight order.
type Detachment = "sentries" | "motorcycle" | "tank" | "lav" | "rockets" | "supply" | "truck" | "couriers" | "convoy" | "motor" | "rifles" | "patrol" | "armor" | "pickup" | "sam" | "boat" | "ptboat";
type Site = [number, number, Detachment, number];
const sites: Record<string, Site[]> = {
  s1m1: [
    [1720, 1510, "rifles", 1.9],
    [2020, 1810, "motor", 3.8],
    [1800, 4000, "supply", 5.7],
    [1730, 4700, "rifles", 1.3],
    [2850, 4500, "armor", 3.2],
    [3970, 3130, "rifles", 5.1],
    [4840, 2610, "armor", 0.7],
    [4950, 2050, "supply", 2.6],
    [4380, 680, "rifles", 4.4],
    [3070, 670, "truck", 0.1],
    [1890, 460, "rifles", 1.9],
    [2750, 3350, "supply", 5.7],
    [1650, 2640, "armor", 1.3],
  ],
  s1m2: [
    [270, 1560, "rifles", 3],
    [1290, 3400, "rockets", 4.9],
    [990, 3610, "rifles", 0.5],
    [2020, 4590, "rifles", 2.4],
    [3400, 4370, "rifles", 4.3],
    [4840, 4270, "rifles", 6.2],
    [4580, 3470, "rockets", 1.8],
    [4260, 2670, "rifles", 3.7],
    [5120, 1600, "pickup", 5.6],
    [3660, 1280, "rockets", 1.2],
    [2850, 1130, "motor", 3.1],
    [1440, 1130, "rifles", 4.9],
    [2010, 1850, "pickup", 0.6],
    [2650, 3450, "boat", 2.4],
    [1680, 4700, "rifles", 1.4],
    [4710, 1900, "rifles", 4.8],
    [4060, 2350, "rifles", 4.3],
    [1320, 5350, "rockets", 6.2],
    [1040, 4370, "sentries", 0.8],
    [1355, 4330, "rifles", 2.2],
    [1240, 4670, "sentries", 4.9],
    [4275, 3945, "rifles", 5.7],
    [4480, 3745, "sentries", 1.3],
    [4645, 4000, "sentries", 3.6],
  ],
  s1m3: [
    [4830, 1180, "patrol", 6],
    [3790, 1900, "motor", 1.6],
    [4010, 3550, "armor", 3.5],
    [3480, 2720, "motorcycle", 5.4],
    [2540, 1860, "couriers", 1],
    [1340, 950, "armor", 2.9],
    [650, 1750, "rifles", 4.8],
    [1420, 1910, "motorcycle", 0.4],
    [2070, 2990, "patrol", 2.3],
    [1050, 3110, "couriers", 4.2],
    [680, 4470, "armor", 6.1],
    [2100, 4540, "rifles", 1.7],
    [2350, 4010, "motor", 3.6],
    [3570, 3160, "rifles", 5.4],
    [3360, 1070, "patrol", 1.1],
    [3200, 4400, "ptboat", 2.9],
    [4290, 3630, "boat", 4.8],
    [2710, 790, "ptboat", 1.2],
    [3130, 1290, "boat", 4.6],
    [3260, 2070, "ptboat", 2.3],
    [2970, 2530, "boat", 0.7],
    [3100, 3250, "ptboat", 5.8],
    [2515, 3590, "boat", 1.6],
    [1125, 3540, "ptboat", 3.4],
    [1340, 3975, "boat", 4.2],
    [4830, 2965, "ptboat", 5.3],
    [3770, 4490, "boat", 2.1],
    [2830, 5120, "ptboat", 0.1],
    [4740, 1920, "motorcycle", 3.1],
    [3880, 1320, "motorcycle", 1.4],
    [1920, 2510, "motorcycle", 5.3],
    [1580, 4250, "motorcycle", 1.2],
    [3640, 3480, "motorcycle", 2.7],
    // Tank, LAV and a supporting vehicle on each ridge.
    [1267, 719, "tank", 0.6],
    [1101, 787, "lav", 1.9],
    [1060, 580, "pickup", 3.8],
    [813, 3339, "tank", 2.7],
    [1020, 3200, "lav", 5.4],
    [843, 3240, "pickup", 4.1],
    [2713, 3991, "tank", 3.5],
    [2879, 3923, "lav", 5.5],
    [2895, 4130, "pickup", 0.8],
    [2317, 4701, "tank", 5.8],
    [2110, 4840, "lav", 2.4],
    [2200, 4623, "pickup", 4.6],
    [1440, 4160, "lav", 5.6],
    [1285, 4340, "tank", 2.1],
    [1440, 4340, "pickup", 0.9],
    [4403, 1699, "tank", 3.5],
    [4610, 1740, "lav", 0.9],
    [4637, 1601, "pickup", 5.9],
    [3943, 3970, "tank", 3.2],
    [4160, 4060, "lav", 0.8],
    [4070, 3843, "pickup", 4.6],
  ],
  s1m4: [
    // Staggered missile column on the direct line to the lookout.
    [2510, 318, "tank", 1.66],
    [2555, 420, "sam", 1.53],
    [2470, 505, "lav", 1.78],
    [2525, 710, "tank", 1.71],
    [2430, 800, "sam", 1.88],
    [2390, 905, "lav", 1.76],
    [2630, 670, "rockets", 3.8],
    [2320, 1390, "rifles", 0.4],
    [2160, 1780, "patrol", 5.8],
    // Radar approaches and the canyon rescue.
    [3980, 1570, "patrol", 4.1],
    [3430, 1840, "rifles", 2.7],
    [4180, 2170, "rockets", 2.2],
    [3060, 2190, "patrol", 3.8],
    [1460, 1310, "rifles", 1.6],
    [910, 1810, "patrol", 5.9],
    [1390, 2100, "rockets", 4.8],
    [1220, 3200, "patrol", 5.9],
    [790, 3470, "rifles", 1.5],
    [1170, 3940, "rifles", 3.4],
    [1710, 3905, "patrol", 4.9],
    [2950, 4050, "motor", 0.9],
    [3860, 3800, "rifles", 2.8],
    // Southeast rim, south basin and canyon. Heavy armor stays on the caps.
    [4920, 4180, "tank", 3.3],
    [4780, 4300, "tank", 4.2],
    [4180, 4010, "patrol", 3.6],
    [4650, 3710, "rockets", 1.1],
    [5245, 4320, "rifles", 2.8],
    [4530, 4625, "lav", 4.2],
    [3200, 4890, "tank", 4.8],
    [3410, 5070, "tank", 0.5],
    [3240, 4540, "rifles", 5.9],
    [3680, 4780, "patrol", 4.7],
    [2960, 5150, "rockets", 3.9],
    [2880, 4830, "lav", 4.1],
    [1450, 4650, "tank", 0.9],
    [1570, 4390, "tank", 3.5],
    [1050, 4580, "rifles", 1.5],
    [1800, 4850, "patrol", 4.3],
    [1370, 4980, "rockets", 3.2],
    [4190, 3050, "patrol", 0.3],
  ],
  s1m5: [
    [630, 3430, "rifles", 5.7],
    [800, 2550, "armor", 1.3],
    [690, 1640, "patrol", 3.2],
    [1590, 920, "rifles", 5.1],
    [2210, 1240, "convoy", 0.7],
    [2870, 980, "patrol", 2.6],
    [3790, 1260, "rifles", 4.5],
    [3020, 1580, "motor", 0.1],
    [1870, 2680, "rifles", 2],
    [3120, 2320, "patrol", 3.9],
    [3900, 2550, "rifles", 5.8],
    [4230, 3140, "armor", 1.4],
    [2880, 3450, "rifles", 3.3],
    [1890, 3840, "convoy", 5.2],
    [1160, 5010, "motor", 0.8],
    [4900, 1700, "boat", 2.7],
    [4070, 4000, "ptboat", 4.6],
    [2610, 4650, "boat", 0.2],
  ],
  s1m6: [
    [670, 1230, "patrol", 2.4],
    [360, 2610, "convoy", 4.3],
    [880, 3600, "rifles", 6.2],
    [1650, 3650, "ptboat", 1.8],
    [1370, 4110, "boat", 3.7],
    [3590, 4820, "boat", 5.6],
    [4390, 5040, "armor", 1.2],
    [5200, 5030, "rifles", 3.1],
    [4500, 3310, "patrol", 5],
    [3630, 2390, "motor", 0.6],
    [3930, 1520, "armor", 2.5],
    [3250, 1450, "rifles", 4.4],
    [2740, 1120, "ptboat", 6.3],
    [2100, 1770, "patrol", 1.9],
    [3560, 1750, "rifles", 3.8],
    [1000, 1910, "ptboat", 5.7],
    [2630, 3000, "boat", 1.3],
    [4700, 740, "ptboat", 3.2],
    [1690, 730, "motor", 5.1],
  ],
  s1m7: [
    [590, 3450, "patrol", 5.4],
    [800, 2550, "motor", 1],
    [580, 1650, "armor", 2.9],
    [1220, 480, "rifles", 4.8],
    [1620, 920, "patrol", 0.4],
    [2600, 640, "armor", 2.3],
    [3240, 1480, "rifles", 4.2],
    [4040, 1080, "motor", 6.1],
    [3690, 1850, "armor", 1.7],
    [3110, 2450, "patrol", 3.6],
    [2200, 3120, "rifles", 5.5],
    [2820, 3440, "motor", 1.1],
    [3240, 2800, "rifles", 3],
    [4200, 2770, "patrol", 4.9],
    [1140, 4210, "convoy", 0.5],
    [1420, 1940, "rifles", 2.4],
    [4950, 2200, "ptboat", 4.3],
    [2380, 4460, "boat", 6.2],
    [4980, 3420, "boat", 1.8],
    [4860, 4800, "ptboat", 3.7],
  ],
};

export function addGarrisons(id: string, anchors: Record<string, Point>, groups: Group[]): void {
  // One fuel delivery per mission from Dustoff onward.
  let fuel = id >= "s1m4" && !groups.some(g => g.kind === "tanker");
  for (const [i, [x, y, role, angle]] of sites[id]!.entries()) {
    const name = role + "-" + (i + 1);
    const rng = new Rng(x * 65537 + y);
    const place = (kind: Group["kind"], along: number, across: number, count = 1, scaleGuards = false) => {
      const at = name + "-" + kind + (anchors[name + "-" + kind] ? "-rear" : "");
      const offset = along !== 0 || across !== 0;
      if (offset) {
        along *= rng.range(1.14, 1.48);
        across = across * 1.24 + rng.range(-18, 18);
      }
      anchors[at] = {
        x: x + along * Math.cos(angle) - across * Math.sin(angle),
        y: y + along * Math.sin(angle) + across * Math.cos(angle),
      };
      groups.push({
        at, id: at, kind, count, scaleGuards,
        mount: kind === "boat" && ["s1m2", "s1m3", "s1m5"].includes(id) ? "cannon" : undefined,
        angle: offset ? angle + rng.range(-0.42, 0.42) : angle,
        formation: count > 1 ? "loose" : undefined,
        spacing: 35,
      });
    };
    switch (role) {
      case "motor":
        place(fuel ? "tanker" : "truck", -40, -23);
        fuel = false;
        place("truck", 22, -23);
        if (id !== "s1m1") place("gunner", 12, 38);
        place("soldier", -28, 29, 2);
        break;
      case "supply":
      case "couriers":
      case "convoy":
        if (role === "supply") place("soldier", 49, 0, 2);
        else place(role === "couriers" ? "motorcycle" : "pickup", 49, 0);
        place("truck", -10, 6);
        place(fuel ? "tanker" : "truck", -64, -6);
        fuel = false;
        break;
      case "sentries":
        place("soldier", 0, 0, 2);
        break;
      case "rockets":
      case "rifles":
        if (role === "rockets") place("rpg", -45, -24);
        place("soldier", 0, 0, 4, true);
        if (id !== "s1m1") place("gunner", 28, 44);
        break;
      case "armor":
        place("tank", 0, 0);
        place("soldier", 12, -52, 2);
        break;
      case "patrol":
        place("lav", -32, 18);
        place("pickup", 37, -10);
        place("soldier", 25, 43, 2);
        break;
      default:
        place(role, 0, 0);
    }
  }
}
