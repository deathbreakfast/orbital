import { test, expect, type Locator, type Page } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";

// The load-error previews use a fetcher that always fails and counts its calls
// ("data-table-error-calls"), so Try again shows up as one more call.

async function openPreview(page: Page, testId: string): Promise<Locator> {
  await openComponentPreview(page, "data-table-data-source", testId);
  const preview = page.getByTestId(testId);
  await preview.scrollIntoViewIfNeeded();
  return preview;
}

test.describe("data-table load error", () => {
  test("a failed fetch shows the error and Try again, not the empty state", async ({ page }) => {
    const preview = await openPreview(page, "data-table-error-preview");

    const error = preview.getByTestId("data-table-error");
    await expect(error).toBeVisible();
    await expect(error.getByTestId("data-table-error-message")).toHaveText(
      /The run store didn't answer \(503\)/,
    );
    await expect(error.getByTestId("data-table-error-retry")).toHaveText("Try again");
    await expect(preview.getByTestId("data-table-empty")).toHaveCount(0);
    await expect(preview.getByTestId("data-table-no-results")).toHaveCount(0);
    // The toolbar and its search stay usable.
    await expect(preview.getByTestId("data-table-quick-search")).toBeVisible();
  });

  test("Try again calls the fetcher again", async ({ page }) => {
    const preview = await openPreview(page, "data-table-error-preview");
    const calls = preview.getByTestId("data-table-error-calls");
    await expect(preview.getByTestId("data-table-error")).toBeVisible();
    const before = Number(await calls.textContent());
    expect(before).toBeGreaterThan(0);

    await preview.getByTestId("data-table-error-retry").click();

    await expect(calls).toHaveText(String(before + 1));
    await expect(preview.getByTestId("data-table-error")).toBeVisible();
  });

  test("a custom error slot replaces the default view", async ({ page }) => {
    const preview = await openPreview(page, "data-table-error-custom-preview");
    const custom = preview.getByTestId("custom-error");
    await expect(custom).toContainText("Couldn't load runs: The run store didn't answer (503)");
    await expect(preview.getByTestId("data-table-error-retry")).toHaveCount(0);
    await expect(custom.getByRole("button", { name: "Reload runs" })).toBeVisible();
  });

  test("infinite scroll: a failed first page shows the error, and Try again fetches again", async ({
    page,
  }) => {
    const preview = await openPreview(page, "data-table-infinite-error-preview");
    const calls = preview.getByTestId("data-table-infinite-error-calls");
    const error = preview.getByTestId("data-table-error");
    await expect(error).toBeVisible();
    await expect(error.getByTestId("data-table-error-message")).toHaveText(
      /The run store didn't answer \(503\)/,
    );
    await expect(preview.getByTestId("data-table-empty")).toHaveCount(0);
    // Let the browser's own first fetch settle, then Try again adds exactly one call.
    let before = -1;
    await expect
      .poll(
        async () => {
          const now = Number(await calls.textContent());
          const settled = now === before;
          before = now;
          return settled;
        },
        { intervals: [500], timeout: 15000 },
      )
      .toBe(true);

    await error.getByTestId("data-table-error-retry").click();

    await expect(calls).toHaveText(String(before + 1));
    await expect(error).toBeVisible();
  });

  test("infinite scroll: a failed later page keeps the rows, and Try again loads it", async ({
    page,
  }) => {
    const preview = await openPreview(page, "data-table-infinite-more-error-preview");
    const inlineError = preview.getByTestId("data-table-infinite-error");
    const scrollHost = preview.getByTestId("data-table-scroll");
    const firstRow = preview.getByText("User 1", { exact: true });
    await expect(firstRow).toBeVisible();

    // Scroll to the bottom until the third page is requested and fails.
    await expect
      .poll(async () => {
        await scrollHost.evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        });
        return inlineError.isVisible();
      })
      .toBe(true);
    await expect(preview.getByTestId("data-table-error")).toHaveCount(0);
    await expect(firstRow).toBeVisible();
    await expect(inlineError.getByTestId("data-table-infinite-error-message")).toHaveText(
      /The run store didn't answer \(503\)/,
    );

    await preview.getByTestId("data-table-infinite-more-error-recover").click();
    await inlineError.getByTestId("data-table-infinite-error-retry").click();

    await expect(inlineError).toHaveCount(0);
    // The retry appends the failed page: pages 1 and 2 stay, and none repeats.
    for (const name of ["User 1", "User 6", "User 11"]) {
      await expect(preview.getByText(name, { exact: true })).toHaveCount(1);
    }
  });
});
