export const isRaidMode = /^\/raid\/?$/.test(globalThis.location?.pathname ?? "");
export const inSpire = isRaidMode && new URLSearchParams(location.search).get("raid") === "spire";
export const inNaxx = isRaidMode && new URLSearchParams(location.search).get("raid") === "naxx";
export const raidTitle = inSpire ? "Hollow Spire" : inNaxx ? "Naxxramas" : "Molten Core";
export const raidBackdrop = inSpire ? "hollow-spire-city.webp" : inNaxx ? "naxxramas.png" : "embervault.png";
export const raidFaces = inSpire ? "hollow-spire.webp" : inNaxx ? "naxx-faces/15956.webp" : "molten-faces/12118.webp";
export const spireNames = [
  "mantis", "ram", "mothqueen", "thistle", "mask", "oak", "fist", "eagle", "snail", "eclipse",
  "knight", "specter", "crown", "owl", "stag", "sickle", "moth", "pod", "cog", "blade", "lamp",
].map(name => "spire_" + name);

export const spireWings = [
  {name:"Silk Cloister", end:3, jewel:0x50f1c7, light:0xa9fff4, trim:0x68aaa3},
  {name:"Thorn Gardens", end:6, jewel:0xb4f261, light:0xe5ffb3, trim:0x94a775},
  {name:"Brass Works", end:10, jewel:0xffae42, light:0xffe6a3, trim:0xe7aa5d},
  {name:"Crimson Order", end:13, jewel:0xff4774, light:0xffd0bb, trim:0xc67783},
  {name:"Moon Court", end:15, jewel:0x63caff, light:0xc0fcff, trim:0x9caee0},
];
export const wingOf = (room:number) => spireWings.findIndex(wing => room <= wing.end);
