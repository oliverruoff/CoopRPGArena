import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { sigil } from "../../src/special-spells";

const api = "http://127.0.0.1:8000/debug";
const data = JSON.parse(readFileSync(new URL("../../../server/app/game_data/abilities.json", import.meta.url), "utf8"));
const tactical = Object.keys(data).filter(id => data[id].effects.some((e: {type: string}) => e.type === "tactical"));

test("each hero has two distinct tactical icons", () => {
  const heroes = new Set(Object.keys(data).map(id => data[id].classId));
  for (const hero of heroes) expect(tactical.filter(id => data[id].classId === hero)).toHaveLength(2);
  const icons = [...Object.keys(data), "druid_return"].map(sigil);
  expect(icons.every(Boolean)).toBe(true);
  expect(new Set(icons).size).toBe(icons.length);
  expect(new Set(tactical.map(sigil)).size).toBe(20);
});

test.describe("touch builds", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: {width: 375, height: 812} });
  test("a six-player party can target every ally in either orientation", async ({page, request}) => {
    const debug = (action: string, payload = {}) => request.post(api + "/action", {data:{action,payload}});
    await debug("reset_match");
    await page.goto("/");
    await page.getByTestId("class-priest").tap();
    await page.locator("#quickBlessings").tap();
    for (const classId of ["hunter","warrior","mage","shaman","paladin"]) await debug("add_bot", {classId});
    await page.getByTestId("ready-button").tap();
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout:14000});
    const group = page.locator("#party .partyFrame");
    await expect(group).toHaveCount(6);
    for (const [width, height] of [[390,844],[844,390],[320,568],[568,320]]) {
      await page.setViewportSize({width,height});
      await expect.poll(() => group.evaluateAll(elements => elements.every(el => {
        const r = el.getBoundingClientRect();
        return r.height >= 38 && !!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }))).toBe(true);
      const last = group.nth(5);
      await last.tap();
      await expect(last).toHaveClass(/selectedTarget/);
      await group.nth(1).tap();
      await expect(group.nth(1)).toHaveClass(/selectedTarget/);
    }
  });
  test("both priest skills trigger shadow form and return to normal before the healing buff ends", async ({page, request}) => {
    const debug = (action: string, payload = {}) => request.post(api + "/action", {data:{action,payload}});
    await debug("reset_match");
    await page.goto("/");
    await page.getByTestId("class-priest").tap();
    await page.locator("#quickBlessings").tap();
    await page.getByTestId("ready-button").tap();
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout:14000});
    const state = await (await request.get(api + "/state")).json();
    const playerId = Object.keys(state.players)[0];
    const {x,z} = state.players[playerId].position;
    await debug("give_xp", {playerId, amount: 6580});
    for (const id of ["priest_vampiric_embrace", "priest_mind_flay"])
      await debug("choose_upgrade", {playerId, upgradeId:"learn:" + id});
    const inShadow = () => page.evaluate(id => {
      const scene = (document.querySelector("#renderCanvas") as any).scene;
      const hero = scene.transformNodes.find((n:any) => n.metadata?.entityId === id && n.metadata.classId === "priest");
      return !!hero?.metadata.umbra && hero.metadata.shadowMaterials?.length > 0;
    }, playerId);
    await page.getByTestId("ability-slot-2").tap();
    await expect.poll(inShadow).toBe(true);
    await expect.poll(inShadow).toBe(false);
    await expect(page.locator('#selfEffects [data-ability-id="priest_vampiric_embrace"]')).toBeVisible();
    await debug("spawn_enemy", {type:"brute", position:{x:x-4, z}});
    await page.getByTestId("ability-slot-3").tap();
    await expect.poll(inShadow).toBe(true);
    await expect.poll(inShadow).toBe(false);
  });
  test("all tactical choices are reachable from the PvP spell list", async ({page, request}) => {
    await request.post(api + "/pvp/action", {data: {action:"reset_match"}});
    await page.goto("/pvp");
    await page.getByTestId("team-blue").tap();
    for (const hero of new Set(tactical.map(id => data[id].classId))) {
      await page.getByTestId("pvp-class-" + hero).tap();
      for (const id of tactical.filter(id => data[id].classId === hero)) {
        const button = page.getByTestId("pvp-spell-" + id);
        await button.tap();
        await expect(button).toContainText("✓");
        await expect(button.locator(".spellMini")).toBeVisible();
      }
    }
  });

  test("all sixteen mage skills stay tappable in portrait and landscape", async ({page, request}) => {
    const debug = (action: string, payload = {}) => request.post(api + "/action", {data:{action,payload}});
    await debug("reset_match");
    await page.goto("/");
    await page.getByTestId("class-mage").tap();
    await page.locator("#quickBlessings").tap();
    await page.getByTestId("ready-button").tap();
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout:14000});
    const state = await (await request.get(api + "/state")).json();
    const playerId = Object.keys(state.players)[0];
    const spells = Object.keys(data).filter(id => id.startsWith("mage_") && data[id].learnable !== false &&
      !["mage_frost_shield", "mage_polymorph", "mage_mirror_image"].includes(id));
    await debug("give_xp", {playerId, amount:100000});
    for (const id of [...spells.slice(0, 9), "mage_polymorph", "mage_mirror_image", ...spells.slice(9), "mage_frost_shield"])
      await debug("choose_upgrade", {playerId, upgradeId:"learn:" + id});
    const bar = page.locator('#action button[data-ability-id]:not([data-ability-id=""])');
    await expect(bar).toHaveCount(16);
    for (const [width, height] of [[375,812], [812,375], [320,568], [568,320]]) {
      await page.setViewportSize({width,height});
      await expect.poll(() => bar.evaluateAll(buttons => buttons.filter(btn => {
        const r = btn.getBoundingClientRect();
        const top = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight ||
          r.width < 39 || !top || !btn.contains(top);
      }).map(b => b.getAttribute("data-ability-id")))).toEqual([]);
    }
    const mirror = page.getByTestId("ability-slot-x");
    await expect(mirror).toHaveAttribute("data-ability-id", "mage_mirror_image");
    await mirror.tap();
    await expect(mirror).toHaveAttribute("data-summoned", "2");
    const shield = page.getByTestId("ability-slot-n");
    await expect(shield).toHaveAttribute("data-ability-id", "mage_frost_shield");
    await expect(shield).not.toHaveClass(/onCooldown/);
    await shield.tap();
    await expect(page.getByTestId("shield-amount")).toBeVisible();
  });
});
