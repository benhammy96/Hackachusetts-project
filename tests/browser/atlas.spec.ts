import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const inspector = (page: Page) =>
  page.getByRole("complementary", { name: "Site inspector" });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await button(page, "Enter Atlas").click();
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await expect(page.getByText(/Loading the statewide/)).toHaveCount(0);
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test("rank, inspect, adjust cost, compare, stream a report and export the evidence", async ({
  page,
}) => {
  const detail = inspector(page);
  await button(page, "Show the site explorer").click();
  await button(page, "Next page").click();
  await expect(page.getByText(/16–30 of/)).toBeVisible();
  await button(page, "Previous page").click();
  await page.keyboard.press("/");
  const search = page.getByPlaceholder("Search by town");
  await expect(search).toBeFocused();
  await search.fill("Holyoke");
  const first = page.locator(".site-explorer tbody tr").first();
  await expect(first).toContainText("Holyoke");
  await first.click();
  await expect(detail.getByRole("heading", { name: "Holyoke" })).toBeVisible();
  await button(page, "Pin").click();
  await search.fill("Chelsea");
  await expect(first).toContainText("Chelsea");
  await first.click();
  await button(page, "Pin").click();
  await page.getByRole("tab", { name: "Cost" }).click();
  await page.getByRole("slider", { name: "PUE" }).press("End");
  const cost = await detail
    .getByText("Annual power cost")
    .locator("../..")
    .locator("dd")
    .innerText();
  await page.setViewportSize({ width: 1024, height: 768 });
  const toolbar = detail.getByRole("toolbar");
  expect(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await button(page, "Compare").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Holyoke");
  await expect(dialog).toContainText("Chelsea");
  await expect(dialog.getByText(cost, { exact: true })).toHaveCount(2);
  await page.keyboard.press("Escape");
  await detail.getByRole("button", { name: /Examine/ }).click();
  await expect(dialog).toContainText("For developers");
  await dialog.getByRole("button", { name: /Screening report/ }).click();
  await expect(button(page, "Copy")).toBeEnabled();
  await expect(dialog).toContainText(cost);
  await expect(dialog).toContainText("Atlas scoring engine");
  await page.keyboard.press("Escape");
  const download = page.waitForEvent("download");
  await button(page, "Export").click();
  const evidence = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  expect(evidence.cell.town).toEqual("CHELSEA");
  expect(evidence.cost_scenario.pue).toEqual(1.8);
  expect(evidence.score.factors).toHaveLength(8);
  await button(page, "Sources").click();
  await expect(dialog).toContainText("Data sources");
});

test("layers, keyboard commands, exclusions, alternatives and a disconnected brief", async ({
  page,
}) => {
  await button(page, "Layers").click();
  for (const name of [
    "Transmission lines",
    "Protected open space",
    "FEMA 1% floodplain",
    "EJ block groups",
  ]) {
    const toggle = page.getByRole("switch", { name });
    await toggle.click();
    await expect(toggle).toBeChecked();
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("#map-layer-panel")).toBeHidden();
  const detail = inspector(page);
  await detail.getByRole("button", { name: /Quabbin/ }).click();
  await expect(detail.getByText("Fatal flaw")).toBeVisible();
  await page.keyboard.press("f");
  await expect(detail.getByRole("button", { name: /Dismiss/ })).toBeVisible();
  await page.keyboard.press("Meta+k");
  await page
    .getByRole("combobox", { name: "Search towns and commands" })
    .fill("Ludlow");
  await page.keyboard.press("Enter");
  await expect(detail.getByRole("heading", { name: "Ludlow" })).toBeVisible();
  await page.route("**/api/brief", (route) => route.abort());
  await page.keyboard.press("b");
  await expect(page.getByRole("dialog")).toContainText("Ludlow");
  await page.getByRole("dialog").getByRole("button", { name: /Screening report/ }).click();
  await expect(button(page, "Copy")).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  await expect(detail).toContainText("Screen a site");
});

test("switching cells replaces the inspector heading and clearing removes it", async ({
  page,
}) => {
  const detail = inspector(page);
  const headings = detail.getByRole("heading", { level: 2 });
  const map = page.locator(".maplibregl-canvas");
  const bounds = await map.boundingBox();
  let previous = "Site inspector";
  for (const x of [0.42, 0.48, 0.42, 0.48]) {
    await map.click({
      position: { x: bounds!.width * x, y: bounds!.height * 0.44 },
    });
    await expect(detail.getByText("Screening estimate", { exact: true })).toBeVisible();
    await expect(headings).toHaveCount(1);
    await expect(headings).not.toHaveText(previous);
    previous = await headings.innerText();
    await expect(detail.getByText(/km² cell/)).toHaveCount(1);
  }
  await button(page, "Close").click();
  await expect(detail.getByText("Screen a site")).toBeVisible();
  await expect(headings).toHaveText(["Site inspector"]);
  await expect(detail.getByText(/km² cell/)).toHaveCount(0);
});

test("desktop, tablet, phone and landscape layouts stay within the viewport", async ({
  page,
}) => {
  for (const [width, height] of [
    [1728, 991],
    [1500, 900],
    [1280, 720],
    [1024, 768],
    [820, 1180],
    [844, 390],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const box = document
              .querySelector(".map-canvas")!
              .getBoundingClientRect();
            const controls = document
              .querySelector(".maplibregl-ctrl-group")!
              .getBoundingClientRect();
            const reset = document
              .querySelector(".map-reset")!
              .getBoundingClientRect();
            const fits =
              (controls.height === 0 || reset.bottom <= controls.top) &&
              [
                "main",
                "header",
                ".map-frame",
                "#site-inspector",
                ".site-explorer",
                "[aria-label='Map status']",
              ].every((s) => {
                const el = document.querySelector(s)!;
                return el.scrollWidth <= el.clientWidth + 1;
              });
            return (
              fits &&
              box.width >= innerWidth * (innerWidth >= 1024 ? 0.5 : 0.99) &&
              box.height >= innerHeight * 0.52
            );
          }),
        { message: `Layout at ${width}×${height}` },
      )
      .toBe(true);
  }
});

test.describe("phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  test("tap a map cell, filter, change scenario, pin and return to the same map", async ({
    page,
  }) => {
    const map = page.locator(".maplibregl-canvas");
    const bounds = await map.boundingBox();
    await map.tap({
      position: { x: bounds!.width * 0.42, y: bounds!.height * 0.44 },
    });
    await expect(button(page, "Clear selection")).toBeVisible();
    await button(page, "Inspector").tap();
    await button(page, "Pin").tap();
    await button(page, "Sites").tap();
    await button(page, "Filters").tap();
    await button(page, "Industrial").tap();
    await button(page, "Filters").tap();
    await page.locator(".site-explorer tbody tr").first().tap();
    await expect(inspector(page)).toBeVisible();
    await button(page, "Scenario and tools").tap();
    await page.getByRole("combobox", { name: "Peak demand preset" }).tap();
    await page.getByRole("option", { name: "300 MW" }).tap();
    await page.getByRole("combobox", { name: "Cooling design" }).tap();
    await page.getByRole("option", { name: "Air cooled" }).tap();
    await page.getByRole("combobox", { name: "Scoring lens" }).tap();
    await page.getByRole("option", { name: "Developer" }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
    await expect(inspector(page)).toContainText("345 kV");
    await button(page, "Pin").tap();
    await button(page, "Scenario and tools").tap();
    await button(page, "Compare").tap();
    const table = page.getByRole("dialog").getByRole("table");
    await expect(table).toBeVisible();
    expect(
      await table.evaluate(
        (el) => el.scrollWidth <= el.parentElement!.clientWidth + 1,
      ),
    ).toBe(true);
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
    await button(page, "Map").tap();
    await expect(map).toBeVisible();
    await button(page, "Reset to statewide view").tap();
    await expect(button(page, "Clear selection")).toHaveCount(0);
  });
});

test("3D falls back to the local basemap without a tile service", async ({
  page,
}) => {
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.abort(),
  );
  await page.getByRole("radio", { name: "3D" }).click();
  await expect(
    page.getByText(/Street and building tiles could not load/),
  ).toBeVisible();
  await button(page, "Reset to statewide view").click();
  await expect(page.getByRole("radio", { name: "2D" })).toBeChecked();
  await expect(
    page.getByText(/Street and building tiles could not load/),
  ).toHaveCount(0);
});

test("keyboard grid controls and the pinned tab work on a small laptop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await button(page, "Show the site explorer").click();
  await page.locator(".site-explorer tbody tr").first().click();
  await expect(page.locator(".site-explorer")).toBeHidden();
  await page.keyboard.press("p");
  await button(page, "Show the site explorer").click();
  await page.getByRole("tab", { name: /Pinned/ }).click();
  await expect(page.locator(".site-explorer tbody tr")).toHaveCount(1);
  await page.keyboard.press("g");
  await expect(button(page, "Suitability legend")).toBeHidden();
  await page.keyboard.press("g");
  await expect(button(page, "Suitability legend")).toBeVisible();
});
