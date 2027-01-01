import { expect, test } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

type Enemy = { id: string; type: string; name: string; classId?: string; combatRole?: string; boss: boolean };

test("special waves show the horde, targetable hero opponents and both boss health bars", async ({page, request}) => {
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await debug("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("manage-bots").click();
  await page.getByTestId("add-priest").click();
  await page.getByTestId("bots-done").click();
  await page.getByTestId("class-warrior").click();
  await page.getByTestId("role-tank").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  const counter = page.getByTestId("wave-counter");
  await expect(counter).toContainText("Wave 1", {timeout: 16_000});

  async function start(waveNumber: number, special: string) {
    await debug("force_wave_start", {waveNumber});
    const {wave, enemies} = await (await request.get(api + "state")).json();
    expect(wave.special).toBe(special);
    await expect(counter).toHaveAttribute("data-special", special);
    await expect(counter.locator("strong")).toHaveText(wave.name);
    await expect(counter).toContainText(`Wave ${waveNumber} · ${Object.keys(enemies).length} foes`);
    const hint = page.locator(special === "twinBoss" ? "#bossFrame small" : "#waveIntro span");
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText(wave.hint);
    return Object.values<Enemy>(enemies);
  }

  const horde = await start(3, "horde");
  expect(horde.length).toBeGreaterThan(6);
  expect(horde.every(e => e.type === "goblin")).toBe(true);

  for (const [wave, special] of [[6, "mirror"], [9, "challengers"]] as const) {
    const opponents = await start(wave, special);
    expect(opponents).toHaveLength(2);
    expect(opponents.every(e => e.type === "challenger" && e.classId)).toBe(true);
    if (special === "mirror") {
      expect(opponents.map(e => e.classId).sort()).toEqual(["priest", "warrior"]);
      expect(opponents.find(e => e.classId === "warrior")?.combatRole).toBe("tank");
    }
    // A random challenger may open in stealth or shift into animal form.
    await expect.poll(() => page.getByTestId("arena").evaluate((canvas, foes) => {
      const scene = (canvas as HTMLCanvasElement & {scene: Scene}).scene;
      return foes.every(({id, classId, combatRole}) => {
        const model = scene.getTransformNodeByName(id);
        const meta = model?.metadata;
        const tank = classId === "warrior" && combatRole === "tank";
        return meta?.hostile && meta.classId === classId && (meta.rig || meta.beastRig) &&
          model?.getChildMeshes().some(m => m.metadata?.entityId === id && m.getTotalVertices() > 0 &&
            (!tank || (m.isEnabled() && m.isVisible && m.name.endsWith("-shield"))));
      });
    }, opponents)).toBe(true);

    await page.keyboard.press("Tab");
    const target = page.getByTestId("target-frame");
    await expect(target).toHaveAttribute("data-unit", new RegExp("^(" + opponents.map(e => e.id).join("|") + ")$"));
    const selected = await target.getAttribute("data-unit");
    const foe = opponents.find(e => e.id === selected)!;
    await expect(target.locator(".targetSummary")).toHaveText(foe.name);
    await expect(target.locator(".targetPortrait")).toHaveCSS("background-image", new RegExp(foe.classId + "\\.svg"));
    await expect(page.locator(`[data-testid="enemy-hp-bar"][data-enemy-id="${selected}"]`)).toHaveAttribute("data-class-id", foe.classId!);
  }

  const bosses = (await start(15, "twinBoss")).filter(e => e.boss);
  expect(bosses).toHaveLength(2);
  const bars = page.getByTestId("twin-boss");
  await expect(bars).toHaveCount(2);
  for (const boss of bosses) await expect(bars.filter({hasText: boss.name})).toBeVisible();
  await debug("kill_enemy", {enemyId: bosses[0].id});
  await expect(bars).toHaveCount(1);
  await expect(bars).toContainText(bosses[1].name);
  expect(errors).toEqual([]);
});
