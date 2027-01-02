import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function expectStep(page: Page, number: number, target: string) {
  await expect(page.getByText(`${number} of 7`, { exact: true })).toBeVisible();
  const active = page.locator(`[data-tour="${target}"].driver-active-element`);
  await expect(active).toBeVisible();
  const popover = page.getByRole("dialog");
  const box = (await popover.boundingBox())!;
  const feature = (await active.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  expect(
    box.x >= feature.x + feature.width ||
      box.x + box.width <= feature.x ||
      box.y >= feature.y + feature.height ||
      box.y + box.height <= feature.y,
  ).toBe(true);
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test("enter, return directly, and replay onboarding from Help", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Find where data centers should go." }),
  ).toBeVisible();
  await expect(page.locator(".intro-map canvas")).toBeVisible();
  await button(page, "Enter Atlas").click();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator(".atlas-introduction")).toHaveCount(0);
  await page.reload();
  await expect(button(page, "Help")).toBeVisible();
  await expect(button(page, "Enter Atlas")).toHaveCount(0);
  await button(page, "Help").click();
  await button(page, "View introduction").click();
  await button(page, "Take a guided tour").click();
  await expectStep(page, 1, "screening-map");
  const map = page.locator(".maplibregl-canvas");
  const bounds = (await map.boundingBox())!;
  await map.click({
    position: { x: bounds.width * 0.42, y: bounds.height * 0.44 },
  });
  await expect(button(page, "Pin")).toBeVisible();
  await button(page, "Skip tour").click();
  await expect(button(page, "Help")).toBeFocused();
  await expect(button(page, "Pin")).toBeVisible();
  await button(page, "Help").click();
  await button(page, "Take a guided tour").click();
  await expectStep(page, 1, "screening-map");
  await page.keyboard.press("ArrowRight");
  await expectStep(page, 2, "demand-selector");
  await page.keyboard.press("ArrowLeft");
  await expectStep(page, 1, "screening-map");
  await button(page, "Exit tour").click();
  await expect(page.locator(".driver-overlay")).toHaveCount(0);
});

for (const phone of [false, true]) {
  test.describe(phone ? "phone" : "desktop", () => {
    test.use({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: phone ? "reduce" : "no-preference",
    });

    test("walk through the live controls, inspect and pin a site", async ({
      page,
    }) => {
      await page.goto("/");
      await button(page, "Take a guided tour").click();
      await expectStep(page, 1, "screening-map");
      for (const [i, target, name, option] of [
        [2, "demand-selector", "Peak demand preset", "300 MW"],
        [3, "cooling-selector", "Cooling design", "Air cooled"],
        [4, "lens-selector", "Scoring lens", "Developer"],
      ] as const) {
        await button(page, "Next").click();
        await expectStep(page, i, target);
        const select = page.getByRole("combobox", { name });
        await select.click();
        await page.getByRole("option", { name: option }).click();
        await expect(select).toContainText(option);
      }
      await button(page, "Next").click();
      await expectStep(page, 5, "suitability-legend");
      await button(page, "Layers").click();
      const transmission = page.getByRole("switch", {
        name: "Transmission lines",
      });
      await transmission.click();
      await expect(transmission).toBeChecked();
      await button(page, "Next").click();
      await expectStep(page, 6, "site-inspector");
      await expect(
        page.getByRole("heading", { name: "Holyoke" }),
      ).toBeVisible();
      await button(page, "Pin").click();
      await button(page, "Next").click();
      await expectStep(page, 7, "ranked-sites");
      await expect(page.getByRole("tab", { name: /Pinned/ })).toContainText(
        "1/3",
      );
      await button(page, "Back").click();
      await expectStep(page, 6, "site-inspector");
      await button(page, "Next").click();
      await button(page, "Finish").click();
      await expect(page.locator(".driver-overlay")).toHaveCount(0);
      if (phone) await button(page, "Inspector").click();
      await expect(button(page, "Unpin")).toBeVisible();
      await expect(button(page, "Grid distance (345 kV+)")).toBeVisible();
    });
  });
}

test("escape removes only the temporary example and restores the workspace", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Take a guided tour").click();
  await expectStep(page, 1, "screening-map");
  for (let i = 0; i < 5; i++) await button(page, "Next").click();
  await expectStep(page, 6, "site-inspector");
  await expect(button(page, "Pin")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".driver-overlay")).toHaveCount(0);
  await expect(page.getByText("Screen a site")).toBeVisible();
  await expect(button(page, "Help")).toBeFocused();
});
