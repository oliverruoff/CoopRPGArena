import { expect, test } from "@playwright/test";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";

for (const touch of [false, true]) {
  test.describe(touch ? "touch landscape" : "desktop", () => {
    test.use(touch ? {isMobile:true, hasTouch:true, viewport:{width:844, height:390}} : {});
    test("melee and ranged enemies animate direct hits between spells", async ({page, request}) => {
      const errors: string[] = [];
      page.on("pageerror", e => errors.push(e.message));
      const debug = async (action: string, payload = {}) =>
        (await request.post(api + "/action", {data: {action, payload}})).json();
      await debug("reset_match");
      await page.goto(touch ? "/?q=low" : "/");
      await page.getByTestId("class-mage").click();
      await page.locator("#quickBlessings").click();
      await page.getByTestId("ready-button").click();
      await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 20000});
      const state = await (await request.get(api + "/state")).json();
      const playerId = Object.keys(state.players)[0];
      await debug("set_player_hp", {playerId, hp:1000});
      const {x,z} = state.players[playerId].position;
      const ids = await Promise.all(["brute","sorcerer"].map(async (type,i) =>
        (await debug("spawn_enemy", {type, position:{x:x + (i ? 5 : 1), z}})).enemyId));
      // Observe frames, not just the event queue. A spell's regular pitch
      // animation must not satisfy the sideways auto-attack swing check.
      await page.locator("#renderCanvas").evaluate((el, enemies) => {
        const canvas = el as any;
        canvas.swings = {};
        canvas.scene.onAfterRenderObservable.add(() => {
          for (const id of enemies) {
            const node = canvas.scene.getTransformNodeByName(id);
            if (node && Math.abs(node.rotation.z) > .04) canvas.swings[id] = true;
          }
        });
      }, ids);
      await expect.poll(() => page.locator("#renderCanvas").evaluate(el =>
        Object.keys((el as any).swings).length), {timeout: 12000}).toBe(2);
      const {events} = await (await request.get(api + "/state")).json();
      for (const [i, sourceId] of ids.entries()) {
        expect(events).toContainEqual(expect.objectContaining({
          type:"auto_attack", sourceId, targetId:playerId, kind:i ? "bolt" : "melee",
        }));
        expect(events).toContainEqual(expect.objectContaining({
          type:"damage", sourceId, targetId:playerId, abilityId:"auto_attack",
        }));
      }
      expect(errors).toEqual([]);
    });
  });
}
