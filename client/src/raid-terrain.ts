import {
  Color3, Constants, MeshBuilder, ShaderMaterial, TransformNode, Vector3,
  type ArcRotateCamera, type DynamicTexture, type Mesh, type Scene,
} from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import { paveVault, vaults, type RaidObstacle } from "./raid-terrain-floor";
import { forgeVault } from "./raid-terrain-works";
import { forgeSpire, paveSpire, spirePalette, spireFloor, spireClouds, spireStone } from "./spire-terrain";
import {
  emberFragment, emberVertex, floorFragment, forgeFragment, forgeVertex,
  lavaFragment, portalFragment, skyFragment, surfaceVertex, vaultNoise,
} from "./raid-terrain-shaders";

const tint = (c: number) => Color3.FromInts(c >> 16, (c >> 8) & 255, c & 255);

// All scenery is authored in world space. Static geometry is batched per layer
// while the materials and animated noise fields live for the whole raid.
export function createRaidTerrain(scene: Scene, lowSpec: boolean, spire = false, fixedFloor = false) {
  const noise = vaultNoise(scene);
  const materials: ShaderMaterial[] = [];
  function shader(name: string, vertexSource: string, fragmentSource: string, blend = false) {
    const attributes = vertexSource === surfaceVertex ? ["position"] : ["position", "normal", "color"];
    if (name === "wheels") attributes.push("pivot");
    const m = new ShaderMaterial("raid-" + name, scene, { vertexSource, fragmentSource }, {
      attributes,
      defines: name === "wheels" ? ["#define ROTATE"] : [],
      uniforms: ["worldViewProjection", "viewProjection", "eye", "focus", "accent", "lightTint",
        "haze", "time", "gate", "gateView", "room", "outer", "phaseLight", "eruption"],
      samplers: name === "floor" ? ["grain", "masonry"] : ["grain"],
      needAlphaBlending: blend,
    });
    m.backFaceCulling = false;
    m.disableDepthWrite = blend;
    m.setTexture("grain", noise);
    materials.push(m);
    return m;
  }
  const floor = shader("floor", surfaceVertex, spire ? spireFloor : floorFragment);
  const lava = shader("lava", surfaceVertex, spire ? spireClouds : lavaFragment);
  const sky = shader("sky", surfaceVertex, skyFragment);
  const surface = spire ? spireStone : forgeFragment;
  const interior = shader("forge", forgeVertex, surface).setFloat("outer", 0);
  const exterior = shader("walls", forgeVertex, surface).setFloat("outer", 1);
  const wheels = lowSpec ? undefined : shader("wheels", forgeVertex, surface);
  const door = shader("portal", surfaceVertex, portalFragment, true);
  const embers = shader("embers", emberVertex, emberFragment, true);
  embers.alphaMode = Constants.ALPHA_ADD;

  let root: TransformNode | undefined;
  let map: DynamicTexture | undefined;
  let portal: Mesh | undefined;
  let gate: Mesh | undefined;
  let layout = "", elapsed = 0, open = false, disposed = false;
  let phaseLight = 0, targetLight = 0;
  let eruption = 0;

  function build(room: number, objects: RaidObstacle[]) {
    root?.dispose();
    root = new TransformNode("raid-room-" + room, scene);
    const palette = spire ? spirePalette(room) : vaults[room - 1];
    for (const m of materials) {
      m.setFloat("room", room).setColor3("accent", tint(palette.jewel))
        .setColor3("lightTint", tint(palette.light)).setColor3("haze", tint(palette.haze));
    }
    // The prologue keeps one aisle throughout. Only rebuild the surroundings
    // at a cut, avoiding a synchronous canvas bake and upload mid-shot.
    if (!map || !fixedFloor) {
      map?.dispose();
      map = (spire ? paveSpire : paveVault)(scene, lowSpec || fixedFloor, room, objects);
      floor.setTexture("masonry", map);
    }
    const stone = new Scenery();
    const rim = (i: number): Point => [28 * Math.cos(i * Math.PI / 96), 0, 28 * Math.sin(i * Math.PI / 96)];
    for (let i = 0; i < 192; i++) stone.face(0, [[0, 0, 0], rim(i), rim(i + 1)]);
    stone.create(root, floor, "floor");
    const shell = (spire ? forgeSpire : forgeVault)(room, lowSpec, objects);
    shell.cliff.create(root, exterior, "basalt");
    shell.outer.create(root, exterior, "landmarks");
    shell.trim.create(root, exterior, "battlements");
    if (objects.length) shell.hall.create(root, interior, "obstacles");
    if (wheels && shell.wheels.pivots.length) {
      const machinery = shell.wheels.create(root, wheels, "mechanisms");
      machinery.setVerticesData("pivot", shell.wheels.pivots, false, 4);
    }
    gate = shell.gate.create(root, interior, "gate");
    // Let opaque rock occlude the expensive animated background fragments.
    const lake = new Scenery();
    lake.face(0, [[-89, -2.18, -89], [-89, -2.18, 89], [89, -2.18, 89], [89, -2.18, -89]]);
    lake.create(root, lava, "lava");
    const ceiling = MeshBuilder.CreateSphere(root.name + "-sky", { diameter: 380, segments: 12 }, scene);
    ceiling.material = sky;
    ceiling.isPickable = false;
    ceiling.parent = root;
    ceiling.freezeWorldMatrix();
    portal = shell.portal.create(root, door, "portal");
    portal.alphaIndex = 0;
    const sparks = shell.sparks.create(root, embers, "sparks");
    sparks.alphaIndex = 1;
    sparks.alwaysSelectAsActiveMesh = true;
  }

  const observer = scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera as ArcRotateCamera | null;
    if (!root || !camera) return;
    const dt = Math.min(scene.getEngine().getDeltaTime() * .001, .1);
    elapsed += dt;
    eruption = Math.max(0, eruption - dt * .71);
    embers.setFloat("eruption", eruption);
    floor.setFloat("eruption", eruption);
    phaseLight += (targetLight - phaseLight) * (1 - Math.exp(-dt * 2.8));
    const focus = camera.getTarget?.() ?? Vector3.ZeroReadOnly;
    // Hide the threshold on the near side of the player. Keep floor guidance
    // even when a reverse angle would put the portal across the entire view.
    const dx = focus.x - camera.globalPosition.x, dz = focus.z - camera.globalPosition.z;
    const depth = ((22.5 - focus.z) * dz - focus.x * dx) / Math.max(.001, Math.hypot(dx, dz));
    const gateView = Math.min(1, Math.max(0, .45 + depth * .51));
    gate?.setEnabled(open && depth > -1.5);
    door.setFloat("gateView", gateView);
    embers.setFloat("gateView", gateView);
    for (const m of materials) {
      m.setVector3("eye", camera.globalPosition).setVector3("focus", focus)
        .setFloat("time", elapsed).setFloat("gate", +open).setFloat("phaseLight", phaseLight);
    }
  });

  return {
    update(room: number, exitOpen: boolean, objects: RaidObstacle[], phase: number) {
      if (disposed) return;
      const key = JSON.stringify([room, objects.map(o => [o.id, o.x, o.z, o.radius, o.type])]);
      if (key !== layout) {
        phaseLight = targetLight = eruption = 0;
        build(room, objects);
        layout = key;
      }
      open = exitOpen;
      const light = phase === 3 ? 1 : phase === 2 ? .6 : phase === 1 ? .21 : 0;
      if (!spire && room === 10 && light !== targetLight) eruption = phase === 1 || phase === 3 ? 1 : 0;
      targetLight = light;
      portal?.setEnabled(open);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onBeforeRenderObservable.remove(observer);
      root?.dispose();
      map?.dispose();
      noise.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
