import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openComponentPreview, scrollIntoPreviewView } from "../lib/preview/navigation";
test.describe("combobox primitive preview", () => {

  test("CB-01: basic combobox preview renders", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    await expect(page.getByTestId("combobox-preview")).toBeVisible({ timeout: 30_000 });
  });

  test("CB-02: typing opens listbox options", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const input = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await input.fill("ap");
    await expect(page.locator(".orbital-listbox .orbital-combobox-option").first()).toBeVisible();
  });

  test("CB-03: arrow down and enter select active option", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const input = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await input.click();
    await input.press("ArrowDown");
    await expect(page.locator(".orbital-combobox-option[data-activedescendant-focusvisible]").first())
      .toBeVisible();
    await input.press("Enter");
    await expect(input).toHaveValue("Apple");
  });

  test("CB-filter: disable_filter keeps non-matching options visible and focusable", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-no-local-filter");
    await wrapper.scrollIntoViewIfNeeded();
    const input = wrapper.locator("input[role='combobox']");
    await input.fill("ap");
    const zucchini = page.locator(".orbital-listbox .orbital-combobox-option", { hasText: "Zucchini" });
    await expect(zucchini).toBeVisible();
    await expect(zucchini).not.toHaveClass(/orbital-combobox-option--hidden/);
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await expect(zucchini).toHaveAttribute("data-activedescendant-focusvisible", /.*/);
  });

  test("CB-04: clearable combobox clears current selection", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    await page.getByTestId("combobox-clearable").scrollIntoViewIfNeeded();
    const wrapper = page.getByTestId("combobox-clearable");
    await expect(wrapper.locator(".orbital-combobox__clear-icon")).toBeVisible();
    await wrapper.locator(".orbital-combobox__clear-icon").click();
    await expect(wrapper.locator("input[role='combobox']")).toHaveValue("");
  });

  test("CB-05: disabled combobox cannot be edited", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    await page.getByTestId("combobox-disabled").scrollIntoViewIfNeeded();
    await expect(page.getByTestId("combobox-disabled").locator("input[role='combobox']")).toBeDisabled();
  });

  test("CB-06: multiselect toggles selected options", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    await page.getByTestId("combobox-multiselect").scrollIntoViewIfNeeded();
    const input = page.getByTestId("combobox-multiselect").locator("input[role='combobox']");
    await input.click();
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(page.locator(".orbital-combobox-option--selected").first()).toBeVisible();
  });

  test("CB-space: Space types in a multiselect input instead of selecting", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-multiselect");
    await wrapper.scrollIntoViewIfNeeded();
    const input = wrapper.locator("input[role='combobox']");
    await input.click();
    // Retry the typing until the list has filtered, so a slow hydrate under load can't race the keys.
    await expect(async () => {
      await input.fill("");
      await input.pressSequentially("Dark R");
      await expect(input).toHaveValue("Dark R");
      await expect(
        page.locator(".orbital-combobox-option:not(.orbital-combobox-option--hidden)", { hasText: "Dark Red" }),
      ).toBeVisible({ timeout: 2_000 });
    }).toPass();
    await expect(page.locator(".orbital-combobox-option--selected")).toHaveCount(0);
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(page.locator(".orbital-combobox-option--selected")).toHaveCount(1);
  });

  test("CB-space-nomatch: a spaced query with no match types and selects nothing", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-multiselect");
    await wrapper.scrollIntoViewIfNeeded();
    const input = wrapper.locator("input[role='combobox']");
    await input.click();
    await input.pressSequentially("zz yy");
    await expect(input).toHaveValue("zz yy");
    await expect(page.locator(".orbital-combobox-option--selected")).toHaveCount(0);
  });

  test("CB-07: field label is associated with combobox input", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    await page.getByTestId("combobox-field").scrollIntoViewIfNeeded();
    const labelFor = await page.getByTestId("combobox-field").locator("label").getAttribute("for");
    const inputId = await page.getByTestId("combobox-field")
      .locator("input[role='combobox']")
      .getAttribute("id");
    expect(labelFor).toEqual(inputId);
  });

  test("CB-08: typing filters options visually", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const input = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await input.fill("ban");
    await expect(
      page.locator(".orbital-combobox-option:not(.orbital-combobox-option--hidden)", { hasText: "Apple" }),
    ).toHaveCount(0);
    await expect(
      page.locator(".orbital-combobox-option:not(.orbital-combobox-option--hidden)", { hasText: "Banana" }),
    ).toBeVisible();
  });

  test("CB-A1: no aria-prohibited-attr in empty and selected states", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const scan = async (testId: string) => {
      const region = page.getByTestId(testId);
      await region.scrollIntoViewIfNeeded();
      // The bare demo inputs have no Field label (CB-07 covers labelling), so skip that one rule.
      const results = await new AxeBuilder({ page })
        .include(`[data-testid='${testId}']`)
        .disableRules(["label"])
        .analyze();
      expect(results.violations.filter((v) => v.id === "aria-prohibited-attr")).toEqual([]);
      expect(
        results.violations.filter((v) => v.impact === "critical" || v.impact === "serious"),
      ).toEqual([]);
    };

    // Empty state renders the chevron.
    await scan("combobox-preview");
    await expect(
      page.getByTestId("combobox-preview").locator(".orbital-combobox__expand-icon"),
    ).toHaveCount(1);

    // Selected state renders the Clear button.
    const preview = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await preview.click();
    await preview.press("ArrowDown");
    await preview.press("Enter");
    await expect(preview).toHaveAttribute("aria-expanded", "false");
    await scan("combobox-preview");

    await scan("combobox-clearable");
    await scan("combobox-disabled");
    await scan("combobox-disabled-selected");

    const multi = page.getByTestId("combobox-clearable-multiselect");
    await multi.scrollIntoViewIfNeeded();
    const multiInput = multi.locator("input[role='combobox']");
    await multiInput.click();
    await multiInput.press("ArrowDown");
    await multiInput.press("Enter");
    await multiInput.press("Tab");
    await expect(multiInput).toHaveAttribute("aria-expanded", "false");
    await scan("combobox-clearable-multiselect");
  });

  test("CB-A2: expand icon is decorative and still toggles the listbox", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-preview");
    const icon = wrapper.locator(".orbital-combobox__expand-icon");
    const input = wrapper.locator("input[role='combobox']");
    await expect(icon).toHaveAttribute("aria-hidden", "true");
    await expect(icon).not.toHaveAttribute("aria-label", /.*/);
    await expect(wrapper.getByRole("button", { name: "Open" })).toHaveCount(0);

    await icon.click();
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await expect(input).toBeFocused();
    await icon.click();
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(input).toBeFocused();
  });

  for (const key of ["Enter", "Space"]) {
    test(`CB-A3: Clear button is a Tab stop and ${key} clears`, async ({ page }) => {
      await openComponentPreview(page, "combobox");
      const wrapper = page.getByTestId("combobox-clearable");
      await wrapper.scrollIntoViewIfNeeded();
      const input = wrapper.locator("input[role='combobox']");
      const clear = wrapper.getByRole("button", { name: "Clear" });
      await expect(clear).toBeVisible();

      await input.focus();
      await page.keyboard.press("Tab");
      await expect(clear).toBeFocused();
      const outline = await clear.evaluate((el) => getComputedStyle(el).outlineStyle);
      expect(outline).not.toBe("none");

      await page.keyboard.press(key);
      await expect(input).toHaveValue("");
      await expect(clear).toHaveCount(0);
      await expect(input).toBeFocused();
    });
  }

  test("CB-A4: mouse click on Clear resets and leaves the input focused", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-clearable");
    await wrapper.scrollIntoViewIfNeeded();
    await wrapper.getByRole("button", { name: "Clear" }).click();
    const input = wrapper.locator("input[role='combobox']");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
  });

  test("CB-A6: clear_label overrides the Clear button name", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-clear-label");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(wrapper.getByRole("button", { name: "Effacer" })).toBeVisible();
    await expect(wrapper.getByRole("button", { name: "Clear" })).toHaveCount(0);
  });

  test("CB-A5: keyboard Clear empties a multiselect selection", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-clearable-multiselect");
    await wrapper.scrollIntoViewIfNeeded();
    const input = wrapper.locator("input[role='combobox']");
    const selected = page.locator(".orbital-combobox-option--selected");
    await input.click();
    await input.press("ArrowDown");
    await input.press("Enter");
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(selected).toHaveCount(2);

    await input.press("Escape");
    await input.press("Tab");
    const clear = wrapper.getByRole("button", { name: "Clear" });
    await expect(clear).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(clear).toHaveCount(0);
    await input.click();
    await expect(selected).toHaveCount(0);
  });

  test("CB-A7: Escape closes the multiselect listbox after Enter-select", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-clearable-multiselect");
    await wrapper.scrollIntoViewIfNeeded();
    const input = wrapper.locator("input[role='combobox']");
    await input.click();
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(input).toHaveAttribute("aria-expanded", "true");

    await input.press("Escape");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(input).toBeFocused();

    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-expanded", "true");
  });

  test("CB-A6: Clear is disabled with a disabled combobox", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const wrapper = page.getByTestId("combobox-disabled-selected");
    await wrapper.scrollIntoViewIfNeeded();
    const input = wrapper.locator("input[role='combobox']");
    const clear = wrapper.getByRole("button", { name: "Clear" });
    await expect(input).toBeDisabled();
    await expect(clear).toBeDisabled();
    await clear.click({ force: true });
    await expect(input).toHaveValue("Apple");
    await expect(clear).toBeVisible();
  });

  test("CB-09: aria-controls names the listbox element", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const input = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await input.click();
    const controls = await input.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    const listbox = page.locator(`[id="${controls}"]`);
    await expect(listbox).toHaveAttribute("role", "listbox");
    await expect(listbox.getByRole("option", { name: "Apple" })).toBeVisible();
  });

  test("CB-10: picking an option closes the listbox", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const input = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await input.click();
    const listbox = page.locator(`[id="${await input.getAttribute("aria-controls")}"]`);
    await listbox.getByRole("option", { name: "Banana" }).click();
    await expect(input).toHaveValue("Banana");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(listbox).toBeHidden();
    // Typing in the field again reopens it.
    await input.fill("App");
    await expect(listbox).toBeVisible();
  });

  test("CB-11: only the combobox in use shows its listbox", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const first = page.getByTestId("combobox-preview").locator("input[role='combobox']");
    await first.click();
    const firstList = page.locator(`[id="${await first.getAttribute("aria-controls")}"]`);
    await firstList.getByRole("option", { name: "Apple" }).click();

    const city = page.getByTestId("combobox-field").locator("input[role='combobox']");
    await scrollIntoPreviewView(city);
    await city.click();
    await city.fill("Port");
    const cityList = page.locator(`[id="${await city.getAttribute("aria-controls")}"]`);
    await expect(cityList.getByRole("option", { name: "Portland" })).toBeVisible();
    await expect(firstList).toBeHidden();
    await expect(page.getByRole("listbox")).toHaveCount(1);
    await cityList.getByRole("option", { name: "Portland" }).click();
    await expect(city).toHaveValue("Portland");
    await expect(first).toHaveValue("Apple");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });

  test("CB-SEC-01: secondary line renders under the label and describes the option", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const root = page.getByTestId("combobox-secondary");
    await scrollIntoPreviewView(root);
    const input = root.locator("input[role='combobox']");
    await input.click();
    await input.press("ArrowDown");
    const option = page.getByRole("option", { name: /Small pool/ });
    const secondary = option.locator(".orbital-combobox-option__secondary");
    await expect(secondary).toHaveText("2 vCPU, 4 GB, 3 workers");
    const describedBy = await option.getAttribute("aria-describedby");
    expect(describedBy).toEqual(await secondary.getAttribute("id"));
    const labelBox = await option.locator(".orbital-combobox-option__label").boundingBox();
    const secondaryBox = await secondary.boundingBox();
    expect(secondaryBox!.y).toBeGreaterThan(labelBox!.y);
  });

  test("CB-SEC-02: keyboard still picks an option that has secondary text", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const root = page.getByTestId("combobox-secondary");
    await scrollIntoPreviewView(root);
    const input = root.locator("input[role='combobox']");
    await input.click();
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(input).toHaveValue("Small pool");
  });

  test("CB-12: options replaced after typing: ArrowDown then Enter picks the first current option", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const root = page.getByTestId("combobox-replaced-options");
    await scrollIntoPreviewView(root);
    const input = root.locator("input[role='combobox']");
    await input.click();
    // "an" matches the recent Banana row, which the search results then replace.
    await input.fill("an");
    const listbox = page.locator(".orbital-listbox");
    await expect(listbox.locator(".orbital-combobox-option[data-value='mango']")).toBeVisible();
    await expect(listbox.locator(".orbital-combobox-option[data-value='recent:banana']")).toHaveCount(0);
    // The removed row is no longer the active descendant.
    await expect(input).not.toHaveAttribute("aria-activedescendant", /.+/);
    await input.press("ArrowDown");
    await expect(listbox.locator(".orbital-combobox-option[data-value='banana']"))
      .toHaveAttribute("data-activedescendant-focusvisible", /.*/);
    await input.press("Enter");
    await expect(input).toHaveValue("Banana");
    await expect(root.getByTestId("combobox-replaced-options-picked")).toHaveText("banana");
  });

  test("CB-13: options replaced after typing keep the active value when it is still listed", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const root = page.getByTestId("combobox-replaced-options");
    await scrollIntoPreviewView(root);
    const input = root.locator("input[role='combobox']");
    await input.click();
    await input.fill("an");
    const listbox = page.locator(".orbital-listbox");
    const option = (value: string) => listbox.locator(`.orbital-combobox-option[data-value='${value}']`);
    await expect(option("mango")).toBeVisible();
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await expect(option("mango")).toHaveAttribute("data-activedescendant-focusvisible", /.*/);
    // "ang" makes Mango active, then the search answers with a fresh Mango row.
    await input.press("g");
    await expect(option("banana")).toHaveCount(0);
    await expect(option("mango")).toHaveAttribute("data-activedescendant-focusvisible", /.*/);
    const activeId = await input.getAttribute("aria-activedescendant");
    expect(activeId).toBeTruthy();
    await expect(page.locator(`[id="${activeId}"]`)).toHaveAttribute("data-value", "mango");
    await input.press("Enter");
    await expect(input).toHaveValue("Mango");
    await expect(root.getByTestId("combobox-replaced-options-picked")).toHaveText("mango");
  });

  test("CB-14: the selected slot draws values inline and the control grows to fit", async ({ page }) => {
    await openComponentPreview(page, "combobox");
    const root = page.getByTestId("combobox-selected-slot");
    await scrollIntoPreviewView(root);
    const control = root.locator(".orbital-combobox");
    const value = control.locator(".orbital-combobox__value");
    await expect(value.getByText("red", { exact: true })).toBeVisible();
    await expect(value.getByText("blue", { exact: true })).toBeVisible();
    const input = value.locator("input[role='combobox']");
    await expect(input).toBeVisible();
    await input.click();
    for (const name of ["Green", "Yellow", "Purple"]) {
      await page.locator(".orbital-listbox .orbital-combobox-option", { hasText: name }).click();
    }
    await expect(value.getByText("purple", { exact: true })).toBeVisible();
    const controlBox = (await control.boundingBox())!;
    const valueBox = (await value.boundingBox())!;
    expect(controlBox.height).toBeGreaterThanOrEqual(valueBox.height);
    expect(valueBox.y).toBeGreaterThanOrEqual(controlBox.y);
  });
});
