export type ArmorSet = "default" | "molten" | "naxx" | "pvp" | "waves";
type Collection = Exclude<ArmorSet, "default">;
export type ArmorTheme = {
  kind: string; set: Collection;
  dark: string; plate: string; trim: string; glow: string; light: string; cloth: string;
};

const finishes = {
  molten: { dark: "m#251824", trim: "m#ff9b47", light: "g#fff27a" },
  naxx: { dark: "m#16182f", trim: "m#d4d7cc", light: "g#deffff" },
  pvp: { dark: "m#0e122c", trim: "m#ffda82", light: "g#fffad1" },
  waves: { dark: "m#08243d", trim: "m#bbe8ed", light: "g#ceffef" },
};

// Each class keeps a separate identity within the collection. Lacquer, woven
// fabric and luminous enamel use separate materials on the existing hero rig.
type Swatches = [string, string, string];
const swatches: Record<string, Record<Collection, Swatches>> = {
  warrior: {
    molten: ["63303a","9d3516","ff510d"], naxx: ["3c4c67","363154","5efaa9"],
    pvp: ["941b4a","192261","ff2852"], waves: ["1b6e89","185773","32faff"],
  },
  paladin: {
    molten: ["d08336","863037","ffc228"], naxx: ["919fbf","3b3c72","77ffeb"],
    pvp: ["dbcdaa","202e85","ff2452"], waves: ["99ccdd","166995","86ffdc"],
  },
  hunter: {
    molten: ["a0381e","49222c","ff932e"], naxx: ["325663","22304a","33e6b7"],
    pvp: ["34519a","101e50","ff5072"], waves: ["237878","175677","40ffd3"],
  },
  rogue: {
    molten: ["65212a","3c171c","ff440a"], naxx: ["533268","271739","a1ff39"],
    pvp: ["741342","2f1555","ff3565"], waves: ["234778","142b52","27cfff"],
  },
  deathknight: {
    molten: ["4f202f","68141c","ff3216"], naxx: ["42416d","271832","85ff74"],
    pvp: ["232049","3c1b4e","ff2547"], waves: ["2b416d","102c44","4decff"],
  },
  mage: {
    molten: ["8e3640","631f3c","ff741d"], naxx: ["3f5992","272660","43c7ff"],
    pvp: ["4b378e","182471","ff2864"], waves: ["2c65a5","1f3a70","8ef8ff"],
  },
  priest: {
    molten: ["eb9955","952821","ffb833"], naxx: ["93b4b1","2d5663","65ffc2"],
    pvp: ["e1cea5","252e7e","ff4175"], waves: ["84bed4","32718c","7fffd7"],
  },
  druid: {
    molten: ["973e20","672029","ff9328"], naxx: ["4a6358","282347","a2ff53"],
    pvp: ["733755","211e64","ff4773"], waves: ["267d75","145768","7dff8d"],
  },
  warlock: {
    molten: ["70213d","48182a","ff3a27"], naxx: ["4c2b66","2d143a","66ff86"],
    pvp: ["66165c","32175c","ff2e75"], waves: ["424092","20255f","b58aff"],
  },
  shaman: {
    molten: ["944226","55221c","ff721c"], naxx: ["3a5b74","1b3c53","63ffd6"],
    pvp: ["542975","192a77","ff3659"], waves: ["1b7d98","193556","32f4ff"],
  },
};

export function armorTheme(kind: string, set: ArmorSet): ArmorTheme | undefined {
  if (set === "default") return;
  const colors = swatches[kind]?.[set];
  if (!colors) return;
  const [plate, cloth, glow] = colors;
  return { kind, set, ...finishes[set], plate: "m#" + plate, cloth: "#" + cloth, glow: "g#" + glow };
}

// Remap the existing rig by material family and brightness at build time.
// Each node keeps its original topology, pose and weapon attachment points.
export function armorPaint(t: ArmorTheme, skin?: string, relic?: string) {
  const paints = new Map<string, string>();
  const keep = new Set([skin, relic && "g" + relic, t.plate, t.dark, t.trim, t.cloth, t.glow, t.light]);
  return (source: string): string => {
    if (keep.has(source)) return source;
    const cached = paints.get(source);
    if (cached) return cached;
    const rgb = parseInt(source.slice(-6),16);
    const r = rgb >> 16, g = (rgb >> 8) & 255, b = rgb & 255;
    const hi = Math.max(r,g,b), lo = Math.min(r,g,b);
    const mix = (target: string, amount: number) => {
      const dest = parseInt(target.slice(-6),16);
      const blend = (v: number, n: number) => Math.round(v*(1-amount) + (n & 255)*amount).toString(16).padStart(2,"0");
      return source.slice(0,-6) + blend(r,dest>>16) + blend(g,dest>>8) + blend(b,dest);
    };
    const paint = source[0] === "g" ? (lo > 120 || (r > 240 && g > 202) ? t.light : t.glow)
      : source[0] === "m" ? mix(hi < 53 ? t.dark : hi > 153 && (r >= b || lo > 95) ? t.trim : t.plate, .81)
      : hi < 37 ? source : hi > 208 && lo > 132 ? mix(t.trim,.36) : mix(t.cloth,.74);
    paints.set(source,paint);
    return paint;
  };
}
