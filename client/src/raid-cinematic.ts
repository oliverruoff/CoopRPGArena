import { ArcRotateCamera, Color4, Scene, TransformNode, Vector3, type Engine } from "@babylonjs/core";
import { inNaxx, inSpire, raidTitle } from "./raid-campaign";
import { cinematicAudio } from "./raid-cinematic-audio";
import { cinematicEffects } from "./raid-cinematic-fx";
import { sculptRaidEnemy } from "./raid-foes";
import { sculptNaxxEnemy } from "./naxx-foes";
import { sculptSpireEnemy } from "./spire-foes";
import { createRaidTerrain } from "./raid-terrain";
import { createNaxxTerrain } from "./naxx-terrain";
import { settings, mobileGraphics } from "./settings";
import { storyboard, type Shot } from "./raid-storyboard";
import "./raid-cinematic.css";

export { preloadRaidCinematic } from "./raid-cinematic-audio";

const {shots, lines, title, accent} = storyboard;
const radians = Math.PI / 180;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x)**2 * (3 - 2*clamp(x));
const duration = 60;
const sculpt = inSpire ? sculptSpireEnemy : inNaxx ? sculptNaxxEnemy : sculptRaidEnemy;

function overlay(skip: () => void) {
  const film = document.createElement("section");
  film.id = "raid-cinematic";
  film.setAttribute("aria-label", raidTitle + " prologue");
  film.style.setProperty("--fire", accent);
  const mark = inSpire
    ? "M32 2L38 30L32 51L26 30Z M20 13L23 34L32 51L15 34L9 19L16 25Z M44 13L41 34L32 51L49 34L55 19L48 25Z"
    : inNaxx
    ? "M32 4L43 22L37 35H27L21 22Z M27 44L14 30L9 9L22 27L24 36L32 54L40 36L42 27L55 9L50 30L37 44L32 54Z"
    : "M32 3L45 26L39 23L45 42L32 51L19 42L25 23L19 26Z M32 21L26 39L32 45L38 39Z M13 16L18 43L6 31Z M51 16L46 43L58 31Z";
  film.innerHTML = `
    <div class="cinema-fade"></div>
    <div class="cinema-title">
      <div class="cinema-crest"><svg viewBox="0 0 64 58" aria-hidden="true">
        <path fill-rule="evenodd" d="${mark}"/>
      </svg></div>
      <h1>${raidTitle}</h1>
      <div class="cinema-trim"></div>
    </div>
    <div class="cinema-line" lang="en"></div>
    <button id="raid-cinematic-skip" type="button" aria-keyshortcuts="Escape"><kbd>Esc</kbd> Skip</button>`;
  const button = film.querySelector("button")!;
  button.onclick = skip;
  const line = film.querySelector<HTMLElement>(".cinema-line")!;
  const card = film.querySelector<HTMLElement>(".cinema-title")!;
  const fade = film.querySelector<HTMLElement>(".cinema-fade")!;
  document.body.append(film);
  return {
    film,
    frame(t: number, index: number, motion: boolean) {
      const row = lines.find(([start,end]) => t >= start && t <= end);
      if (line.textContent !== (row?.[2] ?? "")) line.textContent = row?.[2] ?? "";
      line.style.opacity = row ? String(smooth((t-row[0])*6)*smooth((row[1]-t)*4)) : "0";
      const shot = shots[index];
      const cut = shot.at, end = shots[index+1]?.at ?? title;
      const dip = Math.max(0, 1-Math.min(t-cut, end-t)/.25);
      const veil = t > title-1 ? .94*smooth(t-title+1)+.06*smooth(t-58)
        : Math.max(1-smooth(t/1.35), (end-cut < 2 ? .14 : .54)*dip*dip);
      fade.style.opacity = String(veil);
      card.style.opacity = String(smooth((t-title+.13)*1.6)*smooth((59.75-t)/1.15));
      if (motion) card.style.transform = `scale(${1+.1*Math.exp(-2.5*Math.max(0,t-title))+.018*(t-title)})`;
    },
  };
}

function stage(scene: Scene, camera: ArcRotateCamera, simple: boolean) {
  const world = inNaxx ? createNaxxTerrain(scene, simple, true) : createRaidTerrain(scene, simple, inSpire, true);
  const fx = cinematicEffects(scene, camera, simple);
  // A clear central aisle allows eye-level dolly shots as well as aerial views.
  const pillars = [-1, 1].flatMap(side => [4, 11, 18].map((z, i) => ({
    id: side + "-" + i, x: (i===1 ? 12 : 9)*side, z, radius: 1.65,
    type: inNaxx ? "pillar" : i % 2 ? "furnace" : "column",
  })));
  function build(shot: Shot) {
    world.update(shot.room, false, pillars, shot.action === "rise" ? 3 : 2);
    fx.setRoom(shot.room);
    return shot.cast.map(([kind, size, x=0, z=0, facing=0, travel=0], i) => {
      const root = new TransformNode("cast-" + i + "-" + kind, scene);
      root.metadata = {raidPhase: 1, cinematic: true};
      root.position.set(x, 0, z);
      sculpt(root, kind, size, false);
      const contact = new TransformNode("footprint", scene);
      fx.contact(contact, size);
      return { root, size, x, z, facing, travel, contact };
    });
  }
  let actors: ReturnType<typeof build> = [], current: Shot | undefined;
  return {
    frame(shot: Shot, t: number, f: number, distance: number, pulse: number) {
      if (shot !== current) {
        if (shot.cast !== current?.cast) {
          for (const actor of actors) {
            actor.root.dispose(false, true);
            actor.contact.dispose();
          }
          actors = build(shot);
        }
        current = shot;
      }
      const {action} = shot;
      const attack = action === "strike" || action === "reveal";
      for (const [i, a] of actors.entries()) {
        const {root, size, x, z, facing, travel, contact} = a;
        const main = i === 0;
        const angle = facing*radians;
        const stride = f*travel;
        root.position.set(x-Math.sin(angle)*stride, 0, z-Math.cos(angle)*stride);
        contact.position.copyFrom(root.position);
        root.rotation.y = angle + .042*Math.sin(1.7*t+i);
        root.rotation.x = .012*Math.sin(2.1*t+i);
        root.metadata.raidPhase = main && f > .35 ? (action === "reveal" ? 3 : 2) : 1;
        if (!main) continue;
        if (attack) {
          const lift = smooth((f-.19)/.43), hit = smooth((f-.64)/.095);
          root.rotation.x += .15*lift - .27*hit + .12*smooth((f-.735)/.23);
        } else if (action === "kneel") {
          root.position.y = -.38*size*smooth((f-.42)/.55);
          root.rotation.x -= .21*smooth((f-.5)/.43);
        } else if (action === "rise") {
          root.position.y = -2.13*size*(1-smooth((f-.13)/.84));
        } else if (action === "flight") {
          root.position.y = .3*size*smooth(f*2) + .086*size*Math.sin(f*9);
          root.rotation.x += .13*Math.sin(f*Math.PI);
        }
      }
      const ritual = action === "ritual";
      fx.frame(t, distance, pulse, ritual ? smooth((f-(inSpire ? .55 : 0)) / (inSpire ? .42 : 1)) : 0,
        ritual || action === "rise" || action === "reveal", actors[0].size*1.17, actors[0].z);
    },
    dispose: world.dispose,
  };
}

export function startRaidCinematic(engine: Engine, audio: AudioContext | null, skip: () => void, lowSpec: boolean) {
  // A virtual scene shares the GL context but never becomes Babylon's default.
  // All cast members are local copies. No live enemy or camera is moved.
  const scene = new Scene(engine, {virtual:true});
  scene.clearColor = new Color4(.015,.009,.025,1);
  scene.skipPointerMovePicking = scene.skipPointerDownPicking = scene.skipPointerUpPicking = true;
  const camera = new ArcRotateCamera("dolly", -Math.PI/2, 1, 15, Vector3.Zero(), scene);
  camera.minZ = .075;
  camera.maxZ = 250;
  const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reel = stage(scene, camera, lowSpec || mobileGraphics || !settings.lighting);
  const sound = cinematicAudio(audio);
  const ui = overlay(skip);
  const loading = performance.now();
  let started = false, index = 0;
  return {
    render() {
      if (!started && ((sound.ready && scene.getFrameId() > 0 && scene.isReady()) || performance.now()-loading > 1400)) {
        started = true;
        sound.start();
      }
      const t = started ? sound.elapsed() : 0;
      if (t >= duration) return false;
      while (shots[index+1] && t >= shots[index+1].at) index++;
      if (ui.film.dataset.shot !== String(index)) ui.film.dataset.shot = String(index);
      const shot = shots[index];
      const f = clamp((t-shot.at)/((shots[index+1]?.at ?? title)-shot.at));
      const u = motion ? .57*f+.43*smooth(f) : .48;
      const mix = (i: number) => (shot.from[i] ?? 0)*(1-u)+(shot.to[i] ?? 0)*u;
      const r = mix(1), dy = mix(2)-mix(3);
      const impact = shot.action === "strike" || shot.action === "reveal";
      const pulse = impact ? Math.exp(-Math.abs(f-.73)*22) : shot.action === "rise" ? Math.sin(f*Math.PI) : 0;
      const tremor = motion && settings.shake ? .004*pulse : 0;
      camera.target.set(mix(5), mix(3), mix(6));
      camera.alpha = mix(0)*radians - Math.PI/2 + tremor*Math.sin(t*56);
      camera.beta = Math.atan2(r,dy) + tremor*Math.cos(t*72);
      camera.radius = Math.hypot(r,dy);
      const aspect = engine.getAspectRatio(camera);
      // The title-safe area occupies 80% of the screen. On phones pull
      // back enough to keep faces and outstretched wings in the frame.
      camera.fov = 2*Math.atan(Math.tan(.5*mix(4)*radians)*1.25*Math.min(1.94,Math.max(1, 1.45/aspect)));
      reel.frame(shot, t, f, camera.radius, pulse);
      scene.render();
      ui.frame(t, index, motion);
      return true;
    },
    dispose() {
      sound.dispose();
      ui.film.remove();
      reel.dispose();
      scene.dispose();
    },
  };
}
