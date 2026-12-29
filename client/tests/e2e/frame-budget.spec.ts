import { expect, test } from "@playwright/test";
import { FrameBudget } from "../../src/frame-budget";

test("one hitch preserves full detail and sustained pressure scales down then recovers", () => {
  const budget = new FrameBudget();
  const frames = (n: number, ms: number) => {
    for (let i=0; i<n; i++) budget.measure(ms);
  };
  frames(50, 16);
  frames(1, 180);
  frames(1, 2000);
  frames(80, 16);
  expect(budget.scale).toBe(1);
  expect(budget.reduced).toBe(false);
  frames(200, 39);
  expect(budget.scale).toBeCloseTo(.6);
  expect(budget.reduced).toBe(true);
  frames(90, 16);
  expect(budget.reduced).toBe(true);
  frames(1700, 16);
  expect(budget.scale).toBe(1);
  expect(budget.reduced).toBe(false);
  frames(92, 40);
  budget.reset();
  expect(budget.scale).toBe(1);
  expect(budget.reduced).toBe(false);
});
