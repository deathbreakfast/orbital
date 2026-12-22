import { test, expect, type Locator, type Page } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";

const NNBSP = " ";

async function open(page: Page, testId: string): Promise<Locator> {
  await openComponentPreview(page, "currency-input", testId);
  const preview = page.getByTestId(testId).first();
  await preview.scrollIntoViewIfNeeded();
  return preview;
}

function amount(preview: Locator): Locator {
  return preview.getByTestId("currency-input").locator("input").first();
}

test.describe("currency input preview", () => {
  test("CI-01: en-US puts the symbol first and groups with commas", async ({ page }) => {
    const preview = await open(page, "currency-input-basic");
    const row = preview.getByTestId("currency-input");
    await expect(row.locator(".orbital-input__prefix")).toHaveText("$");
    await expect(row.locator(".orbital-input__suffix")).toHaveCount(0);
    await expect(amount(preview)).toHaveValue("1,234.56");
    await expect(preview.getByTestId("currency-input-basic-value")).toHaveText("1234.56");
  });

  test("CI-02: de-DE puts the symbol after and swaps the separators", async ({ page }) => {
    const preview = await open(page, "currency-input-de");
    const row = preview.getByTestId("currency-input");
    await expect(row.locator(".orbital-input__suffix")).toHaveText("€");
    await expect(row.locator(".orbital-input__prefix")).toHaveCount(0);
    await expect(amount(preview)).toHaveValue("1.234,56");
  });

  test("CI-03: fr, de-CH and en-IN group their own way", async ({ page }) => {
    await open(page, "currency-input-locales");
    await expect(amount(page.getByTestId("currency-input-fr"))).toHaveValue(`1${NNBSP}234,56`);
    await expect(amount(page.getByTestId("currency-input-ch"))).toHaveValue("1’234.56");
    await expect(amount(page.getByTestId("currency-input-in"))).toHaveValue("12,34,567.00");
  });

  test("CI-04: focus shows the plain number and blur formats it", async ({ page }) => {
    const preview = await open(page, "currency-input-de");
    const input = amount(preview);
    await input.focus();
    await expect(input).toHaveValue("1234,56");
    await input.fill("2500,5");
    await expect(input).toHaveValue("2500,5");
    await input.blur();
    await expect(input).toHaveValue("2.500,50");
  });

  test("CI-05: typing updates the canonical value", async ({ page }) => {
    const preview = await open(page, "currency-input-basic");
    const input = amount(preview);
    await input.fill("99.5");
    await expect(preview.getByTestId("currency-input-basic-value")).toHaveText("99.5");
    await input.blur();
    await expect(input).toHaveValue("99.50");
    await expect(preview.getByTestId("currency-input-basic-value")).toHaveText("99.5");
  });

  test("CI-06: pasted text is normalised", async ({ page }) => {
    const preview = await open(page, "currency-input-basic");
    const input = amount(preview);
    await input.fill("USD 1,234.5");
    await expect(input).toHaveValue("1234.5");
    await expect(preview.getByTestId("currency-input-basic-value")).toHaveText("1234.5");
    await input.fill(" $2000 ");
    await expect(input).toHaveValue("2000");
  });

  test("CI-07: an extra decimal is rejected and the last good text is kept", async ({ page }) => {
    const preview = await open(page, "currency-input-reject");
    const input = amount(preview);
    const notice = preview.getByTestId("currency-input-notice");
    await input.focus();
    await page.keyboard.press("End");
    await page.keyboard.type("5");
    await expect(input).toHaveValue("12.34");
    await expect(notice).toHaveText("Up to 2 decimal places. Kept 12.34.");
    // A good edit clears the notice.
    await page.keyboard.press("Backspace");
    await expect(notice).toHaveText("");
  });

  test("CI-08: letters are rejected", async ({ page }) => {
    const preview = await open(page, "currency-input-basic");
    const input = amount(preview);
    await input.fill("120");
    await input.press("End");
    await page.keyboard.type("a");
    await expect(input).toHaveValue("120");
    await expect(preview.getByTestId("currency-input-notice")).toContainText("Only digits and .");
  });

  test("CI-09: a minus is refused unless allow_negative is set", async ({ page }) => {
    const refused = await open(page, "currency-input-basic");
    const input = amount(refused);
    await input.fill("45");
    await input.press("Home");
    await page.keyboard.type("-");
    await expect(input).toHaveValue("45");
    await expect(refused.getByTestId("currency-input-notice")).toContainText(
      "This amount can't be negative.",
    );

    const allowed = page.getByTestId("currency-input-negative");
    await allowed.scrollIntoViewIfNeeded();
    await expect(amount(allowed)).toHaveValue("-45.00");
    await amount(allowed).fill("-12.5");
    await expect(amount(allowed)).toHaveValue("-12.5");
  });

  test("CI-10: the currency Select redraws the symbol and rounds for JPY", async ({ page }) => {
    const preview = await open(page, "currency-input-multi");
    const select = preview.getByTestId("currency-input-select").locator("select");
    const row = preview.getByTestId("currency-input");
    await expect(row.locator(".orbital-input__prefix")).toHaveText("$");
    await expect(amount(preview)).toHaveValue("1,234.56");

    await select.selectOption("EUR");
    await expect(row.locator(".orbital-input__prefix")).toHaveText("€");
    await expect(amount(preview)).toHaveValue("1,234.56");

    await select.selectOption("JPY");
    await expect(row.locator(".orbital-input__prefix")).toHaveText("¥");
    await expect(amount(preview)).toHaveValue("1,235");
    await expect(preview.getByTestId("currency-input-multi-value")).toHaveText("1235");
    await expect(preview.getByTestId("currency-input-notice")).toContainText("JPY has no decimal places");
  });

  test("CI-11: yen refuses decimals", async ({ page }) => {
    const preview = await open(page, "currency-input-multi");
    await preview.getByTestId("currency-input-select").locator("select").selectOption("JPY");
    const input = amount(preview);
    await input.focus();
    await page.keyboard.press("End");
    await page.keyboard.type(".");
    await expect(input).toHaveValue("1235");
    await expect(preview.getByTestId("currency-input-notice")).toContainText("JPY has no decimal places.");
  });

  test("CI-12: disabled disables the input", async ({ page }) => {
    const preview = await open(page, "currency-input-disabled");
    await expect(amount(preview)).toBeDisabled();
    await expect(amount(preview)).toHaveValue("250.00");
  });
});
