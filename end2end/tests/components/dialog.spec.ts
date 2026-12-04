import { test, expect, type Locator, type Page } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";
import { expectTeleportedRole } from "../lib/preview/overlays";
import { WasmPanicGuard } from "../lib/preview/wasm-panics";
test.describe("dialog primitive preview", () => {

  test("DL-01: trigger opens dialog with preview content", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-basic").getByRole("button", { name: "Open dialog" }).click();
    await expectTeleportedRole(page, "dialog");
    await expect(page.getByTestId("dialog-preview")).toContainText("Save your changes?");
  });

  test("DL-01b: the dialog is named by its title", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-basic").getByRole("button", { name: "Open dialog" }).click();
    await expect(page.getByRole("dialog", { name: "Confirm" })).toBeVisible();
  });

  test("DL-02: trigger opens closed dialog", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    const trigger = page.getByTestId("dialog-trigger");
    await trigger.scrollIntoViewIfNeeded();
    await expect(page.getByTestId("dialog-trigger-content")).toBeHidden();
    await trigger.getByRole("button", { name: "Open dialog" }).click();
    await expect(page.getByTestId("dialog-trigger-content")).toBeVisible();
  });

  test("DL-03: non-dismissible mask ignores backdrop click", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-modal").scrollIntoViewIfNeeded();
    await page.getByTestId("dialog-modal").getByRole("button", { name: "Open modal" }).click();
    await expect(page.getByTestId("dialog-modal-content")).toBeVisible();
    const backdrop = page
      .locator(".orbital-dialog")
      .filter({ has: page.getByTestId("dialog-modal-content") })
      .locator(".orbital-backdrop");
    await backdrop.click({ force: true });
    await expect(page.getByTestId("dialog-modal-content")).toBeVisible();
  });

  test("DL-04: dialog actions footer renders cancel button", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-actions").scrollIntoViewIfNeeded();
    await page.getByTestId("dialog-actions").getByRole("button", { name: "Open dialog" }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Cancel" })).toBeVisible();
  });

  test("DL-05: escape closes esc-enabled dialog", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-esc").scrollIntoViewIfNeeded();
    await page.getByTestId("dialog-esc").getByRole("button", { name: "Open dialog" }).click();
    const dialog = page.getByRole("dialog").filter({ hasText: "Press Escape to close" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("DL-06: opening moves focus in and Tab wraps inside the dialog", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    const section = page.getByTestId("dialog-focus");
    await section.scrollIntoViewIfNeeded();
    await section.getByRole("button", { name: "Open dialog" }).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog").filter({ hasText: "First" });
    const first = dialog.getByRole("button", { name: "First" });
    const last = dialog.getByRole("button", { name: "Last" });
    await expect(first).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(last).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(first).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(last).toBeFocused();
  });

  test("DL-09: closing returns focus to the trigger", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    const section = page.getByTestId("dialog-focus");
    await section.scrollIntoViewIfNeeded();
    const trigger = section.getByRole("button", { name: "Open dialog" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog").filter({ hasText: "First" });
    await expect(dialog.getByRole("button", { name: "First" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("DL-10: a dialog with no controls focuses its surface and keeps Tab there", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    const section = page.getByTestId("dialog-theme");
    await section.scrollIntoViewIfNeeded();
    await section.getByRole("button", { name: "Open dialog" }).focus();
    await page.keyboard.press("Enter");
    const surface = page.getByRole("dialog").filter({ hasText: "Themed dialog surface" });
    await expect(surface).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(surface).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(surface).toBeFocused();
  });

  test("DL-07: dialog surface uses theme background token", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-theme").scrollIntoViewIfNeeded();
    await page.getByTestId("dialog-theme").getByRole("button", { name: "Open dialog" }).click();
    const surface = page.getByRole("dialog").filter({ hasText: "Themed dialog surface" });
    await expect(surface).toBeVisible();
    const opacity = await surface.evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(opacity)).toBeGreaterThan(0);
    const box = await surface.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);
  });

  test("DL-08: dialog scrim uses shared orbital-backdrop", async ({ page }) => {
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-basic").getByRole("button", { name: "Open dialog" }).click();
    const scrim = page.locator(".orbital-dialog .orbital-backdrop").first();
    await expect(scrim).toBeVisible();
    const bg = await scrim.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe("rgba(0, 0, 0, 0)");
    expect(bg).not.toBe("transparent");
  });

  async function openLate(page: import("@playwright/test").Page, testId: string) {
    await openComponentPreview(page, "dialog", "dialog-basic");
    const section = page.getByTestId(testId);
    await section.scrollIntoViewIfNeeded();
    const trigger = section.getByRole("button", { name: "Open dialog" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    return { trigger, dialog: page.getByRole("dialog") };
  }

  test("DL-11: content that mounts after the dialog opens receives focus", async ({ page }) => {
    const { trigger, dialog } = await openLate(page, "dialog-late-focus");
    await expect(dialog).toBeFocused();
    const late = dialog.getByRole("button", { name: "Late control" });
    await expect(late).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(late).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("DL-12: content that mounts after the dialog closed leaves focus on the trigger", async ({ page }) => {
    const { trigger, dialog } = await openLate(page, "dialog-late-after-close");
    await expect(dialog).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    // The timer keeps running after close, so the control mounts into the closed dialog.
    await expect(page.getByTestId("dialog-late-after-close-control")).toBeAttached();
    await expect(trigger).toBeFocused();
  });

  test("DL-22: closing right after opening keeps focus on the trigger", async ({ page }) => {
    const { trigger, dialog } = await openLate(page, "dialog-late-focus");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    // Watch every frame past the late content's 300 ms timer: focus must not drop to the body.
    const lost = await page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const opener = document.activeElement;
          const seen: string[] = [];
          const start = performance.now();
          const tick = () => {
            const active = document.activeElement;
            if (active !== opener) seen.push(active?.tagName ?? "none");
            if (performance.now() - start < 700) requestAnimationFrame(tick);
            else resolve(seen);
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(lost).toEqual([]);
    await expect(page.getByTestId("dialog-late-control")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("DL-13: reopening focuses the late content again", async ({ page }) => {
    const { trigger, dialog } = await openLate(page, "dialog-late-focus");
    const late = dialog.getByRole("button", { name: "Late control" });
    await expect(late).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeFocused();
    await expect(late).toBeFocused();
  });

  test("DL-14: a control enabled after the dialog opens receives focus", async ({ page }) => {
    const { dialog } = await openLate(page, "dialog-late-enabled");
    await expect(dialog.getByRole("button", { name: "Enabled later" })).toBeFocused();
  });

  test("DL-14b: a control revealed after the dialog opens receives focus", async ({ page }) => {
    const { dialog } = await openLate(page, "dialog-late-revealed");
    await expect(dialog.getByRole("button", { name: "Revealed later" })).toBeFocused();
  });

  test("DL-15: late content does not take focus the user already placed in the dialog", async ({ page }) => {
    const { dialog } = await openLate(page, "dialog-late-placed");
    const block = dialog.getByTestId("dialog-late-block");
    await block.click();
    await expect(block).toBeFocused();
    // The fixture waits two seconds, so the click above lands before the control mounts.
    const late = dialog.getByRole("button", { name: "Late control" });
    await expect(late).toBeVisible();
    await expect(block).toBeFocused();
    await expect(late).not.toBeFocused();
  });

  test("DL-16: an element made reachable by a tabindex change receives focus", async ({ page }) => {
    const { dialog } = await openLate(page, "dialog-late-tabindex");
    await expect(dialog.getByTestId("dialog-late-tabbable")).toBeFocused();
  });

  async function openSized(page: Page, slug: string, size: string) {
    await openComponentPreview(page, "dialog", slug);
    const root = page.getByTestId(slug);
    await root.scrollIntoViewIfNeeded();
    await root.getByRole("button", { name: `Open ${size}` }).click();
    const content = page.getByTestId(`dialog-size-${size}`);
    await expect(content).toBeVisible();
    return page.locator(".orbital-dialog-surface").filter({ has: content });
  }

  async function width(surface: Locator) {
    const box = await surface.boundingBox();
    expect(box).not.toBeNull();
    return box!.width;
  }

  test("DL-17: a large dialog is wider than 600px and at most 960px", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const surface = await openSized(page, "dialog-sizes", "large");
    const w = await width(surface);
    expect(w).toBeGreaterThan(600);
    expect(w).toBeLessThanOrEqual(960);
  });

  test("DL-18: a dialog without a size keeps the 600px maximum", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openComponentPreview(page, "dialog", "dialog-basic");
    await page.getByTestId("dialog-basic").getByRole("button", { name: "Open dialog" }).click();
    const surface = page.getByRole("dialog", { name: "Confirm" });
    await expect(surface).toBeVisible();
    expect(await width(surface)).toBeLessThanOrEqual(600);
  });

  test("DL-19: a full dialog fills the viewport less its margin", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const surface = await openSized(page, "dialog-sizes", "full");
    await expect
      .poll(async () => (await surface.boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(1280 - 48 - 1);
    const box = (await surface.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(1280 - 48 + 1);
    expect(box.height).toBeGreaterThanOrEqual(800 - 48 - 1);
    expect(box.height).toBeLessThanOrEqual(800 - 48 + 1);
  });

  test("DL-20: on a phone a large dialog fits the screen width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const surface = await openSized(page, "dialog-sizes", "large");
    expect(await width(surface)).toBeLessThanOrEqual(390 - 32);
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflows).toBe(false);
  });

  test("DL-21: the large dialog keeps its theme background in dark mode", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openComponentPreview(page, "dialog", "dialog-sizes");
    await page.getByTestId("preview-theme-toggle").locator("input").click();
    const root = page.getByTestId("dialog-sizes");
    await root.scrollIntoViewIfNeeded();
    await root.getByRole("button", { name: "Open large" }).click();
    const surface = page
      .locator(".orbital-dialog-surface")
      .filter({ has: page.getByTestId("dialog-size-large") });
    await expect(surface).toBeVisible();
    const { bg, canvas } = await surface.evaluate((el) => {
      const probe = document.createElement("div");
      probe.style.backgroundColor = "var(--orb-color-surface-canvas)";
      el.parentElement!.appendChild(probe);
      const canvas = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { bg: getComputedStyle(el).backgroundColor, canvas };
    });
    expect(bg).not.toBe("rgba(0, 0, 0, 0)");
    expect(bg).toBe(canvas);
  });

  test("DL-22: a dialog removed as it opens does not panic", async ({ page }) => {
    const guard = new WasmPanicGuard(page);
    await openComponentPreview(page, "dialog", "dialog-removed-on-open");
    const root = page.getByTestId("dialog-removed-on-open");
    await root.scrollIntoViewIfNeeded();
    const trigger = root.getByRole("button", { name: "Open and remove" });
    for (let i = 0; i < 3; i++) {
      await trigger.click();
      // Let every focus frame run (MOUNT_FRAMES is 10).
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            let n = 0;
            const tick = () => (++n >= 15 ? resolve() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
          }),
      );
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
    guard.assertClean();
  });
});
