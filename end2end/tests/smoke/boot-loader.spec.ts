import { test, expect, type Page } from "@playwright/test";
import { previewUrl } from "../helpers";
import {
  readBootProgress,
  readBootProgressBar,
  waitForBootProgress,
  type BootProgressSnapshot,
} from "../lib/preview/boot-progress";
import { blockWasm, delayWasm } from "../lib/preview/wasm-delay";

function extractHead(html: string): string {
  const match = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  return match?.[1] ?? "";
}

const STEP_IDS = ["theme", "scripts", "styles", "wasm", "hydrate"] as const;
const PREVIEW_WASM = "**/*orbital-preview*.wasm";
/** theme, scripts and styles done out of five steps; the WASM step adds nothing until it completes. */
const WASM_STEP_PERCENT = 60;

async function sampleBootProgress(page: Page): Promise<BootProgressSnapshot> {
  const progress = await readBootProgress(page);
  expect(progress).not.toBeNull();
  return progress as BootProgressSnapshot;
}

test.describe("Boot loader", () => {
  test("B-01: SSR head and body include boot overlay contract", async ({ request }) => {
    const response = await request.get(previewUrl("/"));
    expect(response.ok()).toBeTruthy();

    const html = await response.text();
    const head = extractHead(html);

    expect(html).toContain('id="orbital-boot-overlay"');
    expect(html).toContain('data-testid="orbital-boot-overlay"');
    expect(html).toContain('data-testid="orbital-boot-loading"');
    expect(html).toContain('data-testid="orbital-boot-progress-bar"');
    expect(html).toContain('data-testid="orbital-boot-progress-label"');
    expect(html).toContain('data-testid="orbital-boot-progress-elapsed"');
    expect(html).toContain('class="orbital-boot-step__duration"');
    expect(html).toContain('data-testid="orbital-boot-steps"');
    for (const stepId of STEP_IDS) {
      expect(html).toContain(`data-testid="orbital-boot-step-${stepId}"`);
    }
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('role="dialog"');
    expect(html).not.toContain('data-testid="orbital-boot-spinner"');
    expect(head).toContain("#orbital-boot-overlay");
    expect(head).toContain("data-orbital-hydrated");
    expect(head).toContain("data-orbital-boot-loader");
    expect(head).toContain("data-orbital-boot-motion");
    expect(head).toContain("orbital-motion-fade-leave-active");
    expect(head).toContain("__orbitalBootProgress");
    expect(head).toContain("__orbitalBootDismissOverlay");
  });

  test("B-02: boot loading modal visible during slow WASM", async ({ page }) => {
    const WASM_DELAY_MS = 8_000;
    await delayWasm(page, WASM_DELAY_MS);

    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    const overlay = page.getByTestId("orbital-boot-overlay");
    await expect(overlay).toBeVisible({ timeout: 2_000 });
    await expect(page.getByTestId("orbital-boot-loading")).toBeVisible();
    await expect(page.getByTestId("orbital-boot-error")).toBeHidden();
    await expect(page.locator("html")).not.toHaveAttribute("data-orbital-hydrated", "true");
    await expect(overlay).toHaveCount(1);

    await page.waitForTimeout(2_000);
    await expect(overlay).toBeVisible();
  });

  test("B-03: boot progress advances during slow WASM and overlay clears after hydrate", async ({
    page,
  }) => {
    const WASM_DELAY_MS = 8_000;
    await delayWasm(page, WASM_DELAY_MS);

    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    const overlay = page.getByTestId("orbital-boot-overlay");
    await expect(overlay).toBeVisible({ timeout: 2_000 });

    await waitForBootProgress(
      page,
      (progress) =>
        progress.steps.theme === "complete" &&
        progress.steps.scripts === "complete" &&
        progress.steps.styles === "complete" &&
        progress.steps.wasm === "active" &&
        progress.percent > 0 &&
        progress.percent < 100,
      WASM_DELAY_MS,
    );

    const progressBar = page.getByTestId("orbital-boot-progress-bar");
    await expect(progressBar).toHaveAttribute("role", "progressbar");
    await expect(progressBar).toHaveAttribute("aria-valuemin", "0");
    await expect(progressBar).toHaveAttribute("aria-valuemax", "100");

    // No byte counts while the WASM downloads: the bar is indeterminate and the
    // label shows the completed-steps percent.
    const progress = await sampleBootProgress(page);
    expect(progress.percent).toBe(WASM_STEP_PERCENT);
    await expect(progressBar).toHaveAttribute("data-orbital-boot-indeterminate", "");
    await expect(progressBar).toHaveAttribute("aria-valuenow", String(WASM_STEP_PERCENT));
    await expect(page.getByTestId("orbital-boot-progress-label")).toHaveText(
      `${WASM_STEP_PERCENT}%`,
    );

    await expect(overlay).toBeHidden({ timeout: WASM_DELAY_MS + 15_000 });
    await expect(page.locator("html")).toHaveAttribute("data-orbital-hydrated", "true");
    await expect(page.getByTestId("preview-catalog-shell")).toBeVisible();
  });

  test("B-04: fast path hides overlay after hydration with no duplicates", async ({ page }) => {
    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("orbital-boot-overlay")).toBeHidden({
      timeout: 15_000,
    });
    await expect(page.locator("html")).toHaveAttribute("data-orbital-hydrated", "true");
    await expect(page.locator("#orbital-boot-overlay")).toHaveCount(0);
    await expect(page.getByTestId("preview-catalog-shell")).toBeVisible();
  });

  test("B-05: WASM load failure shows static error on overlay", async ({ page }) => {
    await blockWasm(page);
    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(page.locator("html")).toHaveAttribute("data-orbital-boot-state", "error", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("orbital-boot-error")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByText("Unable to load application")).toBeVisible();
    await expect(page.getByText("Startup failed")).toBeVisible();
    await expect(page.getByTestId("orbital-boot-loading")).toBeHidden();
    await expect(page.getByTestId("orbital-boot-overlay")).toHaveAttribute("aria-busy", "false");
    await expect(page.getByTestId("orbital-boot-overlay")).toBeVisible();
  });

  test("B-06: boot steps complete in order before wasm activates", async ({ page }) => {
    await delayWasm(page, 8_000);
    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await waitForBootProgress(page, (progress) => progress.currentStep === "wasm", 10_000);

    const progress = await sampleBootProgress(page);
    expect(progress.steps.theme).toBe("complete");
    expect(progress.steps.scripts).toBe("complete");
    expect(progress.steps.styles).toBe("complete");
    expect(progress.steps.wasm).toBe("active");
  });

  test("B-07: boot progress percent increases while wasm is active", async ({ page }) => {
    await delayWasm(page, 8_000);
    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await waitForBootProgress(page, (progress) => progress.steps.wasm === "active", 10_000);

    const first = await sampleBootProgress(page);
    await page.waitForTimeout(1_000);
    const second = await sampleBootProgress(page);

    expect(second.percent).toBeGreaterThanOrEqual(first.percent);
    const bar = await readBootProgressBar(page);
    expect(bar?.indeterminate).toBe(true);
  });

  test("B-08: loading modal exposes accessible progress semantics", async ({ page }) => {
    await delayWasm(page, 8_000);
    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    const overlay = page.getByTestId("orbital-boot-overlay");
    await expect(overlay).toHaveAttribute("aria-busy", "true");

    const progressBar = page.getByTestId("orbital-boot-progress-bar");
    await expect(progressBar).toHaveAttribute("role", "progressbar");
    await expect(progressBar).toHaveAttribute("aria-valuemin", "0");
    await expect(progressBar).toHaveAttribute("aria-valuemax", "100");

    const loadingDialog = page.getByTestId("orbital-boot-loading").getByRole("dialog");
    await expect(loadingDialog).toBeVisible();
    await expect(loadingDialog).toHaveAttribute("aria-modal", "true");
  });

  test("B-09: successful hydrate plays exit transition before overlay removal", async ({
    page,
  }) => {
    const reducedMotion = await page.evaluate(() =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    test.skip(reducedMotion, "Exit animation skipped when prefers-reduced-motion");

    // Cold path: boot past the ~1 s warm threshold, and routing bypasses the HTTP
    // cache so the WASM entry has a non-zero transferSize.
    await delayWasm(page, 1_500);
    await page.goto(previewUrl("/"), { waitUntil: "commit" });

    await page.waitForFunction(
      () => {
        const overlay = document.querySelector('[data-testid="orbital-boot-overlay"]');
        if (!overlay) return false;
        return (
          overlay.hasAttribute("data-orbital-boot-exiting") ||
          overlay.classList.contains("orbital-motion-fade-leave-active")
        );
      },
      { timeout: 15_000 },
    );

    await expect(page.getByTestId("orbital-boot-overlay")).toBeHidden({ timeout: 5_000 });
    await expect(page.locator("html")).toHaveAttribute("data-orbital-hydrated", "true");
    await expect(page.getByTestId("preview-catalog-shell")).toBeVisible();
  });

  test("B-10: WASM without Content-Length still boots and fetch stays native", async ({
    page,
  }) => {
    // Compressed responses (brotli/gzip through a CDN) reach the page with no
    // Content-Length. route.fulfill can't serve an encoded body (the browser
    // doesn't decode fulfilled bodies), so this drops the length and the
    // encoding from the real response, which is what the page sees either way.
    await page.route(PREVIEW_WASM, async (route) => {
      const response = await route.fetch();
      const headers = { ...response.headers() };
      delete headers["content-length"];
      delete headers["content-encoding"];
      headers["content-type"] = "application/wasm";
      await route.fulfill({ status: 200, headers, body: await response.body() });
    });

    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("orbital-boot-overlay")).toBeHidden({ timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-orbital-hydrated", "true");
    await expect(page.getByTestId("preview-catalog-shell")).toBeVisible();
    const fetchSource = await page.evaluate(() => window.fetch.toString());
    expect(fetchSource).toContain("[native code]");
  });

  test("B-11: warm second tab dismisses the overlay without the exit fade", async ({
    context,
  }) => {
    const first = await context.newPage();
    await first.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });
    await expect(first.locator("html")).toHaveAttribute("data-orbital-hydrated", "true", {
      timeout: 15_000,
    });

    const second = await context.newPage();
    await second.addInitScript(() => {
      const w = window as unknown as { __bootExitingSeen?: boolean };
      w.__bootExitingSeen = false;
      new MutationObserver((records) => {
        for (const record of records) {
          const el = record.target as Element;
          if (
            record.attributeName === "data-orbital-boot-exiting" &&
            el.id === "orbital-boot-overlay" &&
            el.hasAttribute("data-orbital-boot-exiting")
          ) {
            w.__bootExitingSeen = true;
          }
        }
      }).observe(document, {
        attributes: true,
        attributeFilter: ["data-orbital-boot-exiting"],
        subtree: true,
      });
    });
    await second.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(second.locator("html")).toHaveAttribute("data-orbital-hydrated", "true", {
      timeout: 15_000,
    });
    await expect(second.locator("#orbital-boot-overlay")).toHaveCount(0);
    await expect(second.getByTestId("preview-catalog-shell")).toBeVisible();
    const exitingSeen = await second.evaluate(
      () => (window as unknown as { __bootExitingSeen?: boolean }).__bootExitingSeen,
    );
    expect(exitingSeen).toBe(false);
  });

  test("B-12: WASM 404 shows the boot error panel", async ({ page }) => {
    await page.route(PREVIEW_WASM, (route) =>
      route.fulfill({ status: 404, contentType: "text/plain", body: "not found" }),
    );
    await page.goto(previewUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(page.locator("html")).toHaveAttribute("data-orbital-boot-state", "error", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("orbital-boot-error")).toBeVisible();
    await expect(page.getByText("Unable to load application")).toBeVisible();
    await expect(page.getByTestId("orbital-boot-overlay")).toBeVisible();
  });
});
