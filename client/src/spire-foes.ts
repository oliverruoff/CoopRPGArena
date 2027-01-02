import type { TransformNode } from "@babylonjs/core";
import { Rig } from "./raid-foes-rig";
import { mantis, dustwing, thistle } from "./spire-foes-wild";
import { gallows, ghostlight, harbinger, shroud } from "./spire-foes-vale";
import { automaton, raptor, ormund, eclipse } from "./spire-foes-brass";
import { oathkeeper } from "./spire-foes-oath";

export function sculptSpireEnemy(root: TransformNode, kind: string, size: number, elite: boolean): void {
  const rig = new Rig(root, size, elite, kind);
  switch (kind) {
    case "spire_mantis": mantis(rig, true); break;
    case "spire_ram": harbinger(rig, false); break;
    case "spire_mothqueen": dustwing(rig, true); break;
    case "spire_thistle": thistle(rig, true); break;
    case "spire_mask": shroud(rig, true); break;
    case "spire_oak": gallows(rig); break;
    case "spire_fist": automaton(rig, true); break;
    case "spire_eagle": raptor(rig, false); break;
    case "spire_snail": ormund(rig); break;
    case "spire_eclipse": eclipse(rig); break;
    case "spire_knight": oathkeeper(rig, "marshal"); break;
    case "spire_specter": shroud(rig, false); break;
    case "spire_crown": oathkeeper(rig, "vow"); break;
    case "spire_owl": raptor(rig, true); break;
    case "spire_stag": harbinger(rig, true); break;
    case "spire_sickle": mantis(rig, false); break;
    case "spire_moth": dustwing(rig, false); break;
    case "spire_pod": thistle(rig, false); break;
    case "spire_cog": automaton(rig, false); break;
    case "spire_blade": oathkeeper(rig, "guard"); break;
    case "spire_lamp": ghostlight(rig); break;
    default: throw new Error("Missing Hollow Spire model for " + kind);
  }
  rig.animate();
}
