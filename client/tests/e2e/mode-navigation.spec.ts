import { expect, test, type Page } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const destinations = ["/", "/raid", "/pvp"];

async function checkHeader(page: Page) {
  const nav = page.locator("#lobby .modeNav");
  const links = nav.locator("a");
  await expect(links).toHaveCount(3);
  expect(await links.evaluateAll(items => items.map(a => a.getAttribute("href")))).toEqual(destinations);
  await expect(nav.locator('a[aria-current="page"]')).toHaveAttribute("href", "/pvp");

  const controls = [
    ...await links.all(), page.getByTestId("pvp-mode-teams"), page.getByTestId("pvp-mode-ffa"),
    page.getByTestId("pvp-choose-arena"), page.locator("#lobby .settingsButton"),
  ];
  await page.evaluate(() => document.fonts.ready);
  for (const control of controls) {
    await expect(control).toBeVisible();
    await expect(control).toBeInViewport({ratio: .99});
  }
  const boxes = await Promise.all(controls.map(control => control.evaluate(el => {
    const {left, top, right, bottom} = el.getBoundingClientRect();
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    // Measure the label itself. The active tab's decorative diamond can
    // legitimately protrude below the header without clipping any text.
    const label = document.createRange();
    label.selectNodeContents(el);
    const clipped = [...label.getClientRects()].some(r => r.width && r.height &&
      (r.left < left - 1 || r.right > right + 1 || r.top < top - 1 || r.bottom > bottom + 1));
    return {
      name: el.getAttribute("href") ?? el.getAttribute("data-testid") ?? el.getAttribute("aria-label"),
      left, top, right, bottom, reachable: el.contains(hit), clipped,
    };
  })));
  for (const [i, a] of boxes.entries()) {
    expect(a, String(a.name)).toMatchObject({reachable: true, clipped: false});
    for (const b of boxes.slice(i + 1)) {
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      expect(Math.min(overlapX, overlapY), a.name + " overlaps " + b.name).toBeLessThanOrEqual(.5);
    }
  }
  const header = (await page.locator("#lobby .pvpUnifiedHeader").boundingBox())!;
  const midpoint = (boxes[0].left + boxes[2].right) / 2;
  expect(Math.abs(midpoint - (header.x + header.width / 2))).toBeLessThanOrEqual(2);
  if (page.viewportSize()!.width >= 820) expect(boxes[3].left).toBeGreaterThan(boxes[2].right);
  else expect(boxes[3].top).toBeGreaterThanOrEqual(boxes[2].bottom);
}

for (const viewport of [{width:1440, height:900}, {width:390, height:844}, {width:820, height:430}]) {
  test.describe(`PvP navigation at ${viewport.width}×${viewport.height}`, () => {
    const desktop = viewport.width === 1440;
    test.use({viewport, hasTouch: !desktop, isMobile: !desktop});

    test("keeps the Endless link order and both battle modes accessible", async ({page, request}) => {
      const reset = async (path: string) => {
        const response = await request.post(api + path, {data: {action:"reset_match", payload:{}}});
        expect(response.ok()).toBe(true);
      };
      await reset("/debug/pvp/action");
      if (desktop) {
        await reset("/debug/action");
        await page.goto("/?q=low");
        const links = page.locator("#lobby .modeNav a");
        await expect(links).toHaveCount(3);
        expect(await links.evaluateAll(items => items.map(a => a.getAttribute("href")))).toEqual(destinations);
        await links.last().click();
      } else {
        await page.goto("/pvp?q=low");
      }
      const teams = page.getByTestId("pvp-mode-teams"), ffa = page.getByTestId("pvp-mode-ffa");
      await expect(teams).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#arrival")).toHaveCount(0);
      await checkHeader(page);
      for (const button of [ffa, teams]) {
        if (desktop) await button.click();
        else await button.tap();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await expect(button === ffa ? teams : ffa).toHaveAttribute("aria-pressed", "false");
        await expect(page.locator("#pvpRedPanel")).toHaveJSProperty("hidden", button === ffa);
        await checkHeader(page);
      }
    });
  });
}
