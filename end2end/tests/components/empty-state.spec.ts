import { test, expect } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";
test.describe("empty-state preview", () => {
  test("ES-01: illustrated empty state shows message", async ({ page }) => {
    await openComponentPreview(page, "empty-state");
    await expect(page.getByText("No items found")).toBeVisible();
  });

  test("ES-02: search empty state shows guidance", async ({ page }) => {
    await openComponentPreview(page, "empty-state");
    await expect(page.getByText("Try adjusting your search or filters.")).toBeVisible();
  });

  test("ES-03: dynamic message follows page state", async ({ page }) => {
    await openComponentPreview(page, "empty-state", "empty-state-dynamic");
    const section = page.getByTestId("empty-state-dynamic");
    await expect(section.getByText("No threads on Turnout chart here")).toBeVisible();
    await section.getByRole("button", { name: "Budget table" }).click();
    await expect(section.getByText("No threads on Budget table here")).toBeVisible();
    await expect(section.getByText("Threads you start on it appear here.")).toBeVisible();
  });
});
