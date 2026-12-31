import { expect, test, type Page } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";

async function equipment(page: Page, id: string, parts: string[]) {
  await expect.poll(() => page.getByTestId("arena").evaluate((canvas: any, {id, parts}) => {
    const root = canvas.scene.getTransformNodeByName(id);
    return parts.every(part => {
      const mesh = root?.getChildMeshes().find((m: any) => m.name.endsWith("-" + part));
      return mesh?.getTotalVertices() > 0 && mesh.material.getActiveTextures().length === 0;
    });
  }, {id, parts})).toBe(true);
}

for (const mode of ["waves", "raid", "pvp"] as const) {
  test(`${mode} role selection changes armor, attack power and gear without losing attributes`, async ({page, request}) => {
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    const url = api + "/debug" + (mode === "waves" ? "" : "/" + mode);
    const hero = mode === "raid" ? "paladin" : "warrior";
    const player = async () => {
      const { players } = await (await request.get(url + "/state")).json();
      return players[Object.keys(players)[0]];
    };
    const button = (id: string) => page.getByTestId(id);
    const choose = (name: string) => button((mode === "pvp" ? "pvp-class-" : "class-") + name);
    const toggle = async (role: string) => {
      await button("role-" + role).click();
      await expect(button("role-" + role)).toHaveAttribute("aria-pressed", "true");
      return player();
    };
    expect((await request.post(url + "/action", {data: {action: "reset_match"}})).ok()).toBe(true);
    await page.goto((mode === "waves" ? "/" : "/" + mode) + "?q=low");
    if (mode === "pvp") await button("team-blue").click();
    await choose(hero).click();
    await expect(button("role-damage")).toHaveAttribute("aria-pressed", "true");
    if (mode === "waves") {
      await equipment(page, "preview-warrior", ["greataxe"]);
      await button("lobby-upgrade-attack_power").click();
      await expect(button("lobby-upgrade-points")).toHaveText("2");
    } else {
      await page.locator('[data-tab="stats"]').click();
      await button("pvp-stat-attack_power").click();
      await expect(page.locator("#pvpPointsUsed")).toHaveText("1");
    }

    const damage = await player();
    const tank = await toggle("tank");
    expect(tank.combatRole).toBe("tank");
    expect(tank.stats.attackPower).toBeLessThan(damage.stats.attackPower);
    expect(tank.stats.attackPower).toBeGreaterThan(tank.baseStats.attackPower);
    expect(tank.stats.armor).toBeGreaterThan(damage.stats.armor);
    const reduction = (100 * tank.stats.armor / (100 + tank.stats.armor)).toFixed(1);
    await expect(button("role-stats")).toContainText(reduction + "%");
    if (mode === "pvp") {
      await expect(button("role-stats")).not.toContainText("threat");
      await expect(page.locator("#pvpBlue")).toContainText("Warrior · Tank");
    } else {
      await expect(button("role-stats")).toContainText("× threat");
      await equipment(page, "preview-" + hero, mode === "waves" ? ["shield", "sword"] : ["sun-shield", "warhammer"]);
    }
    if (mode === "waves") {
      await button("lobby-stats-toggle").click();
      const sheet = page.locator("#lobbyStatsContent");
      await sheet.locator('[data-stat-tooltip="armor"]').hover();
      await expect(button("stat-tooltip")).toContainText("all incoming damage");
      await sheet.locator('[data-stat-tooltip="autoAttackDamage"]').hover();
      await expect(button("stat-tooltip")).toContainText("AP × 0.35");
      await page.locator("#closeLobbyStats").click();
    }
    expect((await toggle("damage")).stats).toEqual(damage.stats);
    if (mode === "raid") {
      await button("pvp-quick-build").click();
      const count = button("molten-roles").locator("button").first();
      await expect(count).toContainText("Tank 0/2");
      await toggle("tank");
      await expect(count).toContainText("Tank 1/2");
      await button("ready-button").click();
      await skipRaidIntro(page);
      await equipment(page, tank.id, ["sun-shield", "warhammer"]);
    } else if (mode === "waves") {
      await page.locator('[data-step="1"]').click();
      await choose("druid").click();
      await expect(button("role-tank")).toBeHidden();
    } else {
      await choose("paladin").click();
      await toggle("tank");
      await button("pvp-quick-build").click();
      await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
      await expect(button("role-tank")).toHaveAttribute("aria-pressed", "true");
    }
    expect(errors).toEqual([]);
  });
}
