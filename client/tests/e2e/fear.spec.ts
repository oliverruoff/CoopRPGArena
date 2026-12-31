import { expect, test } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const worlds = [
  { name: "Waves", page: "/?q=low", reset: "/debug/action" },
  { name: "Molten Core", page: "/raid?q=low", reset: "/debug/raid/action" },
  { name: "Naxxramas", page: "/raid?raid=naxx&q=low", reset: "/debug/raid/action?raid=naxx" },
  { name: "Hollow Spire", page: "/raid?raid=spire&q=low", reset: "/debug/raid/action?raid=spire" },
  { name: "PvP", page: "/pvp?q=low", reset: "/debug/pvp/action" },
];

test("a Warlock's Fear shows a skull only until the enemy stops fleeing", async ({page, request}) => {
  const action = async (action: string, payload = {}) => {
    const response = await request.post(api + "/debug/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await action("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("class-warlock").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16000});
  const state = await (await request.get(api + "/debug/state")).json();
  const playerId = Object.keys(state.players)[0];
  const caster = state.players[playerId];
  await action("give_xp", {playerId, amount:caster.xpToNextLevel});
  await action("choose_upgrade", {playerId, upgradeId:"learn:warlock_fear"});
  const {x,z} = caster.position;
  const {enemyId} = await action("spawn_enemy", {type:"lancer",position:{x:x+2,z}});
  await action("set_enemy_target", {playerId,targetId:enemyId});
  const spell = page.getByTestId("ability-slot-2");
  await expect(spell).toHaveAttribute("data-ability-id", "warlock_fear");
  await spell.click();
  const skull = page.getByTestId("fear-skull");
  await expect(skull).toBeVisible();
  await expect(skull).toHaveAttribute("data-actor-id",enemyId);
  await expect(skull).toHaveCount(0);
});

for (const world of worlds) {
  test(world.name + " marks Fear on the affected actor and clears it during a plain stun", async ({page, request}) => {
    const pvp = world.name === "PvP";
    const reset = await request.post(api + world.reset, {data: {action: "reset_match"}});
    expect(reset.ok()).toBe(true);
    // Keep the actual server's actors, lobby and camera. Hold Fear across
    // multiple snapshots rather than racing a short spell on a slow GPU.
    let active = true, actor = "";
    await page.routeWebSocket(/\/ws(\/|\?|$)/, socket => {
      const server = socket.connectToServer();
      server.onMessage(raw => {
        const frame = JSON.parse(String(raw));
        if (frame.matchState === "running") {
          const hero = frame.players[frame.you];
          const target = world.name === "Waves" || world.name === "Hollow Spire"
            ? frame.enemies?.[actor] ?? Object.values(frame.enemies ?? {})[0]
            : hero;
          if (target) {
            actor = target.id;
            if (target !== hero) target.position = {...hero.position, x: hero.position.x + 3};
            target.feared = active;
            target.stunRemaining = 2;
          }
        }
        socket.send(JSON.stringify(frame));
      });
    });
    await page.goto(world.page);
    if (pvp) {
      await page.getByTestId("pvp-add-bot").click();
      await page.getByTestId("add-warrior").click();
      await page.getByTestId("bots-done").click();
      await page.getByTestId("pvp-class-mage").click();
      await page.getByTestId("pvp-quick-build").click();
      await page.getByTestId("pvp-ready").click();
    } else {
      await page.getByTestId("class-warrior").click();
      await page.locator(world.page.startsWith("/raid") ? "#pvpQuick" : "#quickBlessings").click();
      await page.getByTestId("ready-button").click();
      if (world.page.startsWith("/raid")) await skipRaidIntro(page);
    }
    const skull = page.getByTestId("fear-skull");
    await expect(skull).toBeVisible({timeout: 20000});
    await expect(skull).toHaveAttribute("data-actor-id", actor);
    const jaw = skull.locator("svg .fearJaw");
    await expect(jaw).toBeVisible();
    await expect.poll(() => jaw.evaluate(el => el.getAnimations().some(a => a.playState === "running"))).toBe(true);
    active = false;
    await expect(skull).toHaveCount(0);
  });
}
