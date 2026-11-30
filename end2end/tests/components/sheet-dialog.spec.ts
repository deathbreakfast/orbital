import { test, expect, type Page } from "@playwright/test";
import { openComponentPreview, expectPreviewVariants } from "../lib/preview/navigation";
import { expectOverlayMostlyInViewport, setViewportPreset } from "../lib/preview/mobile";

async function openAssessInDrawer(page: Page) {
  await openComponentPreview(page, "sheet-dialog");
  await expectPreviewVariants(page, ["sheet-dialog-drawer"]);
  await page
    .getByTestId("sheet-dialog-drawer")
    .getByRole("button", { name: "Open discussion" })
    .click();
  await expect(page.getByTestId("sheet-dialog-drawer-sheet-root")).toBeVisible();
  await page.getByTestId("sheet-dialog-drawer-assess").getByRole("button").click();
  await expect(page.getByTestId("sheet-dialog-drawer-step")).toBeVisible();
}

test.describe("sheet dialog preview", () => {
  test("SD-01: opening a step replaces the root view", async ({ page }) => {
    await openAssessInDrawer(page);
    await expect(page.getByTestId("sheet-dialog-drawer-step-title")).toHaveText("Assess");
    await expect(page.getByTestId("sheet-dialog-drawer-step-body")).toContainText("Pick a stance");
    await expect(page.getByTestId("sheet-dialog-drawer-sheet-root")).toBeHidden();
    await expect(page.getByTestId("sheet-dialog-drawer-step-back").getByRole("button")).toBeFocused();
  });

  test("SD-02: Back returns to the root and keeps the drawer open", async ({ page }) => {
    await openAssessInDrawer(page);
    await page.getByTestId("sheet-dialog-drawer-step-back").getByRole("button").click();
    await expect(page.getByTestId("sheet-dialog-drawer-step")).toHaveCount(0);
    await expect(page.getByTestId("sheet-dialog-drawer-sheet-root")).toBeVisible();
    await expect(page.getByTestId("sheet-dialog-drawer-assess").getByRole("button")).toBeFocused();
  });

  test("SD-03: Escape closes the step only, then the drawer", async ({ page }) => {
    await openAssessInDrawer(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sheet-dialog-drawer-step")).toHaveCount(0);
    await expect(page.getByTestId("sheet-dialog-drawer-sheet-root")).toBeVisible();
    await expect(page.getByTestId("sheet-dialog-drawer-assess").getByRole("button")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sheet-dialog-drawer-sheet")).toBeHidden();
  });

  test("SD-04: nested steps go back one level at a time", async ({ page }) => {
    await openComponentPreview(page, "sheet-dialog");
    await expectPreviewVariants(page, ["sheet-dialog-nested"]);
    await page.getByTestId("sheet-dialog-nested-open-filters").getByRole("button").click();
    await expect(page.getByTestId("sheet-dialog-nested-filters")).toBeVisible();
    await expect(page.getByTestId("sheet-dialog-nested-sheet-root")).toBeHidden();
    await page.getByTestId("sheet-dialog-nested-open-topic").getByRole("button").click();
    await expect(page.getByTestId("sheet-dialog-nested-topic")).toBeVisible();
    await expect(page.getByTestId("sheet-dialog-nested-filters")).toBeHidden();

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sheet-dialog-nested-topic")).toHaveCount(0);
    await expect(page.getByTestId("sheet-dialog-nested-filters")).toBeVisible();

    await page.getByTestId("sheet-dialog-nested-filters-back").getByRole("button").click();
    await expect(page.getByTestId("sheet-dialog-nested-filters")).toHaveCount(0);
    await expect(page.getByTestId("sheet-dialog-nested-sheet-root")).toBeVisible();
  });

  test("SD-05: a row's step fills the sheet and returns focus to the row", async ({ page }) => {
    await openComponentPreview(page, "sheet-dialog");
    await expectPreviewVariants(page, ["sheet-dialog-rows"]);
    const trigger = page.getByTestId("sheet-dialog-rows-row-grace").getByRole("button", { name: "Assess" });
    await trigger.click();
    await expect(page.getByTestId("sheet-dialog-rows-step-grace-title")).toHaveText("Assess Grace");
    await expect(page.getByTestId("sheet-dialog-rows-step-ada")).toHaveCount(0);
    await expect(page.getByTestId("sheet-dialog-rows-sheet-root")).toBeHidden();
    await page.getByTestId("sheet-dialog-rows-step-grace-back").getByRole("button").click();
    await expect(page.getByTestId("sheet-dialog-rows-sheet-root")).toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test("SD-06: on a phone the step fits inside the bottom sheet", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openAssessInDrawer(page);
    await expectOverlayMostlyInViewport(page, page.getByTestId("sheet-dialog-drawer-step"));
    await expectOverlayMostlyInViewport(
      page,
      page.getByTestId("sheet-dialog-drawer-step-back").getByRole("button"),
    );
  });
});
