import { expect, test, type APIRequestContext, type Locator } from "@playwright/test";
import { abilityMetrics, abilityValues, autoAttackPreview, formAbilityStats } from "../../src/ability-values";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";

function game(request: APIRequestContext, mode: "pve" | "pvp") {
  const url = api + (mode === "pvp" ? "/debug/pvp" : "/debug");
  return {
    async action(action: string, payload = {}) {
      const response = await request.post(url + "/action", {data: {action, payload}});
      expect(response.ok()).toBe(true);
    },
    async state() { return (await request.get(url + "/state")).json(); },
  };
}

test("every server ability has finite, stat-aware damage and resource values", async ({request}) => {
  for (const mode of ["pve", "pvp"] as const) {
    const {abilities, classes} = await game(request, mode).state();
    expect(Object.keys(abilities).length).toBeGreaterThan(100);
    for (const id of Object.keys(abilities)) {
      const spell = abilities[id];
      const hero = classes[spell.classId];
      const stats = formAbilityStats(spell, hero.baseStats, abilities);
      const html = abilityMetrics(spell, stats, hero);
      expect(html, id).not.toMatch(/NaN|undefined|Infinity/);
      expect(html, id).toMatch(/metricDamage">[^<]*DMG.*metricCost/s);
      const preview = abilityValues(spell, stats, hero);
      expect(preview.cost, id).toBe(spell.resourceCost.amount);
      const hit = spell.summonAttack || spell.effects.find((e: {type: string; amount?: number; damageAmount?: number}) =>
        e.damageAmount || e.amount && !["heal", "hot", "revive", "shield"].includes(e.type));
      if (!hit) continue;
      expect(parseFloat(preview.damage), id).toBeGreaterThan(0);
      const scale = hit.scaling ?? hit.damageScaling;
      if (!scale) continue;
      const boosted = {...stats, [scale.stat]: stats[scale.stat] + 20};
      expect(parseFloat(abilityValues(spell, boosted, hero).damage), id).toBeGreaterThan(parseFloat(preview.damage));
    }
  }
});

test("tank-capable classes scale swings with Attack Power even when Spell Power is higher", async ({request}) => {
  for (const mode of ["pve", "pvp"] as const) {
    const {classes, abilities} = await game(request, mode).state();
    for (const id of ["warrior", "paladin", "deathknight", "druid"]) {
      const hero = classes[id];
      const stats = {...hero.baseStats, spellPower: 500, attackPower: 20};
      const multiplier = (hero.damageMultipliers?.auto ?? 1) * (hero.arenaDamageMultiplier ?? 1);
      expect(autoAttackPreview(stats, hero).damage).toBeCloseTo((stats.autoAttackDamage + 7) * multiplier);
    }
    const pact = abilityValues(abilities.deathknight_death_pact, {maxHealth: 200, armor: 100});
    expect(pact.details).toContain(`Lose ${mode === "pve" ? 15 : 12} HP over 8s at current armor`);
  }
});

test("separates hit, tick, jump, channel, summoned and conditional damage", async ({request}) => {
  const {abilities} = await game(request, "pve").state();
  const values = (id: string) => abilityValues(abilities[id], {spellPower: 20, attackPower: 20});
  expect(values("mage_fireball").damage).toBe("46.4 DMG + 8/tick");
  expect(values("mage_fireball").scaling).toEqual(["+14.4 hit from Spell Power", "+2 tick from Spell Power"]);
  expect(values("shaman_primal_strike").damage).toBe("43 DMG");
  expect(values("shaman_chain_lightning").details).toContain("Jumps to 26.4 → 15.8 → 9.5 DMG");
  expect(values("shaman_chain_heal").support).toEqual(["44 → 33 → 24.8 Heal"]);
  expect(values("paladin_holy_shock").damage).toBe("40 DMG");
  expect(values("paladin_holy_shock").support).toEqual(["43 Heal"]);
  expect(values("paladin_holy_shock").cost).toBeGreaterThan(values("paladin_flash_of_light").cost);
  expect(abilityValues(abilities.paladin_avengers_shield, {}, {tankThreatMultiplier: 4}).details).toContain("Tank · 18× threat");
  expect(abilityValues(abilities.paladin_consecration, {}, {tankThreatMultiplier: 4}).details).toContain("Tank · 16× threat");
  expect(values("priest_mind_flay").details).toContain("6 × 7.6 DMG");
  expect(values("warlock_siphon_life").details).toContain("4 × 7.3 DMG");
  expect(values("shaman_searing_totem").damage).toBe("12.6 DMG/tick");
  expect(values("hunter_call_wolf").damage).toBe("6.4 DMG/hit");
  expect(values("warlock_soul_harvest").details).toContain("1 / 2 DoTs · 50.5 / 70.4 DMG");
  expect(values("deathknight_soul_reaper").details).toContain("66.4 DMG at ≤35% HP");
  expect(values("deathknight_blood_presence").damage).toBe("2% of DMG as healing");
  expect(values("paladin_divine_storm").support).toEqual(["Heal yourself for 10% of damage dealt", "21 Ally heal"]);
  expect(values("mage_blink").damage).toBe("0 DMG");
  expect(values("hunter_arrow_barrage").details).toContain("Every 0.65s for 5s");
  expect(abilityValues(abilities.warlock_shadow_bolt, {resourceCostMultiplier: .96}).cost).toBeCloseTo(12.48);
});

async function metric(node: Locator, value: number, unit?: string) {
  await expect(node).toBeVisible();
  if (unit) await expect(node).toContainText(unit);
  const rounded = unit ? Math.round(value * 10) / 10 : Math.round(value);
  await expect.poll(async () => Number((await node.textContent())?.match(/\d+(?:\.\d+)?/)?.[0])).toBe(rounded);
}

async function details(host: Locator, damage: number, cost: number, resource: string) {
  await metric(host.locator(".abilityMetrics .metricDamage"), damage, "DMG");
  await metric(host.locator(".abilityMetrics .metricCost"), cost, resource);
}

async function hotbar(slot: Locator, damage: number, cost: number) {
  await metric(slot.locator(".hotbarValues .metricDamage"), damage);
  await metric(slot.locator(".hotbarValues .metricCost"), cost);
}

test("co-op spell choices, learned actions and tooltips reflect spell power upgrades", async ({page, request}) => {
  const {action, state} = game(request, "pve");
  await action("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("class-mage").click();
  for (let remaining = 2; remaining >= 0; remaining--) {
    await page.getByTestId("lobby-upgrade-max_health").click();
    await expect(page.getByTestId("lobby-upgrade-points")).toHaveText(String(remaining));
  }
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 15000});
  await action("force_wave_complete");
  const playerId = Object.keys((await state()).players)[0];
  // Two points keep the choices open after taking the spell power upgrade.
  await action("give_xp", {playerId, amount: 280});
  await page.getByRole("button", {name: "Spend upgrade"}).click();
  const frost = page.locator('.spellChoice[data-upgrade="learn:mage_frost_nova"]');
  const power = (await state()).players[playerId].stats.spellPower;
  await details(frost, 16 + 0.35 * power, 32, "Mana");
  await page.locator('#levelPanel [data-upgrade="spell_power"]').click();
  const damage = 16 + 0.35 * power * 1.12;
  await details(frost, damage, 32, "Mana");
  await frost.click();
  const slot = page.getByTestId("ability-slot-2");
  await expect(slot).toHaveAttribute("data-ability-id", "mage_frost_nova");
  await hotbar(slot, damage, 32);
  await slot.hover();
  await details(page.locator("#abilityTooltip"), damage, 32, "Mana");
});

test("arena values apply class and PvP multipliers, talents and the Execute threshold", async ({page, request}) => {
  const {action, state} = game(request, "pvp");
  await action("reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-hunter").click();
  await details(page.getByTestId("pvp-spell-hunter_quick_shot"), (16 + 0.45 * 20) * 0.95 * 0.64, 10, "Focus");
  await page.getByTestId("pvp-class-rogue").click();
  await details(page.getByTestId("pvp-spell-rogue_backstep"), (21 + 0.95 * 22) * 0.95 * 0.64, 35, "Energy");
  await page.getByTestId("pvp-class-warrior").click();
  const strike = page.getByTestId("pvp-spell-warrior_strike");
  await details(strike, (24 + 0.9 * 16) * 0.64, 20, "Rage");
  await strike.click();
  const actionSlot = page.locator('#pvpSlots [data-pvp-spell="warrior_strike"]');
  await hotbar(actionSlot, (24 + 0.9 * 16) * 0.64, 20);
  await page.getByRole("button", {name: "Attributes"}).click();
  await page.getByTestId("pvp-stat-attack_power").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("2");
  await page.getByTestId("pvp-stat-resource_cost").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("3");
  const attack = 16 * 1.08;
  const {abilities} = await state();
  const damage = (id: string) => {
    const hit = abilities[id].effects[0];
    return (hit.amount + hit.scaling.coefficient * attack) * 0.64;
  };
  await hotbar(actionSlot, damage("warrior_strike"), 20 * 0.96);
  await page.locator('[data-tab="spells"]').click();
  await details(strike, damage("warrior_strike"), 20 * 0.96, "Rage");
  await details(page.getByTestId("pvp-spell-warrior_execute"), damage("warrior_execute") * 2.5, 30 * 0.96, "Rage");
});

test.describe("mobile arena spell values", () => {
  test.use({hasTouch: true, isMobile: true, viewport: {width: 390, height: 844}});

  test("spell cards and all six quick build actions remain readable and tappable in both orientations", async ({page, request}) => {
    const {action} = game(request, "pvp");
    await action("reset_match");
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-mode-ffa").tap();
    await page.getByTestId("pvp-class-mage").tap();
    const frost = page.getByTestId("pvp-spell-mage_frost_nova");
    await details(frost, (20 + 0.35 * 27) * 0.64, 32, "Mana");
    await page.getByTestId("pvp-quick-build").tap();
    await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
    const damage = (20 + 0.35 * 27 * 1.08) * 0.64;
    await details(frost, damage, 32, "Mana");
    const cards = page.locator("#pvpChoices [data-choice^='spell:']");
    const count = await cards.count();
    expect(count).toBeGreaterThan(6);
    await expect(cards.locator(".abilityMetrics .metricDamage")).toHaveCount(count);
    await expect(cards.locator(".abilityMetrics .metricCost")).toHaveCount(count);
    const screens = [{width: 390, height: 844}, {width: 844, height: 390}];
    for (const screen of screens) {
      await page.setViewportSize(screen);
      await frost.scrollIntoViewIfNeeded();
      await expect(frost.locator(".metricDamage")).toBeInViewport({ratio: 0.99});
      await expect(frost.locator(".metricCost")).toBeInViewport({ratio: 0.99});
      await frost.tap({trial: true});
    }

    await action("add_bot", {classId: "priest", name: "Rival"});
    await action("start_match");
    const slots = page.locator('#action button[data-ability-id^="mage_"]');
    await expect(slots).toHaveCount(6);
    await hotbar(page.getByTestId("ability-slot-3"), damage, 32);
    for (const screen of screens) {
      await page.setViewportSize(screen);
      await expect.poll(() => slots.evaluateAll(buttons => buttons.every(button => {
        const bounds = button.getBoundingClientRect();
        const center = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        if (!button.contains(center)) return false;
        return [".metricDamage", ".metricCost"].every(selector => {
          const value = button.querySelector(".hotbarValues " + selector);
          if (!value || !/\d/.test(value.textContent || "")) return false;
          const rect = value.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth &&
            rect.top >= 0 && rect.bottom <= innerHeight && getComputedStyle(value).visibility === "visible";
        });
      }))).toBe(true);
    }
    await page.locator("#hud .settingsButton").first().tap();
    await page.locator(".spellBook summary").tap();
    await expect(page.locator("#learnedAbilities .abilityMetrics")).toHaveCount(6);
    await details(page.locator("#learnedAbilities article").filter({hasText: "Frost Nova"}), damage, 32, "Mana");
  });
});
