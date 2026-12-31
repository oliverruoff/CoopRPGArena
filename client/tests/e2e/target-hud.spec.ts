import { expect, test } from "@playwright/test";
import { numberKind, remainingTime } from "../../src/target-hud";

test("combat feedback distinguishes melee, abilities, incoming damage and heals", () => {
  const hit = {sourceId:"me", targetId:"foe", abilityId:"auto_attack", amount:42};
  expect(numberKind(hit, false, "me")).toBe("attack");
  expect(numberKind({...hit, abilityId:"warrior_strike"}, false, "me")).toBe("ability");
  expect(numberKind(hit, false, "foe")).toBe("incoming");
  expect(numberKind(hit, true, "me")).toBe("healing");
  expect(numberKind(hit, true, "foe")).toBe("healing");
  expect(numberKind(hit, true, "third")).toBeNull();
  expect(numberKind(hit, false, "third")).toBeNull();
  expect(numberKind({...hit, abilityId:"deathknight_army_of_the_dead"}, false, "me")).toBe("ability");
  expect(numberKind({targetId:"me"}, false, "me")).toBe("incoming");
  expect([123,60,21,3.54,.1].map(remainingTime)).toEqual(["2:03","1:00","21","3.5","0.1"]);
});

test("portrait stays fixed, timed icons reveal color and combat numbers rise", async ({page,request}) => {
  test.setTimeout(60_000);
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  const debug = async (action: string, payload = {}) =>
    (await request.post(api + "action", {data:{action,payload}})).json();
  await debug("reset_match");
  await page.goto("/");
  await page.getByTestId("class-priest").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const playerId = Object.keys((await (await request.get(api + "state")).json()).players)[0];
  const target = page.getByTestId("target-frame");
  const size = () => target.evaluate(el => [el.clientWidth, el.clientHeight]);
  await debug("give_xp",{playerId,amount:900});
  for (const spell of ["renew", "shadow_word_pain"])
    await debug("choose_upgrade",{playerId,upgradeId:"learn:priest_" + spell});
  await debug("set_player_hp",{playerId,hp:85});
  await debug("set_ally_target",{playerId,targetId:playerId});
  await expect(target.locator(".targetPortrait")).toHaveCSS("background-image",/priest.svg/);
  const initial = await size();
  await debug("cast_ability",{playerId,slot:2});
  const buff = target.locator(".effectIcon--buff");
  await expect(buff).toBeVisible();
  expect(await size()).toEqual(initial);
  await expect(page.locator("#party .self .portraitNumber[data-kind=healing]").first()).toHaveCSS("color","rgb(83, 255, 128)");
  const {enemyId} = await debug("spawn_enemy",{type:"brute",position:{x:4,z:0}});
  await debug("set_enemy_target",{playerId,targetId:enemyId});
  await expect(target.locator(".targetPortrait")).toHaveCSS("background-image",/foes.webp/);
  await debug("cast_ability",{playerId,slot:3});
  const debuff = target.locator(".effectIcon--debuff");
  await expect(debuff).toBeVisible();
  expect(await size()).toEqual(initial);
  await expect(debuff.locator(".effectTimer")).not.toBeEmpty();
  const overlay = page.getByTestId("ability-slot-3").locator(".cooldownOverlay");
  await expect(overlay).toHaveCSS("mask-image",/conic-gradient/);
  for (const element of [debuff, overlay]) {
    const progress = () => element.evaluate(el => parseFloat((el as HTMLElement).style.getPropertyValue("--elapsed")));
    const start = await progress();
    await expect.poll(progress).toBeGreaterThan(start);
  }
  const numbers = page.locator("#overhead .floatingNumber");
  await expect(numbers.and(page.locator("[data-kind=ability]")).first()).toHaveCSS("color","rgb(255, 223, 50)");
  await expect(page.locator("#party .self .portraitNumber[data-kind=incoming]").first()).toHaveCSS("color","rgb(255, 73, 73)");
  // An old hit may already be fading by the time the incoming hit appears.
  // Sample a full-opacity number with enough lifetime for the motion check.
  const attack = numbers.and(page.locator("[data-kind=attack]")).last();
  await expect(attack).toHaveCSS("color","rgb(255, 255, 255)");
  await expect(attack).toHaveCSS("opacity", "1");
  const deltaY = await attack.evaluate(async el => {
    const before = el.getBoundingClientRect().y;
    await new Promise(resolve => setTimeout(resolve,150));
    return el.isConnected ? el.getBoundingClientRect().y - before : 0;
  });
  expect(deltaY).toBeLessThan(0);
});
