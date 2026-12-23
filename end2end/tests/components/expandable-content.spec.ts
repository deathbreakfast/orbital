import { test, expect, type Page } from "@playwright/test";
import {
  expectPreviewVariants,
  openComponentPreview,
  scrollIntoPreviewView,
} from "../lib/preview/navigation";

async function open(page: Page) {
  await openComponentPreview(page, "expandable-content");
}

test.describe("expandable content preview", () => {
  test("EC-01: long content starts clamped with a See more toggle", async ({ page }) => {
    await open(page);
    const body = page.getByTestId("expandable-content-preview-content-body");
    const toggle = page.getByTestId("expandable-content-preview-content-toggle");

    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("type", "button");
    await expect(toggle).toHaveAccessibleName("See more");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(body).toHaveClass(/orbital-expandable-content__body--clamped/);
    const bodyId = await body.getAttribute("id");
    expect(bodyId).toBeTruthy();
    await expect(toggle).toHaveAttribute("aria-controls", bodyId!);

    // Clamped at three Body1 lines, well short of the full markdown.
    const { clientHeight, scrollHeight } = await body.evaluate((el) => ({
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    }));
    expect(scrollHeight).toBeGreaterThan(clientHeight + 1);
  });

  test("EC-02: clicking expands in place without navigating", async ({ page }) => {
    await open(page);
    const body = page.getByTestId("expandable-content-preview-content-body");
    const toggle = page.getByTestId("expandable-content-preview-content-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const url = page.url();

    await toggle.click();

    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName("See less");
    await expect(body).not.toHaveClass(/orbital-expandable-content__body--clamped/);
    await expect(toggle).toBeFocused();
    expect(page.url()).toBe(url);
    // The height animates; poll until the whole body shows.
    await expect
      .poll(() => body.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeLessThanOrEqual(1);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAccessibleName("See more");
    await expect(body).toHaveClass(/orbital-expandable-content__body--clamped/);
    expect(page.url()).toBe(url);
  });

  test("EC-03: content that fits shows no toggle and no clamp", async ({ page }) => {
    await open(page);
    await expectPreviewVariants(page, ["expandable-content-fits"]);
    const root = page.getByTestId("expandable-content-fits-content");
    await expect(root).toBeVisible();
    // The toggle is rendered hidden until the content is measured after mount.
    await expect(page.getByTestId("expandable-content-fits-content-toggle")).toHaveCount(0);
    await expect(page.getByTestId("expandable-content-fits-content-body")).not.toHaveClass(
      /orbital-expandable-content__body--clamped/,
    );
  });

  test("EC-04: a controlled signal opens it from outside", async ({ page }) => {
    await open(page);
    await expectPreviewVariants(page, ["expandable-content-controlled"]);
    const variant = page.getByTestId("expandable-content-controlled");
    await scrollIntoPreviewView(variant);
    const toggle = page.getByTestId("expandable-content-controlled-content-toggle");
    const state = page.getByTestId("expandable-content-controlled-state");

    await expect(toggle).toHaveAccessibleName("Show full policy");
    await expect(state).toHaveText("Collapsed");

    await variant.getByRole("button", { name: "Toggle from outside" }).click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName("Hide full policy");
    await expect(state).toHaveText("Expanded");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(state).toHaveText("Collapsed");
  });
});
