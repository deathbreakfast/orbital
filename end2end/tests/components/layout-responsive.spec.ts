import { test, expect } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";
import {
  expectDrawerOpen,
  setViewportPreset,
} from "../lib/preview/mobile";

test.describe("layout responsive sidebar", () => {
  test("LAY-MOB-01: Auto @ phone uses overlay drawer", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openComponentPreview(page, "layout");
    const host = page.getByTestId("layout-responsive-auto");
    await host.scrollIntoViewIfNeeded();
    await expect(host.getByTestId("layout-sidebar-drawer")).toHaveCount(0);
    await host.getByTestId("layout-sidebar-toggle").getByRole("button").click();
    await expectDrawerOpen(page);
    await expect(page.getByTestId("layout-responsive-nav")).toBeVisible();
  });

  test("LAY-MOB-02: Auto @ desktop keeps inline sidebar when open", async ({
    page,
  }) => {
    await setViewportPreset(page, "desktop");
    await openComponentPreview(page, "layout");
    const host = page.getByTestId("layout-responsive-auto");
    await host.scrollIntoViewIfNeeded();
    await host.getByTestId("layout-sidebar-toggle").getByRole("button").click();
    await expect(host.getByTestId("layout-responsive-nav")).toBeVisible();
    await expect(page.getByTestId("layout-sidebar-drawer")).toHaveCount(0);
  });

  test("LAY-MOB-01-sad: drawer dismiss closes", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openComponentPreview(page, "layout");
    const host = page.getByTestId("layout-responsive-auto");
    await host.getByTestId("layout-sidebar-toggle").getByRole("button").click();
    await expectDrawerOpen(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("layout-sidebar-drawer")).toBeHidden({
      timeout: 10_000,
    });
  });

  test("LAY-MOB-03: sidebar closed by default on phone", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openComponentPreview(page, "layout");
    const host = page.getByTestId("layout-responsive-auto");
    await host.scrollIntoViewIfNeeded();
    await expect(page.getByTestId("layout-sidebar-drawer")).toHaveCount(0);
  });

  test("LAY-MOB-04: open drawer closes across breakpoint", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openComponentPreview(page, "layout");
    const host = page.getByTestId("layout-responsive-auto");
    await host.getByTestId("layout-sidebar-toggle").getByRole("button").click();
    await expectDrawerOpen(page);
    await setViewportPreset(page, "desktop");
    await expect(page.getByTestId("layout-sidebar-drawer")).toHaveCount(0, {
      timeout: 10_000,
    });
  });

  test("LAY-MOB-05: phone drawer takes a tap as soon as it opens", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openComponentPreview(page, "layout", "layout-drawer-nav");
    const host = page.getByTestId("layout-drawer-nav");
    await host.getByTestId("layout-sidebar-toggle").getByRole("button").click();
    // No wait for the slide-in: a real click straight away, as a user tapping fast would.
    await page.getByTestId("layout-sidebar-drawer").getByRole("button", { name: "Topics" }).click();
    await expect(page.getByTestId("layout-drawer-nav-result")).toHaveText("Topics");
  });

  test("NAV-KBD-01: Enter on a focused drawer item activates it", async ({ page }) => {
    await setViewportPreset(page, "phone");
    await openComponentPreview(page, "layout", "layout-drawer-nav");
    const host = page.getByTestId("layout-drawer-nav");
    await host.getByTestId("layout-sidebar-toggle").getByRole("button").click();
    const item = page.getByTestId("layout-sidebar-drawer").getByRole("button", { name: "Subjects" });
    await item.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("layout-drawer-nav-result")).toHaveText("Subjects");
  });
});
