import type { ArcRotateCamera, Scene, TransformNode } from "@babylonjs/core";
import { createRift } from "./rift";
import { createGlacier, createGrove } from "./new-layouts";
import { createFloodplain } from "./floodplain";
import { createSkyfire, type Volley } from "./skyfire";
import { createSundering } from "./sundering";
import { createVolcano } from "./volcano";
import type { Soundtrack } from "./soundtrack";
import type { Wave } from "./battle-ui";

const terrain = { rift: createRift, grove: createGrove, glacier: createGlacier, flood: createFloodplain, volcano: createVolcano, sundering: createSundering };
type Floor = {pending?: number; batch?: number; washing?: string[]; kind: keyof typeof terrain; elapsed: number; strength: number; value: number; angle: number};
export type WaveEvent = Floor | {
  kind: "skyfire"; elapsed: number; stage: number; duration: number; volleys: Volley[];
};

// Instances live only for their own wave. Late joins pick up the current
// position and pattern without playing skipped sounds or an arrival sequence.
export function createWaveEvents(scene: Scene, low: boolean, impact: (amount: number, ms: number) => void,
                                 actors: Map<string, TransformNode>) {
  let dragon: ReturnType<typeof createSkyfire> | undefined;
  let floor: ReturnType<typeof terrain[keyof typeof terrain]> | undefined;
  let previous: WaveEvent | undefined;
  let waveNumber = 0, release = 0, fired = 0, lastSound = 0, dragonBeat = 0;

  function reset() {
    dragon?.dispose();
    floor?.dispose();
    dragon = floor = previous = undefined;
    release = fired = lastSound = 0;
  }

  return (wave: Wave | undefined, received: number, sound: Soundtrack | null) => {
    const event = wave?.event;
    const now = performance.now();
    if (!wave || wave.number !== waveNumber || previous && event &&
        (previous.kind !== event.kind || event.elapsed + .1 < previous.elapsed)) {
      if (previous) reset();
      if (!wave) return;
      waveNumber = wave.number;
    }
    if (!event) {
      if (!previous) return;
      if (wave.state === "break" && previous.kind !== "skyfire" && floor) {
        if (!release) {
          release = now;
          if ("splash" in floor) floor.splash([], actors);
          const releaseCue = previous.kind === "flood" ? "arena-tide" : previous.kind === "glacier" ? "icebreak"
            : previous.kind === "grove" ? "wild" : previous.kind === "volcano" ? "earth" : "arena-fault";
          sound?.play(releaseCue, .37, .88);
        }
        const t = (now - release) / 1500;
        if (t < 1) {
          const close = t * t * (3 - 2 * t);
          const end = previous.kind === "flood" ? -28 : previous.kind === "grove" ? previous.value : 0;
          floor.update(previous.elapsed + 1.5 * t, previous.strength * (1 - close),
            previous.angle, previous.value + (end - previous.value) * close);
          return;
        }
      }
      reset();
      return;
    }
    const elapsed = event.elapsed + Math.min(.075, (now - received) / 1000);
    if (!previous && elapsed < 1) {
      const cue = event.kind === "volcano" ? "caldera" : event.kind;
      sound?.play(cue, .92);
      impact(event.kind === "flood" ? .19 : .48, 510);
    }
    if (event.kind === "skyfire") {
      dragon ??= createSkyfire(scene, low);
      dragon.update(elapsed, event.volleys);
      // The shoulder in skyfire.ts drives a downstroke every 2π / 4.2 s.
      // Use the last frame, not the last network snapshot, to cross that beat.
      // The gust peaks ~340 ms after launch at the dragon's playback rate.
      const beat = Math.floor(((elapsed + .34) * 4.2 - 2.85) / (Math.PI * 2));
      if (previous?.kind === "skyfire" && beat > dragonBeat) {
        const yaw = (scene.activeCamera as ArcRotateCamera).alpha;
        const pan = .56 * Math.cos(elapsed * .36 - yaw);
        sound?.play("wing", .27, .82 + .05 * Math.sin(elapsed), 0, pan);
      }
      dragonBeat = beat;
      if (previous?.kind === "skyfire" && event.stage > previous.stage) {
        sound?.play("skyfire", .58, 1 + .07 * event.stage);
        impact(.22, 380);
      }
      const shot = event.volleys.at(-1);
      if (shot && shot[0] > fired) {
        fired = shot[0];
        if (elapsed - fired < .18 && elapsed - lastSound > .68) {
          // Pan the release relative to the camera, including free orbit.
          const yaw = (scene.activeCamera as ArcRotateCamera).alpha;
          sound?.play("fireball", .31, .87 + event.stage * .08, 0,
            (shot[2] * Math.cos(yaw) - shot[1] * Math.sin(yaw)) / 18, "dragon-breath");
          lastSound = elapsed;
        }
      }
    } else {
      floor ??= terrain[event.kind](scene, low);
      floor.update(elapsed, event.strength, event.angle, event.value);
      if ("splash" in floor) {
        floor.splash(event.washing ?? [], actors);
        if (previous?.kind === "flood" && !previous.washing?.length && event.washing?.length && elapsed - fired > 1) {
          fired = elapsed;
          sound?.play("arena-tide", .47, 1.25);
          impact(.18, 290);
        }
      }
      if (event.kind === "rift" && previous?.kind === "rift" && (event.batch ?? 0) > (previous.batch ?? 0)) {
        sound?.play("emergence", .86, 1 + .05 * (event.batch ?? 0));
        impact(.46, 410);
      }
      if (previous?.kind === "grove" && event.kind === "grove" && previous.strength < 1 && event.strength === 1)
        sound?.play("wild", .41, 1.04);
      // The next crest should be audible even when it approaches from behind.
      if (previous && previous.kind === event.kind && elapsed - lastSound > 5 &&
          previous.value < event.value) {
        const { kind, value } = event;
        if ((kind === "volcano" && value > 5.6) || (kind === "sundering" && value > 1.4) ||
            (kind === "flood" && value > 3)) {
          sound?.play(kind === "volcano" ? "caldera" : kind, .33, .85);
          if (kind !== "flood") impact(.16, 310);
          lastSound = elapsed;
        }
      }
    }
    previous = event;
  };
}
