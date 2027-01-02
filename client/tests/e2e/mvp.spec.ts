import { expect, test } from "@playwright/test";

async function startMage(page: import("@playwright/test").Page) {
  await page.goto("/");
  await expect(page.locator("#lobby")).toBeVisible();
  await page.locator('[data-class="mage"]').evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.locator("#classPreviewInfo")).toContainText("Mage");
  await expect(page.locator("#classPreviewInfo")).toContainText("burns enemies over time");
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-lobby-upgrade="max_health"]').evaluate((button: HTMLButtonElement) => button.click());
    await expect.poll(() => page.locator("#lobbyUpgradePoints").textContent()).toBe(String(2 - i));
  }
  await page.evaluate(() => document.querySelector("#ready")!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await expect(page.locator("#wave")).toContainText("Wave 1", { timeout: 14000 });
}

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "reset_match", payload: {} } });
});

test("action slots show and explain insufficient resources until they recover", async ({ page, request }) => {
  await startMage(page);
  const snapshot = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(snapshot.players).find((player) => player.classId === "mage").id;
  await request.post("http://127.0.0.1:8000/debug/action", {
    data: { action: "set_player_resource", payload: { playerId, resource: 0 } },
  });

  const slot = page.getByTestId("ability-slot-1");
  await expect(slot).toHaveClass(/insufficientResource/);
  await expect(slot).toHaveAttribute("title", /\d+(?:\.\d)? more Mana required/);
  await slot.click();
  await expect(page.getByTestId("ability-tooltip")).toBeVisible();
  await expect(page.getByTestId("ability-tooltip")).toContainText(/Unavailable: \d+(?:\.\d)? more Mana required/);

  await request.post("http://127.0.0.1:8000/debug/action", {
    data: { action: "set_player_resource", payload: { playerId, resource: snapshot.players[playerId].maxResource } },
  });
  await expect(slot).not.toHaveClass(/insufficientResource/);
  await expect(slot).toHaveAttribute("title", "");
});

test("co-op Frost Nova spikes disappear when a frozen enemy dies", async ({page, request}) => {
  const api = "http://127.0.0.1:8000/debug";
  const debug = async (action: string, payload: object) =>
    (await request.post(api + "/action", {data: {action, payload}})).json();
  await startMage(page);
  const state = await (await request.get(api + "/state")).json();
  const playerId = Object.keys(state.players)[0];
  const mage = state.players[playerId];
  expect(mage.maxResource).toBe(180);
  await debug("give_xp", {playerId, amount: mage.xpToNextLevel});
  await debug("choose_upgrade", {playerId, upgradeId: "learn:mage_frost_nova"});
  const {x, z} = mage.position;
  const {enemyId} = await debug("spawn_enemy", {type: "brute", position: {x: x + 1, z}});
  await debug("cast_ability", {playerId, slot: 2});
  const hasIce = () => page.evaluate(id => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return !!scene.getMeshByName(id + "-mage_frost_nova-ice-spikes")?.isEnabled();
  }, enemyId);
  await expect.poll(hasIce).toBe(true);
  const frozen = page.locator(`[data-enemy-id="${enemyId}"].frozenEnemy`);
  await expect(frozen).toContainText("FROZEN");
  // The brute is already in reach and can swing without moving.
  await expect.poll(async () => {
    const after = await (await request.get(api + "/state")).json();
    return after.players[playerId].hp < after.players[playerId].maxHealth &&
      after.enemies[enemyId]?.activeEffects?.some((e: any) => e.abilityId === "mage_frost_nova");
  }).toBe(true);
  await debug("kill_enemy", {enemyId});
  await expect.poll(hasIce).toBe(false);
});

test("enemy spells show a purple overhead cast bar without requiring a target", async ({ page, request }) => {
  test.setTimeout(90_000);
  await startMage(page);
  const before = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.keys(before.players)[0];
  await request.post("http://127.0.0.1:8000/debug/action", {
    data: { action: "set_player_hp", payload: { playerId, hp: 10_000 } },
  });
  const forceWave = await request.post("http://127.0.0.1:8000/debug/action", {
    data: { action: "force_wave_start", payload: { waveNumber: 5 } },
  });
  expect(forceWave.ok()).toBe(true);
  await expect.poll(async () => {
    const response = await request.get("http://127.0.0.1:8000/debug/state");
    return (await response.json()).wave.number;
  }).toBe(5);
  await expect.poll(async () => {
    const response = await request.get("http://127.0.0.1:8000/debug/state");
    const current = await response.json();
    return Object.values<any>(current.enemies).some((enemy) => enemy.casting);
  }, { timeout: 16_000 }).toBe(true);

  const castBar = page.locator('[data-testid="enemy-cast-bar"]:visible').first();
  await expect(castBar).toBeVisible({ timeout: 10_000 });
  const castText = await castBar.textContent();
  expect(castText).toMatch(/Tidal Cross|Maelstrom|Spellbolt|Cleave/);
  await expect(page.locator("#bossFrame")).toContainText("Phase");
  await expect.poll(() => page.evaluate(() => {
    const scene = (document.querySelector("canvas") as any).scene;
    return scene.meshes.some((mesh: any) => mesh.name.endsWith("-warning") && mesh.material.isReady(mesh));
  }), {timeout: 10000}).toBe(true);
  const castFillRule = await page.evaluate(() => {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          if (rule instanceof CSSStyleRule && rule.selectorText === ".enemyCastFill") return rule.cssText;
        }
      } catch {
        // Ignore cross-origin stylesheets; the game stylesheet is same-origin.
      }
    }
    return "";
  });
  expect(castFillRule).toMatch(/#a855f7|rgb\(168, 85, 247\)/i);
});

test("lobby live stats update when blessings are chosen", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("class-mage").click();
  await expect(page.getByTestId("lobby-stats-toggle")).toBeEnabled();
  await page.getByTestId("lobby-stats-toggle").click();
  const drawer = page.getByTestId("lobby-stats-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("Spell Power");
  await expect(drawer).toContainText("0/3");
  await page.getByTestId("lobby-upgrade-max_health").click();
  await expect(drawer).toContainText("1/3");
  await expect(drawer).toContainText("(+12%)");
  await expect(drawer).toContainText("Max Health +12%");
});

test("lobby ability cooldown follows live cooldown reduction", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("class-mage").click();
  const preview = page.getByTestId("class-preview-info");
  const polymorph = preview.locator(".classAbility").filter({hasText:"Polymorph"});
  await expect(polymorph).toContainText("22.0s CD");
  await page.getByTestId("lobby-upgrade-cooldown_reduction").click();
  await expect(polymorph).toContainText("20.9s CD");
});

test("lobby canvas renders sharply at device pixel resolution", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  try {
    await page.goto("/");
    await expect(page.getByTestId("lobby")).toBeVisible();
    const dimensions = await page.getByTestId("arena").evaluate((canvas: HTMLCanvasElement) => ({
      bufferWidth: canvas.width,
      bufferHeight: canvas.height,
      cssWidth: canvas.getBoundingClientRect().width,
      cssHeight: canvas.getBoundingClientRect().height,
    }));
    expect(dimensions.bufferWidth).toBe(dimensions.cssWidth * 2);
    expect(dimensions.bufferHeight).toBe(dimensions.cssHeight * 2);
    const filters = await page.evaluate(() => ({
      canvas: getComputedStyle(document.querySelector<HTMLCanvasElement>("#renderCanvas")!).filter,
      lobbyBackdrop: getComputedStyle(document.querySelector<HTMLElement>("#lobby")!).backdropFilter,
      classInfoBackdrop: getComputedStyle(document.querySelector<HTMLElement>("#classPreviewInfo")!).backdropFilter,
    }));
    expect(filters).toEqual({ canvas: "none", lobbyBackdrop: "none", classInfoBackdrop: "none" });
    await page.getByTestId("class-mage").click();
    await expect(page.getByTestId("class-preview-info")).toContainText("Mage");
    await expect.poll(() => page.getByTestId("arena").evaluate((canvas: HTMLCanvasElement) => {
      const scene = (canvas as any).scene;
      const preview = scene.getTransformNodeByName("preview-mage");
      return {
        mageEnabled: !!preview?.isEnabled(),
        backdrop: getComputedStyle(document.querySelector("#app")!).backgroundImage.includes("citadel.jpg"),
        portrait: getComputedStyle(document.querySelector("[data-class=mage] .classPortrait")!).backgroundImage.includes("mage.svg"),
        lightScene: scene.getActiveMeshes().length < 85,
        combatHidden: !scene.getMeshByName("arena-floor").isEnabled()
      };
    })).toEqual({ mageEnabled: true, backdrop: true, portrait: true, lightScene: true, combatHidden: true });
  } finally {
    await context.close();
  }
});

test("every class preview has a detailed, recognisable shared model", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await expect(page.getByTestId("lobby")).toBeVisible({ timeout: 15_000 });

  const signatures: Record<string, string[]> = {
    warrior: ["forge-visor", "greataxe"],
    hunter: ["bow", "bow-string", "quiver", "cloak-pin"],
    priest: ["oracle-mask", "oracle-robe", "book", "censer"],
    mage: ["grave-hood", "grave-robe", "staff-gem", "spellbook"],
    rogue: ["night-hood", "glaive--1", "glaive-1"],
    druid: ["antler-tip--1", "antler-tip-1", "leaf-crown", "moon-sickle"],
    shaman: ["storm-helm", "storm-robe", "shaman-focus", "tide-guard"],
    paladin: ["vigil-hood", "vestments", "mace-head", "sunforge-core"],
  };

  for (const [classId, expectedParts] of Object.entries(signatures)) {
    await page.locator('#prepare [data-step="1"]').click();
    await page.getByTestId(`class-${classId}`).click();
    // The warrior is also the free preview. Wait for the accepted selection
    // before going back to pick another class, even when the mesh already exists.
    await expect(page.locator("#prepare")).toHaveAttribute("data-current", "2");
    await expect.poll(() => page.evaluate((classId) => {
      const scene = (document.querySelector("#renderCanvas") as any).scene;
      return scene.getTransformNodeByName(`preview-${classId}`)?.metadata?.classId;
    }, classId)).toBe(classId);
    const model = await page.evaluate(({ classId, expectedParts }) => {
      const scene = (document.querySelector("#renderCanvas") as any).scene;
      const root = scene.getTransformNodeByName(`preview-${classId}`);
      const meshes = root.getChildMeshes();
      const names = meshes.map((mesh: { name: string }) => mesh.name);
      const torso = meshes.find((mesh: { name: string }) => mesh.name.endsWith("-body"));
      const normals = torso?.getVerticesData("normal") ?? [];
      const rig = root.metadata.rig;
      return {
        source: root.metadata?.modelSource,
        curved: new Set(Array.from(normals, (v) => Math.round(Number(v) * 10))).size > 10,
        elbows: rig.arms.filter((a: any) => a.elbow.parent === a.arm).length,
        knees: rig.legs.filter((l: any) => l.knee.parent === l.leg).length,
        missing: expectedParts.filter((part) => !names.some((name: string) => name.endsWith(`-${part}`))),
      };
    }, { classId, expectedParts });
    expect(model, `${classId} model signature`).toEqual({
      source: "shared-class-model", curved: true, elbows: 2, knees: 2, missing: [],
    });
  }
});

test("pinching zooms out and spreading returns to the closest co-op view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startMage(page);
  const arena = page.getByTestId("arena");
  const radius = () => arena.evaluate(el => (el as any).scene.activeCamera.radius as number);
  const pinch = (from: number, to: number) => arena.evaluate((el, [from, to]) => {
    const finger = (type: string, pointerId: number, x: number) => el.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerType: "touch", pointerId, clientX: x, clientY: 270 })
    );
    finger("pointerdown", 321, 101);
    finger("pointerdown", 322, from);
    finger("pointermove", 322, to);
    finger("pointerup", 321, 101);
    finger("pointerup", 322, to);
  }, [from, to]);
  const initial = await radius();
  expect(initial).toBeCloseTo(44 * .54, 2);
  await pinch(345, 245);
  await expect.poll(radius).toBeGreaterThan(initial * 1.4);
  await pinch(215, 345);
  await expect.poll(radius).toBeCloseTo(initial, 2);
});

test("mobile lobby keeps class description, blessings, and actions separate", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByTestId("class-mage").click();
  await expect(page.getByTestId("class-preview-info")).toContainText("Mage");
  const layout = await page.evaluate(() => {
    const rect = (selector: string) => {
      const bounds = document.querySelector<HTMLElement>(selector)!.getBoundingClientRect();
      return { top: bounds.top, bottom: bounds.bottom };
    };
    return {
      description: rect("#classPreviewInfo .classInfoHeader"),
      blessings: rect("#lobbyUpgrades"),
      actions: rect(".lobbyActions"),
    };
  });
  expect(layout.description.bottom).toBeLessThanOrEqual(layout.blessings.top);
  expect(layout.blessings.bottom).toBeLessThanOrEqual(layout.actions.top);
});

test("mobile lobby stats can be toggled and reflect blessing choices", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByTestId("class-mage").click();

  const toggle = page.getByTestId("lobby-stats-toggle");
  const drawer = page.getByTestId("lobby-stats-drawer");
  await expect(toggle).toBeVisible();
  await expect(toggle).toContainText("Live Stats");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("Build progress");
  await expect(drawer).toContainText("0/3");

  await page.getByRole("button", { name: "Close live stats" }).click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(drawer).toBeHidden();

  await page.getByTestId("lobby-upgrade-max_health").click();
  await toggle.click();
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("1/3");
  await expect(drawer).toContainText("(+12%)");
  await expect(drawer).toContainText("Max Health +12%");
});

test("lobby waits for every player to select a class and ready", async ({ browser }) => {
  const contextOne = await browser.newContext();
  const contextTwo = await browser.newContext();
  const playerOne = await contextOne.newPage();
  const playerTwo = await contextTwo.newPage();
  try {
    await playerOne.goto("/");
    await playerTwo.goto("/");
    await expect(playerOne.getByTestId("ready-button")).toBeDisabled();
    await expect(playerTwo.getByTestId("ready-button")).toBeDisabled();
    await expect(playerOne.getByTestId("class-mage")).not.toHaveClass(/selectedClass/);

    await playerTwo.getByTestId("class-warrior").click();
    for (let i = 0; i < 3; i++) {
      await playerTwo.getByTestId("lobby-upgrade-max_health").click();
    }
    await expect(playerTwo.getByTestId("ready-button")).toBeEnabled();
    await playerTwo.getByTestId("ready-button").click();
    await playerTwo.waitForTimeout(3500);
    await expect(playerTwo.getByTestId("lobby")).toBeVisible();
    await expect(playerTwo.getByTestId("countdown")).toBeEmpty();

    await playerOne.getByTestId("class-mage").click();
    for (let i = 0; i < 3; i++) {
      await playerOne.getByTestId("lobby-upgrade-max_health").click();
    }
    await expect(playerOne.getByTestId("ready-button")).toBeEnabled();
    await playerOne.getByTestId("ready-button").click();
    await expect(playerOne.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 7000 });
  } finally {
    await Promise.allSettled([contextOne.close(), contextTwo.close()]);
  }
});

test("single player can start, move, target, level, and reach the boss wave", async ({ page, request }) => {
  await startMage(page);
  await expect(page.getByTestId("hp-label")).toContainText("HP");
  await expect(page.getByTestId("resource-label")).toContainText("Mana");
  await expect(page.getByTestId("xp-bar")).toBeAttached();
  await expect(page.getByTestId("auto-attack-bar")).toBeAttached();
  await expect(page.getByTestId("stats-panel")).toContainText("Spell Power");
  const before = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" })));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" })));
  const afterMove = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(afterMove.players).find((p) => p.classId === "mage").id;
  expect(afterMove.players[playerId].position.z).toBeGreaterThan(before.players[playerId].position.z);

  const playerPosition = afterMove.players[playerId].position;
  // The hero stands still through the cast, tooltips and upgrade menu.
  // Keep the nearby brute from ending the run while we inspect the UI.
  await request.post("http://127.0.0.1:8000/debug/action", {
    data: { action: "spawn_pickup", payload: { kind: "aegis", x: playerPosition.x, z: playerPosition.z } }
  });
  const spawn = await (await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "spawn_enemy", payload: { type: "brute", position: { x: playerPosition.x + 0.75, z: playerPosition.z } } } })).json();
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "set_enemy_target", payload: { playerId, targetId: spawn.enemyId } } });
  await expect(page.getByTestId("target-frame")).toContainText("Brute");
  await page.getByTestId("ability-slot-1").hover();
  await expect(page.getByTestId("ability-tooltip")).toContainText("Cost:");
  await expect(page.getByTestId("ability-tooltip")).toContainText("Cooldown: 0.0s");
  await expect(page.getByTestId("ability-tooltip")).toContainText("burns");
  await page.getByTestId("ability-slot-1").click();
  await expect(page.getByTestId("cast-bar")).toBeVisible();
  await page.waitForTimeout(1650);
  await expect(page.getByTestId("floating-damage").first()).toBeVisible();
  await expect(page.getByTestId("enemy-hp-bar").first()).toBeVisible();
  const targetEffect = page.getByTestId("target-frame").getByTestId("effect-icon").first();
  await expect(targetEffect).toBeVisible();
  await expect(targetEffect.locator(".effectTimer")).not.toBeEmpty();
  await targetEffect.hover();
  await expect(page.getByTestId("effect-tooltip")).toContainText("Firebolt");
  await expect(page.getByTestId("effect-tooltip")).toContainText("Debuff");
  const damaged = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(damaged.enemies[spawn.enemyId].hp).toBeLessThan(damaged.enemies[spawn.enemyId].maxHealth);

  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "give_xp", payload: { playerId, amount: 120 } } });
  await expect(page.getByTestId("level-up-panel")).toBeHidden();
  await expect(page.locator("#learnLater")).toHaveText("");
  await page.getByRole("button", { name: "Spend upgrade" }).click();
  await expect(page.getByTestId("level-up-panel")).toBeVisible();
  await expect(page.getByTestId("player-level")).toContainText("Level 2");
  // Auto attacks may finish the brute while the upgrade menu opens.
  await expect.poll(async () => {
    const current = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
    const displayed = await page.getByTestId("xp-bar").evaluate(bar => parseFloat((bar as HTMLElement).style.getPropertyValue("--progress")));
    return displayed - current.players[playerId].xp / 180 * 100;
  }).toBeCloseTo(0, 1);
  const beforeUpgrade = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  await expect(page.getByTestId("level-up-panel")).not.toContainText("Move Speed");
  const chosenUpgradeText = await page.getByTestId("level-up-panel").getByRole("button").first().innerText();
  await page.getByTestId("level-up-panel").getByRole("button").first().click();
  await expect(page.getByTestId("level-up-panel")).toBeHidden();
  const afterUpgrade = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  if (chosenUpgradeText.includes("Health")) expect(afterUpgrade.players[playerId].stats.maxHealth).toBeGreaterThan(beforeUpgrade.players[playerId].stats.maxHealth);
  else if (chosenUpgradeText.includes("Max Resource")) expect(afterUpgrade.players[playerId].stats.maxResource).toBeGreaterThan(beforeUpgrade.players[playerId].stats.maxResource);
  else if (chosenUpgradeText.includes("Attack Power")) expect(afterUpgrade.players[playerId].stats.attackPower).toBeGreaterThan(beforeUpgrade.players[playerId].stats.attackPower);
  else if (chosenUpgradeText.includes("Spell Power")) expect(afterUpgrade.players[playerId].stats.spellPower).toBeGreaterThan(beforeUpgrade.players[playerId].stats.spellPower);
  else if (chosenUpgradeText.includes("Crit")) expect(afterUpgrade.players[playerId].stats.critChance).toBeGreaterThan(beforeUpgrade.players[playerId].stats.critChance);
  else if (chosenUpgradeText.includes("Resource Costs")) expect(afterUpgrade.players[playerId].stats.resourceCostMultiplier).toBeLessThan(beforeUpgrade.players[playerId].stats.resourceCostMultiplier);
  else if (chosenUpgradeText.includes("Armor")) expect(afterUpgrade.players[playerId].stats.armor).toBeGreaterThan(beforeUpgrade.players[playerId].stats.armor);
  else expect(afterUpgrade.players[playerId].stats.resourceRegen).toBeGreaterThan(beforeUpgrade.players[playerId].stats.resourceRegen);

  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "force_wave_start", payload: { waveNumber: 10 } } });
  const bossState = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const bossId = Object.values<any>(bossState.enemies).find((enemy) => enemy.boss).id;
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "kill_enemy", payload: { enemyId: bossId } } });
  const afterBoss = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(afterBoss.enemies[bossId]).toBeUndefined();
  expect(afterBoss.matchState).toBe("running");
});

test("priest can heal ally and create threat", async ({ browser, request }) => {
  const priest = await browser.newPage();
  const warrior = await browser.newPage();
  await priest.goto("/");
  await warrior.goto("/");
  await priest.getByTestId("class-priest").click();
  for (let i = 0; i < 3; i++) {
    await priest.getByTestId("lobby-upgrade-max_health").click();
  }
  await warrior.getByTestId("class-warrior").click();
  for (let i = 0; i < 3; i++) {
    await warrior.getByTestId("lobby-upgrade-max_health").click();
  }
  await priest.getByTestId("ready-button").click();
  await warrior.getByTestId("ready-button").click();
  await expect(priest.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 7000 });
  const state = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const priestId = Object.values<any>(state.players).find((p) => p.classId === "priest").id;
  const warriorId = Object.values<any>(state.players).find((p) => p.classId === "warrior").id;
  // Sentries face the center. Either socket can get the spawn on the left.
  const priestX = state.players[priestId].position.x;
  const {enemyId} = await (await request.post("http://127.0.0.1:8000/debug/action", {
    data: {action:"spawn_enemy", payload:{type:"goblin", position:{x:priestX + Math.sign(priestX) * 2,z:0}}}
  })).json();
  await expect.poll(async () => (await (await request.get("http://127.0.0.1:8000/debug/state")).json()).enemies[enemyId]?.targetId).toBe(priestId);
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "set_player_hp", payload: { playerId: warriorId, hp: 40 } } });
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "set_ally_target", payload: { playerId: priestId, targetId: warriorId } } });
  await priest.waitForTimeout(200);
  await priest.getByTestId("ability-slot-1").click();
  await expect(priest.getByTestId("cast-bar")).toBeVisible();
  await priest.waitForTimeout(1650);
  await expect(priest.getByTestId("floating-heal").first()).toBeVisible();
  const after = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(after.players[warriorId].hp).toBeGreaterThan(40);
  expect(after.enemies[enemyId].threat[priestId]).toBeGreaterThan(0);
  await priest.close();
  await warrior.close();
});

test("rogue can backstep and vanish from enemies", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("lobby")).toBeVisible();
  await page.getByTestId("class-rogue").click();
  await expect(page.getByTestId("class-preview-info")).toContainText("Rogue");
  await expect(page.getByTestId("class-preview-info")).toContainText("Backstep");
  await expect(page.getByTestId("class-preview-info")).toContainText("Vanish");
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("lobby-upgrade-max_health").click();
  }
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 14000 });

  const started = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(started.players).find((p) => p.classId === "rogue").id;
  const origin = started.players[playerId].position;
  const candidates = [{ x: origin.x + 4, z: origin.z }, { x: origin.x - 4, z: origin.z }, { x: origin.x, z: origin.z + 4 }, { x: origin.x, z: origin.z - 4 }];
  const clearPosition = candidates.find((candidate) => !started.mapObjects.some((object: any) => {
    const dx = candidate.x - origin.x;
    const dz = candidate.z - origin.z;
    const t = Math.max(0, Math.min(1, ((object.x - origin.x) * dx + (object.z - origin.z) * dz) / (dx * dx + dz * dz)));
    return object.blocksSight && Math.hypot(object.x - (origin.x + dx * t), object.z - (origin.z + dz * t)) < (object.radius || 1) + 0.3;
  })) || candidates[0];
  const spawn = await (await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "spawn_enemy", payload: { type: "brute", position: clearPosition } } })).json();
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "set_enemy_target", payload: { playerId, targetId: spawn.enemyId } } });
  await page.waitForTimeout(200);

  await page.getByTestId("ability-slot-1").hover();
  await expect(page.getByTestId("ability-tooltip")).toContainText("Backstep");
  await page.getByTestId("ability-slot-1").click();
  await page.waitForTimeout(250);
  const afterBackstep = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const rogue = afterBackstep.players[playerId];
  const enemy = afterBackstep.enemies[spawn.enemyId];
  const forward = { x: Math.sin(enemy.facing), z: Math.cos(enemy.facing) };
  const enemyToRogue = { x: rogue.position.x - enemy.position.x, z: rogue.position.z - enemy.position.z };
  expect(enemy.hp).toBeLessThan(enemy.maxHealth);
  expect(forward.x * enemyToRogue.x + forward.z * enemyToRogue.z).toBeLessThan(0);
  const coneVisible = () => page.evaluate((id) => {
    const scene = (document.querySelector("canvas") as any).scene;
    return !!scene.getMeshByName(id + "-fov")?.isVisible;
  }, spawn.enemyId);
  await expect.poll(coneVisible).toBe(false);

  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "give_xp", payload: { playerId, amount: 120 } } });
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "choose_upgrade", payload: { playerId, upgradeId: "learn:rogue_vanish" } } });
  await page.waitForTimeout(1100);
  await page.getByTestId("ability-slot-2").click();
  await page.waitForTimeout(250);
  const vanished = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(vanished.players[playerId].stealthed).toBe(true);
  expect(vanished.enemies[spawn.enemyId].targetId).not.toBe(playerId);
  expect(vanished.enemies[spawn.enemyId].threat[playerId] || 0).toBe(0);
  await expect.poll(coneVisible).toBe(false);
});

test("rejoin the same fighter after back navigation and after closing the tab", async ({ page, context, request }) => {
  test.setTimeout(90_000);
  const state = async () => (await request.get("http://127.0.0.1:8000/debug/state")).json();
  await page.goto("/favicon.svg");
  await startMage(page);
  const hero = Object.keys((await state()).players)[0];
  await page.goBack();
  await expect.poll(async () => (await state()).players[hero]?.spectator).toBe(true);
  await page.goForward();
  await expect(page.getByTestId("ability-slot-1")).toBeVisible({timeout: 15000});
  await expect.poll(async () => (await state()).players[hero]?.spectator).toBe(false);
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.locator("body")).toHaveAttribute("data-spectator", "true");
  await expect(other.getByTestId("rejoin-match")).toBeHidden();
  await page.close();
  await other.getByTestId("rejoin-match").click();
  await expect(other.getByTestId("ability-slot-1")).toBeVisible({timeout: 15000});
  expect(Object.keys((await state()).players)).toEqual([hero]);
  expect((await state()).players[hero].spectator).toBe(false);
});

test("druid can shift into bear and cat forms", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("lobby")).toBeVisible();
  await page.getByTestId("class-druid").click();
  await expect(page.getByTestId("class-preview-info")).toContainText("Druid");
  await expect(page.getByTestId("class-preview-info")).toContainText("Bear Form");
  await expect(page.getByTestId("class-preview-info")).toContainText("Cat Form");
  await expect(page.getByTestId("class-preview-info")).not.toContainText("Humanoid Form");
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("lobby-upgrade-max_health").click();
  }
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 14000 });

  const started = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(started.players).find((p) => p.classId === "druid").id;
  const base = started.players[playerId];
  expect(base.abilities).toEqual(["druid_moonfire"]);
  expect(base.abilitySlots.druid_moonfire).toBe(1);

  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "give_xp", payload: { playerId, amount: 120 } } });
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "choose_upgrade", payload: { playerId, upgradeId: "learn:druid_bear_form" } } });
  await page.waitForTimeout(250);
  await page.getByTestId("ability-slot-2").click();
  await page.waitForTimeout(250);
  await expect(page.locator("#party .self #selfEffects [data-ability-id=druid_bear_form]")).toBeVisible();
  const ownBuffs = await page.locator("#selfEffects").boundingBox();
  expect(ownBuffs!.y + ownBuffs!.height).toBeLessThan(page.viewportSize()!.height * 0.4);
  const bear = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(bear.players[playerId].form).toBe("bear");
  await expect(page.getByTestId("ability-slot-1")).toHaveAccessibleName("Bear Bash");
  expect(bear.players[playerId].abilitySlots.druid_bear_bash).toBe(1);
  expect(bear.players[playerId].stats.armor).toBeGreaterThan(base.stats.armor);
  expect(bear.players[playerId].maxHealth).toBeGreaterThan(base.maxHealth);

  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "give_xp", payload: { playerId, amount: 180 } } });
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "choose_upgrade", payload: { playerId, upgradeId: "learn:druid_cat_form" } } });
  const skills = page.locator("#action button:visible .abilityName");
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "give_xp", payload: { playerId, amount: 6500 } } });
  for (const id of ["maul", "rake", "wild_charge"]) {
    await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "choose_upgrade", payload: { playerId, upgradeId: "learn:druid_" + id } } });
  }
  await expect(skills).toHaveText(["Bear Bash", "Druid Form", "Cat Form", "Maul", "Wild Charge"]);
  await expect(page.getByTestId("ability-slot-2")).not.toHaveClass(/onCooldown/);
  await page.keyboard.press("2");
  await expect(skills).toHaveText(["Moonfire", "Bear Form", "Cat Form", "Wild Charge"]);
  await expect(page.getByTestId("ability-slot-3")).not.toHaveClass(/onCooldown/);
  await page.getByTestId("ability-slot-3").click();
  await expect(skills).toHaveText(["Maim", "Bear Form", "Druid Form", "Rake", "Wild Charge"]);
  const cat = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(cat.players[playerId].form).toBe("cat");
  expect(cat.players[playerId].stats.moveSpeed).toBeCloseTo(base.stats.moveSpeed * 1.30);
  expect(cat.players[playerId].stats.autoAttackInterval).toBeLessThan(base.stats.autoAttackInterval);

  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "set_player_resource", payload: { playerId, resource: 0 } } });
  await expect(page.getByTestId("ability-slot-3")).not.toHaveClass(/onCooldown|insufficientResource/);
  await page.getByTestId("ability-slot-3").click();
  await expect(skills).toHaveText(["Moonfire", "Bear Form", "Cat Form", "Wild Charge"]);
  const humanoid = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(humanoid.players[playerId].form).toBeNull();
  expect(humanoid.players[playerId].stats.moveSpeed).toBeCloseTo(base.stats.moveSpeed, 4);
});

test("arrow barrage renders in the shared spell batch", async ({ page, request }) => {
  await page.goto("/");
  await page.getByTestId("class-hunter").click();
  for (let i = 0; i < 3; i++) await page.getByTestId("lobby-upgrade-max_health").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 14000 });

  const started = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(started.players).find((player) => player.classId === "hunter").id;
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "give_xp", payload: { playerId, amount: 600 } } });
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "choose_upgrade", payload: { playerId, upgradeId: "learn:hunter_arrow_barrage" } } });
  const barrageButton = page.locator('#action [data-ability-id="hunter_arrow_barrage"]');
  await expect(barrageButton).toContainText("Arrow Barrage");

  await barrageButton.click();
  await expect(page.locator("#target .targetSummary")).toHaveText("Arrow Barrage · 18 m");
  await expect(page.locator("#target")).toContainText("Click green ground");
  await expect.poll(() => page.getByTestId("arena").evaluate((canvas: any) => {
    const guide = canvas.scene.getMeshByName("ground-placement");
    return !!guide?.isEnabled() && guide.material.isReady(guide);
  })).toBe(true);
  // Find an out-of-range floor point at the current FOV rather than relying
  // on a particular camera zoom or the wave's randomized cover.
  const canvas = page.getByTestId("arena");
  const point = await canvas.evaluate((el: any) => {
    const scene = el.scene, origin = scene.activeCamera.target;
    for (let y = 110; y < 320; y += 5) for (let x = 170; x <= 1110; x += 20) {
      const ray = scene.createPickingRay(x, y, null, scene.activeCamera);
      const floor = ray.origin.add(ray.direction.scale(-ray.origin.y / ray.direction.y));
      if (Math.hypot(floor.x, floor.z) < 25 && Math.hypot(floor.x-origin.x, floor.z-origin.z) > 19)
        return { x, y };
    }
    throw Error("No distant floor point in this camera");
  });
  await canvas.click({ position: point });
  await expect(page.locator("#target")).toContainText("Out of range");
  await expect(page.getByTestId("arena")).toHaveAttribute("data-aim", "blocked");
  await expect(barrageButton).not.toHaveClass(/onCooldown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#target")).not.toHaveClass(/aiming/);
  await page.keyboard.press("2");
  await expect(page.locator("#target")).toHaveClass(/aiming/);
  await page.getByTestId("arena").click({ position: { x: 640, y: 360 } });
  await expect(page.locator("#target")).not.toHaveClass(/aiming/);
  await expect.poll(async () => (await (await request.get("http://127.0.0.1:8000/debug/state")).json()).groundEffects.length).toBeGreaterThan(0);

  const renderResult = await page.getByTestId("arena").evaluate(async (canvas: HTMLCanvasElement) => {
    const scene = (canvas as any).scene;
    let frames = 0;
    const observer = scene.onAfterRenderObservable.add(() => frames++);
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    scene.onAfterRenderObservable.remove(observer);
    return {
      frames,
      batches: scene.meshes.filter((mesh: any) => mesh.name === "spell-atlas" && mesh.isEnabled()).length,
      sprites: scene.getMeshByName("spell-atlas").subMeshes[0].indexCount / 6,
    };
  });
  expect(renderResult.frames).toBeGreaterThan(5);
  expect(renderResult.batches).toBe(1);
  expect(renderResult.sprites).toBeGreaterThan(10);
});

test("desktop stats panel stays expanded across live updates", async ({ page }) => {
  await startMage(page);
  const panel = page.getByTestId("stats-panel");
  const toggle = page.locator("#statsToggle");
  const content = page.locator("#statsContent");

  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toHaveClass(/expanded/);
  await expect(content).toBeVisible();
  await expect(content).toContainText("Max HP");

  await page.waitForTimeout(500);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(content).toBeVisible();
});

test("wave cover uses the circular fighter cutout and keeps tree materials opaque", async ({ page, request }) => {
  await startMage(page);
  const state = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.keys(state.players)[0];
  await expect.poll(() => page.evaluate((id) => {
    const canvas = document.querySelector<HTMLCanvasElement>("#renderCanvas") as any;
    const scene = canvas.scene;
    const player = scene.getTransformNodeByName(id);
    const tree = scene.transformNodes.find((node: any) => /^tree_\d+$/.test(node.name));
    if (!player || !tree) return null;
    const original = player.position.clone();
    const camera = scene.activeCamera;
    const dx = tree.position.x - camera.position.x;
    const dz = tree.position.z - camera.position.z;
    const distance = Math.hypot(dx, dz);
    player.position.set(tree.position.x + dx / distance * 3, 0, tree.position.z + dz / distance * 3);
    canvas.updateCoverHighlights(true);
    const bodyMeshes = player.metadata.coverMeshes as any[];
    const materials = tree.getChildMeshes().filter((mesh:any) => !mesh.name.endsWith("-shadow")).map((mesh:any) => mesh.material);
    const cutout = materials.some((m:any) => m.shaderPath?.fragmentSource?.includes("coversFighter"));
    const fadedTree = materials.some((m:any) => m.alpha < 1);
    const result = {
      outlined: bodyMeshes.some((mesh) => mesh.renderOutline),
      fadedTree, cutout,
      containsFov: bodyMeshes.some((mesh) => mesh.name.endsWith("-fov")),
      fovOutlined: scene.meshes.some((mesh: any) => mesh.name.endsWith("-fov") && mesh.renderOutline),
    };
    player.position.copyFrom(original);
    return result;
  }, playerId)).toEqual({ outlined: false, fadedTree: false, cutout: true, containsFov: false, fovOutlined: false });
});

test("wave scenery opens a sight window through the cliffs and waterfall at the arena edge", async ({ page, request }) => {
  await startMage(page);
  const {players} = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const id = Object.keys(players)[0];
  await page.waitForFunction(id => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return scene.getTransformNodeByName(id) && scene.getMeshByName("sanctum-falls")?.isReady();
  }, id);
  const coverage = await page.getByTestId("arena").evaluate((canvas, id) => {
    const {scene, updateCoverHighlights} = canvas as any;
    const camera = scene.activeCamera;
    // Look through the north cascade at the fighter from outside the disc.
    scene.getTransformNodeByName(id).position.set(0, 0, 26);
    camera.target.set(0, 1.2, 26);
    camera.alpha = Math.PI / 2;
    camera.beta = 1.4;
    camera.radius = 28;
    updateCoverHighlights();

    // Compare the same scanline with and without the exterior. Dithering
    // leaves a few pixels of scenery in the opening, even across many layers.
    const gl = (canvas as HTMLCanvasElement).getContext("webgl2")!;
    const width = gl.drawingBufferWidth;
    function scanline() {
      scene.render();
      const pixels = new Uint8Array(width * 4);
      gl.readPixels(0, Math.floor(gl.drawingBufferHeight / 2), width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return new Uint32Array(pixels.buffer);
    }
    const actual = scanline();
    for (const mesh of scene.getTransformNodeByName("sunfall").getChildMeshes()) {
      if (mesh.name.startsWith("sanctum-") || mesh.name === "sunfall-leaves") mesh.isVisible = false;
    }
    const clear = scanline();
    function covered(fraction: number) {
      const start = Math.floor(width * fraction) - 16;
      const sample = actual.subarray(start, start + 32);
      return sample.filter((pixel, i) => pixel !== clear[start + i]).length / sample.length;
    }
    return { center: covered(.5), left: covered(.2), right: covered(.8) };
  }, id);
  expect(coverage.center).toBeLessThan(.25);
  expect(coverage.left).toBeGreaterThan(.5);
  expect(coverage.right).toBeGreaterThan(.5);
});

test("mobile actions work with a second pointer while joystick movement continues", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startMage(page);
  const initial = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(initial.players).find((player) => player.classId === "mage").id;

  const compactBars = await page.evaluate(() => ({
    xp: document.querySelector<HTMLElement>("#xp")!.getBoundingClientRect().height,
    swing: document.querySelector<HTMLElement>(".bar.swing")!.getBoundingClientRect().height,
    labels: document.querySelectorAll("#xpLabel, #swingLabel").length,
  }));
  expect(compactBars).toEqual({ xp: 42, swing: 5, labels: 0 });
  await page.locator(`[data-testid="party-frame"][data-id="${playerId}"]`).click();
  await page.waitForTimeout(120);
  const afterSelfTap = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(afterSelfTap.players[playerId].allyTargetId).toBe(playerId);
  await expect(page.getByTestId("target-frame")).toContainText(afterSelfTap.players[playerId].name);
  await expect.poll(() => page.evaluate((id) => {
    const scene = (document.querySelector<HTMLCanvasElement>("#renderCanvas") as any).scene;
    return Boolean(scene.getTransformNodeByName(`${id}-target-arrow`));
  }, playerId)).toBe(true);

  await page.evaluate(() => {
    const stick = document.querySelector<HTMLElement>("#moveStick")!;
    const rect = stick.getBoundingClientRect();
    stick.dispatchEvent(new PointerEvent("pointerdown", {
      pointerId: 11, pointerType: "touch", isPrimary: true, bubbles: true,
      clientX: rect.left + rect.width / 2, clientY: rect.top + 8,
    }));
  });
  await page.waitForTimeout(220);
  const moving = await (await request.get("http://127.0.0.1:8000/debug/state")).json();

  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#cycleEnemy")!.dispatchEvent(new PointerEvent("pointerdown", {
      pointerId: 22, pointerType: "touch", isPrimary: false, bubbles: true,
    }));
  });
  await page.waitForTimeout(260);
  const afterTarget = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(afterTarget.players[playerId].targetId).toBeTruthy();
  expect(afterTarget.players[playerId].position.z).toBeGreaterThan(moving.players[playerId].position.z);
  const targetMarker = page.getByTestId("enemy-hp-bar").filter({ hasText: "TARGET" });
  await expect(targetMarker).toHaveClass(/targetedEnemy/);
  await expect(targetMarker).toContainText("TARGET");
  const targetId = afterTarget.players[playerId].targetId;
  await expect.poll(() => page.evaluate((id) => {
    const canvas = document.querySelector<HTMLCanvasElement>("#renderCanvas") as any;
    const arrow = canvas.scene.getTransformNodeByName(`${id}-target-arrow`);
    return Boolean(arrow && arrow.getChildMeshes().some((mesh: any) => mesh.name.endsWith("-target-arrow-head")) && arrow.getChildMeshes().some((mesh: any) => mesh.name.endsWith("-target-arrow-shaft")));
  }, targetId)).toBe(true);

  await page.evaluate(() => {
    const button = document.querySelector<HTMLElement>("#jump")!;
    const touch = new Touch({ identifier: 23, target: button, clientX: 0, clientY: 0 });
    button.dispatchEvent(new TouchEvent("touchstart", { touches: [touch], targetTouches: [touch], changedTouches: [touch], bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(80);
  const jumping = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(jumping.players[playerId].jumping).toBe(true);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#moveStick")!.dispatchEvent(new PointerEvent("pointerup", {
      pointerId: 11, pointerType: "touch", isPrimary: true, bubbles: true,
    }));
  });
});

test("players can set a name and see it in lobby and world", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("lobby")).toBeVisible();
  await expect(page.getByTestId("player-name-input")).toBeVisible();
  const playerName = "Aldric";
  await page.getByTestId("player-name-input").fill(playerName);
  await page.getByTestId("class-mage").click();
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("lobby-upgrade-max_health").click();
  }
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("lobby-player")).toContainText(playerName);
  await expect(page.getByTestId("lobby-player")).toContainText("Mage");
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 14000 });
  await expect(page.getByTestId("player-name-label")).toContainText(playerName);
});

test("all players dead triggers defeat", async ({ page, request }) => {
  await startMage(page);
  const state = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.keys(state.players)[0];
  await request.post("http://127.0.0.1:8000/debug/action", { data: { action: "kill_player", payload: { playerId } } });
  await expect(page.getByTestId("end-screen")).toContainText("Wipe");
  await page.getByTestId("restart-button").click();
  await expect(page.getByTestId("lobby")).toBeVisible();
  await expect(page.getByTestId("class-mage")).toBeVisible();
  const restarted = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(restarted.matchState).toBe("lobby");
  expect(restarted.players[playerId].classId).toBeNull();
});

test("mage can drag and drop abilities to swap slots", async ({ page, request }) => {
  await startMage(page);
  const before = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.values<any>(before.players).find((p) => p.classId === "mage").id;

  const slot1 = page.getByTestId("ability-slot-1");
  const slotE = page.getByTestId("ability-slot-e");
  await expect(page.locator("#action .abilityKey")).toHaveText([
    "1", "2", "3", "4", "5", "6", "7", "Q", "E", "F", "R", "<", "G", "C", "X", "T", "B", "H", "N", "K",
  ]);
  await expect(slot1).toContainText("Firebolt");
  await expect(slotE).toContainText("E");

  // Chromium's synthetic dragTo can stop after dragover on draggable buttons.
  // Dispatch the native DnD lifecycle with one shared DataTransfer instead.
  await page.evaluate(() => {
    const source = document.querySelector<HTMLElement>('[data-testid="ability-slot-1"]')!;
    const target = document.querySelector<HTMLElement>('[data-testid="ability-slot-e"]')!;
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
    target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer }));
    target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
    source.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer }));
  });

  await expect.poll(async () => {
    const after = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
    return after.players[playerId].abilitySlots["mage_fireball"];
  }).toBe(9);

  await expect(slotE).toContainText("Firebolt");
  await expect(slot1).not.toContainText("Firebolt");
  await expect(slotE.locator("kbd")).toHaveText("E");
  const p = before.players[playerId].position;
  await request.post("http://127.0.0.1:8000/debug/action", {
    data: {action:"spawn_enemy", payload:{type:"brute",position:{x:p.x-4,z:p.z}}},
  });
  await page.keyboard.press("e");
  await expect(page.getByTestId("cast-bar")).toContainText("Firebolt");
  await expect(slotE.locator("kbd")).toBeVisible();
});

test("low quality mode renders map objects", async ({ page }) => {
  await page.goto("/?q=low");
  await expect(page.getByTestId("lobby")).toBeVisible();
  await page.getByTestId("class-mage").click();
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("lobby-upgrade-max_health").click();
  }
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 14000 });
  await page.waitForTimeout(500);
  const sceneryMeshes = await page.evaluate(() => {
    const canvas = document.querySelector("canvas") as any;
    const scene = canvas?.scene;
    return scene ? scene.meshes.filter((m: any) => /tree|rock/.test(m.name?.toLowerCase())).length : 0;
  });
  expect(sceneryMeshes).toBeGreaterThan(0);
  const arenaDressing = await page.evaluate(() => {
    const scene = (document.querySelector("canvas") as any)?.scene;
    const names = scene.meshes.map((mesh: any) => mesh.name);
    const rock = scene.meshes.find((mesh: any) => mesh.name.endsWith("-rock-main"));
    return {
      grass: names.filter((name: string) => name.includes("grass")).length,
      edgeStones: names.filter((name: string) => name.startsWith("arena-edge-stone-")).length,
      animatedCurrent: scene.getMeshByName("current")?.material?.getClassName(),
      floorTexture: scene.getMeshByName("arena-floor")?.material?.diffuseTexture?.url,
      // The former source mesh and 30 copies are now one instanced draw.
      particles: scene.getMeshByName("firefly")?.thinInstanceCount,
      particleDraws: names.filter((name: string) => name === "firefly" || name.startsWith("drift")).length,
      temple: names.some((name: string) => name.startsWith("sanctum-")),
      rockCenterY: rock?.position.y ?? null,
    };
  });
  expect(arenaDressing.grass).toBe(0);
  expect(arenaDressing.edgeStones).toBe(0);
  expect(arenaDressing.animatedCurrent).toBe("ShaderMaterial");
  expect(arenaDressing.floorTexture).toContain("flagstones.jpg");
  expect(arenaDressing.particles).toBe(31);
  expect(arenaDressing.particleDraws).toBe(1);
  expect(arenaDressing.temple).toBe(true);
  expect(arenaDressing.rockCenterY).not.toBeNull();
  expect(arenaDressing.rockCenterY).toBeLessThan(0.4);
});

test("mobile combat leaves the arena visible until a player opens upgrades", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startMage(page);
  const state = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const playerId = Object.keys(state.players)[0];
  await request.post("http://127.0.0.1:8000/debug/action", {
    data: { action: "give_xp", payload: { playerId, amount: 120 } }
  });
  const button = page.locator("#learnLater");
  await expect(button).toHaveAccessibleName("Spend upgrade");
  await expect(page.getByTestId("level-up-panel")).toBeHidden();
  await button.click();
  await expect(page.getByTestId("level-up-panel")).toBeVisible();
  await page.locator('#levelPanel [data-upgrade="max_health"]').click();
  await expect(button).toBeHidden();
});

test("players can set independent audio levels and lock the render resolution", async ({ page }) => {
  await page.goto("/");
  await page.locator("#lobby .settingsButton").click();
  for (const [id, value] of [["music","0"], ["effects","39"], ["master","0"], ["scale","75"]]) {
    await page.locator("#setting-" + id).fill(value);
  }
  await expect(page.locator("#setting-shadows")).toBeChecked();
  await expect(page.locator("#setting-lighting")).toBeChecked();
  await page.locator("#setting-shadows").uncheck();
  await page.locator("#setting-lighting").uncheck();
  await page.locator("#setting-adaptive").uncheck();
  await page.keyboard.press("Escape");
  await page.reload();
  await page.locator("#lobby .settingsButton").click();
  await expect(page.locator("#setting-master")).toHaveValue("0");
  await page.locator("#setting-master").fill("65");
  await expect(page.locator("#setting-music")).toHaveValue("0");
  await expect(page.locator("#setting-effects")).toHaveValue("39");
  await expect(page.locator("#setting-adaptive")).not.toBeChecked();
  await expect(page.locator("#setting-shadows")).not.toBeChecked();
  await expect(page.locator("#setting-lighting")).not.toBeChecked();
  const ratio = await page.locator("canvas").evaluate(canvas => (canvas as HTMLCanvasElement).width / canvas.clientWidth);
  expect(ratio).toBeCloseTo(0.75, 2);
});

test("three lobby steps keep the hero and let a player replace one blessing", async ({ page }) => {
  await page.setViewportSize({width:375, height:667});
  await page.goto("/");
  const flow = page.locator("#prepare");
  await expect(page.locator("#lobbyUpgrades")).toBeHidden();
  await expect(page.getByTestId("ready-button")).toBeHidden();
  await page.getByTestId("class-mage").click();
  await expect(flow).toHaveAttribute("data-current", "2");
  await expect(page.locator("#lobbyUpgradeChoices button")).toHaveCount(3);
  await page.locator("#moreBlessings").click();
  await expect(page.locator("#lobbyUpgradeChoices button")).toHaveCount(11);
  await expect(page.getByTestId("lobby-upgrade-move_speed")).toHaveCount(0);
  await page.getByTestId("lobby-upgrade-armor").click();
  await expect(page.getByTestId("lobby-upgrade-points")).toHaveText("2");
  await page.locator("#quickBlessings").click();
  await expect(flow).toHaveAttribute("data-current", "3");
  await expect(page.getByTestId("ready-button")).toBeEnabled();
  await page.locator('[data-step="2"]').click();
  await page.getByRole("button", {name:"Remove Armor +15"}).click();
  await expect(page.getByTestId("lobby-upgrade-points")).toHaveText("1");
  await page.getByTestId("lobby-upgrade-max_health").click();
  await expect(page.locator("#blessingSlots button")).toHaveCount(3);
  await expect(page.getByTestId("ready-button")).toBeVisible();
  expect(await flow.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
});

test("patrol cones stay hidden and Firebolt acquires a target in the same cast", async ({page,request})=>{
  await startMage(page);
  const api="http://127.0.0.1:8000/debug/";
  const initial = await (await request.get(api+"state")).json();
  const id = Object.keys(initial.players)[0];
  const p = initial.players[id].position;
  const {enemyId} = await (await request.post(api+"action", {
    data:{action:"spawn_enemy",payload:{type:"brute",position:{x:p.x-4,z:p.z}}}
  })).json();
  await expect.poll(async () => (await (await request.get(api+"state")).json()).enemies[enemyId]?.targetId).toBe(id);
  await expect.poll(()=>page.evaluate((enemyId)=>{
    const scene=(document.querySelector("canvas") as any).scene;
    return !!scene.getTransformNodeByName(enemyId) && !scene.meshes.some((m:any)=>m.name.endsWith("-fov"));
  },enemyId)).toBe(true);
  await page.getByTestId("ability-slot-1").click();
  await expect(page.getByTestId("cast-bar")).toBeVisible();
  const snapshot = await (await request.get(api+"state")).json();
  expect(snapshot.players[id].targetId).toBe(enemyId);
  expect(snapshot.players[id].casting.targetId).toBe(enemyId);
});

test("keyboard badges stay legible on cooldown, and a hunter draws and fires before the raid score", async ({page,request}) => {
  await page.addInitScript(() => {
    const sounds: number[] = [];
    (window as any).playedSounds = sounds;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (this.buffer) sounds.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  const api = "http://127.0.0.1:8000/debug/";
  const action = (action: string, payload: object) => request.post(api+"action", {data: {action, payload}});
  await page.goto("/");
  await page.getByTestId("class-hunter").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout:14000});
  const started = await (await request.get(api+"state")).json();
  const me = Object.values<any>(started.players)[0];
  const power = page.getByTestId("ability-slot-1");
  await expect(power.locator("kbd")).toHaveText("1");
  await expect(power.locator("kbd")).toBeVisible();
  await expect(page.getByTestId("ability-slot-q")).toHaveAttribute("aria-keyshortcuts", "Q");
  await expect.poll(() => page.evaluate(() => (window as any).playedSounds.some((t:number) => t > 160))).toBe(true);
  await action("spawn_enemy", {type:"brute", position:{x:me.position.x-4,z:me.position.z}});
  await page.keyboard.press("1");
  await expect(power).toHaveClass(/onCooldown/);
  await expect(power.locator("kbd")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const sounds = (window as any).playedSounds as number[];
    return [.67,.36,.985].every(d => sounds.some(t => Math.abs(t-d)<.035));
  })).toBe(true);
  await action("set_player_hp", {playerId: me.id, hp:5000});
  const hydraScore = page.waitForResponse("**/audio/score-void_hydra.mp3");
  await action("force_wave_start", {waveNumber:40});
  await expect(page.locator("#bossFrame small")).toContainText("Jump to escape the vortex");
  expect((await hydraScore).ok()).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).playedSounds.some((t:number) => Math.abs(t - 56.74) < .1))).toBe(true);
  await expect(page.locator("#bossFrame.special small")).toContainText("three beams", {timeout: 20000});
  await expect(page.locator(".enemyCastName").first()).toContainText("Three Breaths");
});
