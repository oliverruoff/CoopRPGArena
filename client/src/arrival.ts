import { isRaidMode as raid, raidTitle, raidBackdrop, raidFaces } from "./raid-campaign";
// Track completed launch tasks. Weights include setup and rendering, so this
// also works with compressed modules, a warm cache or no Content-Length.
const splash = document.querySelector<HTMLElement>("#arrival")!;
const bar = splash.querySelector<HTMLElement>(".track")!;
const stage = splash.querySelector("span")!;
const retry = splash.querySelector("button")!;

if (raid) {
  splash.querySelector(".arrivalTitle")!.textContent = raidTitle;
  bar.setAttribute("aria-label", "Loading " + raidTitle);
  splash.style.backgroundImage = `radial-gradient(ellipse,#101626aa,#0f0913ec), url("/art/${raidBackdrop}")`;
}
retry.onclick = () => location.reload();
let progress = 0, failed = false;
function advance(points: number, message?: string) {
  if (failed || progress === 100 || !splash.isConnected) return;
  progress += points;
  bar.setAttribute("aria-valuenow", String(progress));
  bar.style.setProperty("--loaded", String(progress / 100));
  splash.querySelector("b")!.textContent = progress + "%";
  if (message) stage.textContent = message;
}

const slow = window.setTimeout(() => {
  stage.textContent = "Still loading… Check your connection.";
  retry.hidden = false;
}, 15000);

function showDisconnect(event: Event) {
  const duplicate = (event as CustomEvent<number>).detail === 4001;
  if (duplicate) window.clearTimeout(slow);
  stage.textContent = duplicate
    ? "This fighter is active in another tab."
    : "Connection lost. Trying again…";
  retry.hidden = false;
}

async function launch() {
  advance(5, "Loading game and artwork…");
  const firstFrame = new Promise<void>(resolve => {
    window.addEventListener("sunfall:frame", () => resolve(), { once: true });
  });
  window.addEventListener("sunfall:engine", () => advance(48, "Building the arena…"), { once: true });
  window.addEventListener("sunfall:disconnected", showDisconnect);
  window.addEventListener("sunfall:connected", () => advance(10, "Preparing your party…"), { once: true });
  // Use the browser image cache shared with the lobby. Missing decorative
  // artwork may fall back to CSS and must never prevent a player rejoining.
  for (const name of raid ? [raidBackdrop, raidFaces] : ["citadel.jpg", "champions.jpg"]) {
    const art = new Image();
    art.src = "/art/" + name;
    art.decode().catch(() => {}).then(() => advance(10));
  }
  await import("./main");
  advance(12, "Connecting to the arena…");
  await firstFrame;
  window.removeEventListener("sunfall:disconnected", showDisconnect);
  window.clearTimeout(slow);
  advance(100 - progress, "Ready");
  splash.style.pointerEvents = "none";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) splash.remove();
  else {
    splash.animate([{opacity:1}, {opacity:0}], {duration:160, delay:110, fill:"forwards"});
    window.setTimeout(() => splash.remove(), 275);
  }
}

launch().catch(error => {
  window.removeEventListener("sunfall:disconnected", showDisconnect);
  failed = true;
  window.clearTimeout(slow);
  console.error(error);
  stage.textContent = "Couldn’t load the game. Check your connection and enable WebGL.";
  retry.hidden = false;
});
