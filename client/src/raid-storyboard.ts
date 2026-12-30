import { inNaxx, inSpire } from "./raid-campaign";

type Line = [start: number, end: number, text: string];
// Orbit about a point in the room. Field of view is measured inside the matte.
export type Lens = [azimuth: number, distance: number, height: number, aimHeight: number,
  fov: number, x?: number, z?: number];
// The subject faces down the aisle (-Z). Travel is towards the lens.
type Actor = [model: string, size: number, x?: number, z?: number, facing?: number, travel?: number];
export type Shot = {
  at: number;
  room: number;
  cast: Actor[];
  from: Lens;
  to: Lens;
  action?: "strike" | "rise" | "flight" | "ritual" | "kneel" | "reveal";
};

const coreLines: Line[] = [
  [0.95, 4.9, "A dying emperor asked the earth for a weapon."],
  [5.9, 8.7, "The earth gave him a mountain."],
  [9.8, 12.7, "In the war of the three dwarven clans,"],
  [12.85, 17.2, "Thaurissan called the Firelord into our world."],
  [19.35, 23, "Blackrock rose from the ashes of his kingdom."],
  [23.45, 28, "The Dark Iron dwarves became slaves."],
  [28.85, 31.55, "And deep beneath their forges,"],
  [31.65, 35.2, "the hounds have caught your scent."],
  [35.85, 38.65, "Douse the seven runes."],
  [38.85, 43.45, "Bring the Firelord’s steward to his knees."],
  [43.85, 48.2, "Then look into the heart of the mountain."],
  [49, 53.75, "Ragnaros… is waking."],
];

const naxxLines: Line[] = [
  [0.65, 4.85, "In Lordaeron, we used to count our dead."],
  [5.8, 9.25, "Then the dead began to count us."],
  [10, 12.65, "High above the Plaguelands,"],
  [12.75, 17.45, "the Scourge has raised a fortress into the sky."],
  [18.75, 23.9, "In its dark halls, spiders spin their silk around the living."],
  [24.2, 26.55, "Plague seeps from the vats."],
  [26.7, 28.95, "Four horsemen ride."],
  [29.2, 32, "And the hands of a hundred dead men"],
  [32.1, 35.4, "reach out from a single body."],
  [36.15, 40.95, "Even a dragon’s bones must serve the Lich King."],
  [41.35, 46.8, "Beyond the frost wyrm waits the master of this plague."],
  [47.05, 49.05, "Kel’Thuzad."],
  [49.45, 53.65, "Give him no more names to count."],
];

const spireLines: Line[] = [
  [0.65, 5.45, "When the sea rose, we begged the moon to save us."],
  [5.8, 11.1, "And Vael lifted our city above the clouds."],
  [11.8, 17.6, "For a thousand nights, he carried us upon his antlers."],
  [18.4, 23.35, "Then our fathers bound him to the throne with four seals."],
  [23.75, 28.65, "Silk and thorn. Brass and a blood oath."],
  [29.2, 31.7, "The ferryman took their souls."],
  [32, 35.55, "Their oath still guards the gates."],
  [35.85, 40.85, "Above the court, the Snow Queen spreads her wings."],
  [41.15, 45.3, "Beyond her, the last moon is dying."],
  [45.55, 48.5, "Break the seals."],
  [48.85, 53.8, "And if the city falls… let it fall."],
];

const court: Actor[] = [
  ["mc_12018", 3.6], ["mc_11663", 2.2, -4.4, 2, -15], ["mc_11664", 2.2, 4.4, 2, 15],
];
const firelord: Actor[] = [["mc_11502", 6.3, 0, 5]];
const core: Shot[] = [
  // The summons. Start inches from the ground, crane up over the giants.
  { at: 0, room: 1, cast: [["mc_11658", 3, -3, 0, -6, 6], ["mc_11659", 3.6, 3, 3, 9, 6], ["mc_12118", 3, 0, 10]],
    from: [-22, 11, .45, 1.65, 38, -2, -2], to: [6, 17, 5.8, 3.9, 41, 0, 2] },
  { at: 5.65, room: 1, cast: [["mc_12118", 3.6], ["mc_12119", 2.2, -5, -4], ["mc_12119", 2.2, 5, -4]],
    from: [32, 34, 20, 1, 46, 0, 4], to: [-6, 15, 3, 3.7, 37] },
  { at: 12.6, room: 5, cast: [["mc_11666", 3, -4, -2, -20], ["mc_11667", 3, 4, -2, 20], ["mc_12056", 4.1, 0, 5]],
    from: [4, 17, 1, 2.7, 46, 0, 3], to: [-8, 7.8, 4.6, 5.55, 36, 0, 5] },
  { at: 18.3, room: 5, cast: [["mc_12056", 4.3]], action: "strike",
    from: [-55, 8, 1.45, 4.7, 36], to: [28, 14, 2.3, 4.1, 41] },
  { at: 23.3, room: 8, cast: [["mc_11988", 4.8], ["mc_11672", 2, -4.6, -2, -12], ["mc_11672", 2, 4.6, -2, 12]],
    from: [21, 17, 5, 4.1, 36], to: [4, 8.6, 2, 6.7, 38] },
  { at: 28.6, room: 2, cast: [["mc_11671", 2.2, 0, 2, 0, 9], ["mc_11671", 2.1, -3, 4, -8, 9],
      ["mc_11671", 2.1, 3, 4, 8, 9], ["mc_11671", 2, -5.8, 6, -9, 9], ["mc_11671", 2, 5.8, 6, 9, 9]],
    from: [35, 14, 4.8, 1.2, 34], to: [-7, 9, .8, 1.65, 36, 0, -5] },
  { at: 31.65, room: 2, cast: [["mc_11982", 3.65]], action: "strike",
    from: [-28, 9, 1.5, 2.45, 35, 0, -1.5], to: [5, 5.6, 2.2, 2.65, 31, 0, -2] },
  { at: 35.72, room: 9, cast: court, action: "ritual",
    from: [-76, 4, 26, 0, 42], to: [0, 12, 14, 1, 44] },
  { at: 38.8, room: 9, cast: court, action: "kneel",
    from: [26, 11, 2, 3.9, 38], to: [-14, 6, 3.8, 4.1, 35] },
  { at: 43.7, room: 10, cast: firelord, action: "rise",
    from: [20, 26, .65, .4, 43, 0, 5], to: [-10, 19, 2, 5.8, 43, 0, 5] },
  { at: 48.8, room: 10, cast: firelord, action: "reveal",
    from: [-33, 13, 2.1, 7, 41, 0, 5], to: [7, 7.9, 6.65, 9.55, 31, 0, 4] },
];

const lich: Actor[] = [["nx_15990", 4.15]];
const naxx: Shot[] = [
  { at: 0, room: 1, cast: [["nx_16244", 1.6, -2, 1, -16, 4], ["nx_16360", 1.8, 2.4, 3, 4, 5],
      ["nx_16447", 1.7, 0, 5, 18, 4], ["nx_15956", 3.8, 0, 11]],
    from: [27, 16, 6, 1.15, 29], to: [-4, 9, 1.1, 1.55, 32, 0, -1] },
  { at: 5.55, room: 1, cast: [["nx_15956", 4]], action: "strike",
    from: [-38, 12.5, 1.75, 3.15, 36, 0, -2], to: [6, 7.8, 3.4, 3.25, 34, 0, -3] },
  { at: 9.8, room: 1, cast: [["nx_16168", 2.8, -5, 6], ["nx_16446", 2.8, 5, 6]],
    from: [52, 33, 34, 17, 39, 0, 9], to: [-12, 25, 6, 4.2, 39, 0, 12] },
  { at: 18.35, room: 3, cast: [["nx_15952", 3.9, 0, 2, 0, 3], ["nx_15974", 1.6, -5, -2, -14, 2],
      ["nx_15975", 1.7, 5, -2, 14, 2], ["nx_16486", 1.7, 3, 2]],
    from: [-16, 15, 4, 2.1, 39], to: [10, 7.4, .58, 2.1, 33, 0, -2] },
  { at: 24.05, room: 6, cast: [["nx_16011", 4], ["nx_16286", 1.45, -3.2, -1], ["nx_16286", 1.5, 3, -3]],
    from: [33, 12, 1.25, 2.4, 40], to: [6, 9, 3, 4.9, 35] },
  { at: 26.55, room: 9, cast: [["nx_16062", 2.4, -5.7, 3, 0, 7], ["nx_16063", 2.4, -1.9, 1, 0, 7],
      ["nx_16064", 2.4, 1.9, 1, 0, 7], ["nx_16065", 2.4, 5.7, 3, 0, 7]],
    from: [-16, 16, 2, 2, 33], to: [12, 12, .8, 2.2, 35, 0, -6] },
  { at: 29.05, room: 13, cast: [["nx_15928", 4.8], ["nx_15929", 2.1, -6, -1], ["nx_15930", 2.1, 6, -1]], action: "strike",
    from: [36, 16, 1, 3, 43], to: [-6, 8.5, 3.5, 6.8, 40] },
  { at: 35.7, room: 14, cast: [["nx_15989", 4.2]], action: "flight",
    from: [-52, 11, 7.7, 6.4, 39, 0, -6.3], to: [15, 19, 4, 7, 38, 0, -4] },
  { at: 41.15, room: 15, cast: [...lich, ["nx_16441", 2.5, -5, -5, -12], ["nx_16441", 2.5, 5, -5, 12]],
    from: [1, 23, 1.6, 2.7, 36], to: [-3, 13, 4.7, 5, 32] },
  { at: 46.95, room: 15, cast: lich, action: "reveal",
    from: [-31, 10.5, 2.3, 5.7, 38], to: [5, 7.7, 5.8, 6.85, 32] },
];

const moon: Actor[] = [["spire_stag", 3.5]];
const spire: Shot[] = [
  { at: 0, room: 1, cast: [["spire_lamp", 1.5, 0, -3], ["spire_moth", 1.6, -4, 4], ["spire_moth", 1.6, 4, 5]],
    from: [-16, 9, .5, 1.8, 39], to: [14, 18, 9, 4, 45, 0, 2] },
  { at: 5.65, room: 1, cast: [["spire_mantis", 3.6], ["spire_sickle", 1.6, -4, -3], ["spire_sickle", 1.6, 4, -3]],
    from: [22, 17, 3, 3.6, 38], to: [-19, 34, 28, 17, 37, 0, 12] },
  { at: 11.6, room: 15, cast: moon, from: [135, 9, 6.3, 6.5, 34], to: [194, 17, 2.1, 5.2, 40] },
  { at: 18.05, room: 13, cast: [["spire_knight", 3.1], ["spire_blade", 1.6, -4, -3, -9], ["spire_blade", 1.6, 4, -3, 9]],
    from: [-18, 19, 6, 2.3, 34], to: [5, 9, 1.1, 3.7, 35] },
  { at: 23.7, room: 3, cast: [["spire_mothqueen", 3.4]], from: [23, 11, 4.3, 4, 36], to: [7, 9, 3, 4.1, 36] },
  { at: 25.12, room: 6, cast: [["spire_oak", 3.6]], from: [-25, 12, 1.2, 3.8, 37], to: [-8, 9, 2.4, 4.8, 39] },
  { at: 26.03, room: 10, cast: [["spire_eclipse", 3.5]], from: [20, 12, 2, 4.2, 38], to: [8, 9, 3.4, 4.9, 40] },
  { at: 27.1, room: 13, cast: [["spire_crown", 3.3]], from: [-23, 11, 5, 4.8, 33], to: [6, 9, 2, 4.8, 37] },
  { at: 29.05, room: 2, cast: [["spire_ram", 3.4], ["spire_lamp", 1.2, 3, -2], ["spire_lamp", 1.3, -3, -2]],
    from: [31, 14, 2, 3.8, 36], to: [-9, 8, 4.3, 4.9, 38] },
  { at: 32, room: 13, cast: [["spire_crown", 3.5], ["spire_blade", 2, 3.8, -1, 0, 4], ["spire_blade", 2, -3.8, -1, 0, 4]],
    from: [-13, 15, 2, 3, 35], to: [13, 12, 1, 3.7, 36] },
  { at: 35.7, room: 14, cast: [["spire_owl", 3.5]], action: "flight",
    from: [-46, 8, 5, 5.8, 41], to: [9, 16, 2, 6.6, 38] },
  { at: 41.05, room: 15, cast: moon, action: "ritual",
    from: [45, 19, 11, 3.2, 38], to: [2, 14, 2.1, 5, 40] },
  { at: 48.75, room: 15, cast: moon, action: "reveal",
    from: [-23, 11, 2.4, 4.9, 41], to: [4, 8.6, 5.2, 5.15, 32] },
];

export const storyboard = inNaxx
  ? { shots: naxx, lines: naxxLines, title: 55.02, accent: "#79eeff" }
  : inSpire
  ? { shots: spire, lines: spireLines, title: 54.57, accent: "#a7bdff" }
  : { shots: core, lines: coreLines, title: 54.45, accent: "#ff914c" };
