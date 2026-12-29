import { test, expect } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";
test.describe("motion reduced motion preview", () => {
  test("MR-01: prefers-reduced-motion uses instant transitions when respected", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openComponentPreview(page, "motion-reduced-motion", "motion-reduced-motion-preview");

    const respect = page.getByTestId("motion-reduced-respect");
    const ignore = page.getByTestId("motion-reduced-ignore");
    await expect(respect).toBeVisible({ timeout: 30_000 });
    await expect(ignore).toBeVisible();

    // Transition durations are only non-zero while the enter/leave "-active" class is on the
    // element (about 200ms), so sample them as the class appears instead of reading afterwards.
    await page.evaluate(() => {
      const seen: Record<string, string[]> = { respect: [], ignore: [] };
      (window as unknown as { __motionSeen: typeof seen }).__motionSeen = seen;
      const watch = (testId: string, key: string) => {
        const sample = () => {
          const el = document.querySelector(`[data-testid="${testId}"]`);
          if (el && /-(enter|leave)-active/.test(el.className)) {
            seen[key].push(getComputedStyle(el).transitionDuration);
          }
        };
        new MutationObserver(sample).observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["class"],
        });
      };
      watch("motion-reduced-respect", "respect");
      watch("motion-reduced-ignore", "ignore");
    });

    await page.getByRole("button", { name: "Toggle" }).click();
    await expect(respect).toBeHidden();
    await page.getByRole("button", { name: "Toggle" }).click();
    await expect(respect).toBeVisible();

    const seen = () =>
      page.evaluate(
        () => (window as unknown as { __motionSeen: Record<string, string[]> }).__motionSeen,
      );
    await expect.poll(async () => (await seen()).respect.length).toBeGreaterThan(0);
    await expect.poll(async () => (await seen()).ignore.length).toBeGreaterThan(0);

    const { respect: respectDurations, ignore: ignoreDurations } = await seen();
    for (const d of respectDurations) expect(d).toMatch(/0\.001s|0s|1ms/);
    for (const d of ignoreDurations) expect(d).toMatch(/0\.2s|200ms/);
  });
});
