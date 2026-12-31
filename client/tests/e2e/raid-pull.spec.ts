import {expect, test, type APIRequestContext, type Locator, type Page} from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = (process.env.ARENA_TEST_API ?? process.env.ARENA_BACKEND ?? "http://127.0.0.1:8000") + "/debug/raid";
const raids = [
  {name: "Molten Core", id: "", touch: false},
  {name: "Naxxramas", id: "naxx", touch: true},
  {name: "Hollow Spire", id: "spire", touch: false},
];

type Snapshot = {
  raid: {stage: string};
  players: Record<string, {id: string; isBot: boolean; botRole: string; dead: boolean; position: {z: number}}>;
  enemies: Record<string, {alerted: boolean; targetId: string | null; boss: boolean}>;
};

async function enter(page: Page, request: APIRequestContext, raid: typeof raids[number], role: "tank" | "damage") {
  const query = raid.id ? "?raid=" + raid.id : "";
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "/action" + query, {data: {action, payload}});
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ok: true});
  };
  const state = async (): Promise<Snapshot> => (await request.get(api + "/state" + query)).json();
  const press = (control: Locator) => raid.touch ? control.tap() : control.click();
  const pull = page.getByTestId("raid-pull");

  await debug("reset_match");
  await page.goto("/raid?q=low" + (raid.id ? "&raid=" + raid.id : ""));
  await expect(page.locator(".lobbyBrand h1")).toHaveText(raid.name);
  await expect(pull).toBeHidden();
  await press(page.getByTestId("manage-bots"));
  await press(page.getByTestId("bot-role-" + role));
  await press(page.getByTestId("add-warrior"));
  await expect(page.getByLabel("Role for Warrior")).toHaveValue(role);
  await press(page.getByTestId("bots-done"));
  await press(page.getByTestId("class-mage"));
  await press(page.getByTestId("pvp-quick-build"));
  await press(page.getByTestId("ready-button"));
  await skipRaidIntro(page, raid.touch);

  const companion = Object.values((await state()).players).find(p => p.isBot)!;
  expect(companion).toMatchObject({botRole: role, dead: false});
  return {debug, state, pull, press, companion};
}

for (const raid of raids) {
  test.describe(raid.name, () => {
    test.use({
      hasTouch: raid.touch,
      isMobile: raid.touch,
      viewport: raid.touch ? {width: 390, height: 844} : {width: 1366, height: 768},
    });

    test((raid.touch ? "tap" : "click") + " sends the tank into a pack and the boss fight", async ({page, request}) => {
      const {debug, state, pull, press, companion} = await enter(page, request, raid, "tank");
      if (raid.id === "naxx") {
        // The atrium has no hostile pack. Exercise the same controlled pulls as the other raids.
        await expect(pull).toBeHidden();
        await debug("raid_room", {room: 1, stage: "trash"});
      }
      const bar = page.getByTestId("ally-hp-bar");
      await expect(bar).toHaveCount(0);
      await page.keyboard.down("v");
      await page.keyboard.down("v"); // Key repeat must not flicker the meter.
      await page.keyboard.up("v");
      await expect(bar).toHaveAttribute("data-player-id", companion.id);
      for (const stage of ["trash", "boss"]) {
        if (stage === "boss") await debug("raid_room", {room: 1, stage});
        await expect(pull).toHaveId("raidPull");
        await expect(pull).toBeVisible();
        await expect(pull).toBeEnabled();
        await expect(pull).toBeInViewport({ratio: 1});
        const idle = await state();
        expect(idle.raid.stage).toBe(stage);
        expect(Object.values(idle.enemies).some(e => e.alerted)).toBe(false);

        // Only the UI issues the pull. Verify movement and aggro on the real server.
        await press(pull);
        await expect.poll(async () => {
          const s = await state();
          return s.raid.stage === stage && s.players[companion.id].position.z > -19 &&
            Object.values(s.enemies).some(e => e.alerted && e.targetId === companion.id && e.boss === (stage === "boss"));
        }, {timeout: 12_000}).toBe(true);
        await expect(pull).toBeHidden();
      }

      await debug("raid_room", {room: raid.id === "naxx" ? 3 : 1, stage: "gate"});
      await expect(page.getByTestId(raid.id === "naxx" ? "raid-quench" : "raid-advance")).toBeVisible();
      await expect(pull).toBeHidden();
      await debug("raid_room", {room: 1, stage: "trash"});
      await expect(pull).toBeVisible();
      await debug("kill_player", {playerId: companion.id});
      await expect(pull).toBeHidden();
      expect((await state()).players[companion.id].dead).toBe(true);
    });
  });
}

test("a warrior assigned to damage does not enable tank pulls", async ({page, request}) => {
  const {debug, pull} = await enter(page, request, raids[0], "damage");
  await expect(pull).toBeHidden();
  await debug("raid_room", {room: 1, stage: "boss"});
  await expect(page.locator("#bossFrame")).toContainText("Lucifron");
  await expect(pull).toBeHidden();
});
