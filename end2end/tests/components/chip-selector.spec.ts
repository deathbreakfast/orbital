import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { openComponentPreview } from "../lib/preview/navigation";

const EXAMPLES = [
  "chip-selector-default",
  "chip-selector-linked",
  "chip-selector-badges",
  "chip-selector-wrap",
  "chip-selector-remove-last",
  "chip-selector-single",
  "chip-selector-persona",
  "chip-selector-persona-multi",
  "chip-selector-groups",
  "chip-selector-disabled",
  "chip-selector-avatars",
  "chip-selector-server",
  "chip-selector-read-only",
];

// Examples with an input, so their list can open.
const EDITABLE = EXAMPLES.filter((id) => id !== "chip-selector-read-only");

// The default example's wrapper is chip-selector-default, not the helper's
// `${slug}-preview` fallback.
const openChipSelector = (page: Page) =>
  openComponentPreview(page, "chip-selector", "chip-selector-default");

const control = (wrapper: Locator) => wrapper.locator(".orbital-tag-picker-control");
const chips = (wrapper: Locator) => wrapper.locator(".orbital-tag");
const input = (wrapper: Locator) => wrapper.locator("input[role='combobox']");
const option = (wrapper: Locator, name: string) =>
  wrapper.locator(".orbital-tag-picker-option", { hasText: name });
const activeOption = (wrapper: Locator) =>
  wrapper.locator(".orbital-tag-picker-option[data-activedescendant-focusvisible]");
const panel = (wrapper: Locator) => wrapper.locator(".orbital-tag-picker__panel");
const chevron = (wrapper: Locator) => wrapper.locator(".orbital-tag-picker-control__expand-icon");

test.describe("chip-selector preview", () => {
  test("CS-01: picking an option adds an outlined chip inside the input", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-default");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveCount(0);
    await expect(input(wrapper)).toHaveAttribute("placeholder", "No tags. Search or create one");
    await input(wrapper).click();
    await option(wrapper, "security").click();
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper)).toHaveText("security");
    await expect(chips(wrapper)).toHaveClass(/orbital-tag--outline/);
    await expect(control(wrapper).locator(".orbital-tag")).toHaveCount(1);
    await expect(input(wrapper)).toHaveAttribute("placeholder", "Add a tag");
  });

  test("CS-02: typing filters the option list", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-default");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    await input(wrapper).pressSequentially("sec");
    await expect(option(wrapper, "security")).toBeVisible();
    await expect(option(wrapper, "billing")).toHaveCount(0);
  });

  test("CS-11: Space types into the input and filters a two-word name", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-default");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    await input(wrapper).pressSequentially("Fresh Tag");
    await expect(input(wrapper)).toHaveValue("Fresh Tag");
    await expect(chips(wrapper)).toHaveCount(0);
    await expect(option(wrapper, "Fresh Tag")).toBeVisible();
    await expect(option(wrapper, "billing")).toHaveCount(0);
    await input(wrapper).press("ArrowDown");
    await input(wrapper).press("Enter");
    await expect(chips(wrapper)).toHaveText("Fresh Tag");
  });

  test("CS-12: a two-word query with no match shows no options and adds no chip", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-default");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    await input(wrapper).pressSequentially("zzz qqq");
    await expect(input(wrapper)).toHaveValue("zzz qqq");
    await expect(wrapper.locator(".orbital-tag-picker-option")).toHaveCount(0);
    await input(wrapper).press("Enter");
    await expect(chips(wrapper)).toHaveCount(0);
  });

  test("CS-13: Space in the closed, empty input types a space and adds no chip", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-default");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).focus();
    await input(wrapper).press("Space");
    await expect(input(wrapper)).toHaveValue(" ");
    await expect(chips(wrapper)).toHaveCount(0);
  });

  test("CS-14: tabbing into the input and typing opens the list", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-default");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).focus();
    await input(wrapper).press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(input(wrapper)).toBeFocused();
    await expect(input(wrapper)).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.type("f");
    await expect(input(wrapper)).toHaveAttribute("aria-expanded", "true");
    await expect(option(wrapper, "Fresh Tag")).toBeVisible();
  });

  test("CS-03: chips link to their record and each has a remove button", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-linked");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveCount(2);
    await expect(wrapper.locator("a[href='/tag/tg-7c1e']")).toHaveText("billing");
    await expect(wrapper.getByRole("button", { name: "Remove billing" })).toBeVisible();
    await wrapper.getByRole("button", { name: "Remove billing" }).click();
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper)).toHaveText("security");
  });

  test("CS-04: Backspace in the empty input removes the last chip", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-linked");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).focus();
    await input(wrapper).press("Backspace");
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper)).toHaveText("billing");
    // Text in the input is edited first; chips stay.
    await input(wrapper).pressSequentially("x");
    await input(wrapper).press("Backspace");
    await expect(chips(wrapper)).toHaveCount(1);
  });

  test("CS-05: blocked-by chips carry a status badge", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-badges");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveCount(2);
    await expect(chips(wrapper).first().locator(".orbital-badge")).toHaveText("Done");
    await expect(wrapper.getByRole("button", { name: "Remove Draft invoice schema" })).toBeVisible();
  });

  test("CS-06: many chips wrap and the field grows without sideways overflow", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-wrap");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveCount(9);
    const box = await control(wrapper).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(90);
    const overflow = await control(wrapper).evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    for (const chip of await chips(wrapper).all()) {
      const c = await chip.boundingBox();
      expect(c).not.toBeNull();
      expect(c!.x).toBeGreaterThanOrEqual(box!.x - 1);
      expect(c!.x + c!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
    }
  });

  test("CS-07: removing the last chip shows the empty hint and keeps the height", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-remove-last");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveCount(1);
    const before = await control(wrapper).boundingBox();
    await wrapper.getByRole("button", { name: "Remove Billing revamp" }).click();
    await expect(chips(wrapper)).toHaveCount(0);
    await expect(input(wrapper)).toHaveAttribute("placeholder", "Not in a project. Search projects");
    await expect(input(wrapper)).toBeFocused();
    const after = await control(wrapper).boundingBox();
    expect(Math.abs(after!.height - before!.height)).toBeLessThanOrEqual(1);
  });

  test("CS-08: single mode replaces the chip on the next pick", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-single");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveText("Payments roadmap");
    await input(wrapper).click();
    await option(wrapper, "Security review Q4").click();
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper)).toHaveText("Security review Q4");
  });

  test("CS-09: Persona selector shows a Persona, hides it while typing, and shows the pick", async ({
    page,
  }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-persona");
    await wrapper.scrollIntoViewIfNeeded();
    const selected = control(wrapper).locator(".orbital-persona");
    await expect(selected).toHaveCount(1);
    await expect(selected).toContainText("Theo Brandt");
    await expect(selected).toContainText("Person");
    await expect(chips(wrapper)).toHaveCount(0);

    await input(wrapper).click();
    await input(wrapper).pressSequentially("Pa");
    await expect(selected).toHaveCount(0);
    await expect(option(wrapper, "Payments").locator(".orbital-persona")).toBeVisible();
    await expect(option(wrapper, "Paula Mendes")).toBeVisible();
    await expect(option(wrapper, "Theo Brandt")).toHaveCount(0);

    await option(wrapper, "Payments").click();
    await expect(selected).toHaveCount(1);
    await expect(selected).toContainText("Payments");
    await expect(selected).toContainText("Team · Acme Robotics");
  });

  test("CS-10: Persona chips carry an avatar", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-persona-multi");
    await wrapper.scrollIntoViewIfNeeded();
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper).locator(".orbital-chip-selector__chip-avatar")).toHaveCount(1);
    await input(wrapper).click();
    await option(wrapper, "Theo Brandt").click();
    await expect(chips(wrapper)).toHaveCount(2);
  });

  test("CS-11: groups show a header and caption, are named by the header, and pick into chips", async ({
    page,
  }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-groups");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    const recent = wrapper.getByRole("group", { name: "Recent" });
    const directory = wrapper.getByRole("group", { name: "Acme directory" });
    await expect(recent).toBeVisible();
    await expect(directory).toBeVisible();
    await expect(directory).toHaveAccessibleDescription("From Google Workspace");
    await expect(directory.locator(".orbital-tag-picker-option-group__caption")).toHaveText(
      "From Google Workspace",
    );
    await expect(recent.getByRole("option")).toHaveCount(2);
    await expect(directory.getByRole("option")).toHaveCount(2);
    // Kind badges show on the option rows.
    await expect(option(wrapper, "Lena Kovac").locator(".orbital-badge")).toHaveText("Guest");
    await option(wrapper, "Paula Mendes").click();
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper)).toContainText("Paula Mendes");
  });

  test("CS-12: typing hides groups with no match, and a query matching nothing shows no group", async ({
    page,
  }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-groups");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    await input(wrapper).pressSequentially("paula");
    await expect(wrapper.getByRole("group", { name: "Acme directory" })).toBeVisible();
    await expect(wrapper.getByRole("group", { name: "Recent" })).toHaveCount(0);
    await expect(wrapper.locator(".orbital-tag-picker-option-group__label", { hasText: "Recent" })).toHaveCount(0);
    await expect(wrapper.getByRole("option")).toHaveCount(1);
    await input(wrapper).fill("");
    await input(wrapper).pressSequentially("nobody-here");
    await expect(wrapper.locator(".orbital-tag-picker-option-group")).toHaveCount(0);
    await expect(wrapper.getByRole("option")).toHaveCount(0);
    await expect(chips(wrapper)).toHaveCount(0);
  });

  test("CS-13: arrow keys skip disabled options and Enter picks the next enabled one", async ({
    page,
  }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-disabled");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    await expect(option(wrapper, "Theo Brandt")).toHaveAttribute("aria-disabled", "true");
    await expect(option(wrapper, "Lena Kovac")).toHaveAttribute("aria-disabled", "true");
    await expect(option(wrapper, "Paula Mendes")).toHaveAttribute("aria-disabled", "false");
    // Theo is first in the list but disabled, so the first stop is Paula.
    await input(wrapper).press("ArrowDown");
    await expect(activeOption(wrapper)).toHaveCount(1);
    await expect(activeOption(wrapper)).toContainText("Paula Mendes");
    // Lena is disabled, so the next stop is Ines.
    await input(wrapper).press("ArrowDown");
    await expect(activeOption(wrapper)).toContainText("Ines Okafor");
    await input(wrapper).press("ArrowUp");
    await expect(activeOption(wrapper)).toContainText("Paula Mendes");
    await input(wrapper).press("Enter");
    await expect(chips(wrapper)).toHaveCount(1);
    await expect(chips(wrapper)).toContainText("Paula Mendes");
  });

  test("CS-14: clicking a disabled option adds no chip", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-disabled");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    await expect(option(wrapper, "Theo Brandt")).toHaveClass(/orbital-tag-picker-option--disabled/);
    await option(wrapper, "Theo Brandt").click({ force: true });
    await expect(chips(wrapper)).toHaveCount(0);
    await expect(option(wrapper, "Theo Brandt")).toHaveAttribute("aria-selected", "false");
  });

  test("CS-15: each open list sits under its control, start-aligned and as wide", async ({ page }) => {
    await openChipSelector(page);
    for (const testId of EDITABLE) {
      const wrapper = page.getByTestId(testId);
      // Start of the viewport, so the list has room below and doesn't flip above.
      await wrapper.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await input(wrapper).click();
      await expect(panel(wrapper)).toBeVisible();
      // Poll: the panel is placed a frame after it opens. On failure the message
      // carries the measured offsets.
      await expect
        .poll(async () => {
          const c = (await control(wrapper).boundingBox())!;
          const p = (await panel(wrapper).boundingBox())!;
          const gap = p.y - (c.y + c.height);
          const ok =
            Math.abs(p.x - c.x) <= 1 && Math.abs(p.width - c.width) <= 1 && gap >= -1 && gap <= 16;
          return ok
            ? "aligned"
            : `${testId}: control ${JSON.stringify(c)} panel ${JSON.stringify(p)} gap ${gap}`;
        })
        .toBe("aligned");
      await input(wrapper).press("Escape");
      await expect(panel(wrapper)).toBeHidden();
    }
  });

  test("CS-16: the chevron is centred on the control's height, also when chips wrap", async ({ page }) => {
    await openChipSelector(page);
    for (const testId of EDITABLE) {
      const wrapper = page.getByTestId(testId);
      await wrapper.scrollIntoViewIfNeeded();
      const c = (await control(wrapper).boundingBox())!;
      const i = (await chevron(wrapper).boundingBox())!;
      expect(Math.abs(i.y + i.height / 2 - (c.y + c.height / 2)), testId).toBeLessThanOrEqual(1);
      expect(i.x + i.width, testId).toBeLessThanOrEqual(c.x + c.width);
    }
  });

  test("CS-17: avatar photos show on option rows and the selected Persona", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-avatars");
    await wrapper.scrollIntoViewIfNeeded();
    const selected = control(wrapper).locator(".orbital-chip-selector__selected[data-value='ines']");
    await expect(selected.locator(".orbital-avatar__image")).toHaveAttribute("src", /pravatar\.cc.*img=5/);
    await input(wrapper).click();
    const theo = wrapper.locator(".orbital-tag-picker-option[data-value='theo']");
    await expect(theo.locator(".orbital-avatar__image")).toHaveAttribute("src", /pravatar\.cc.*img=12/);
    // No photo: initials.
    const payments = wrapper.locator(".orbital-tag-picker-option[data-value='payments']");
    await expect(payments.locator(".orbital-avatar__image")).toHaveCount(0);
    await expect(payments.locator(".orbital-avatar__initials")).toBeVisible();
  });

  test("CS-18: server search shows a status line, keeps an empty section, and skips the local filter", async ({
    page,
  }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-server");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    const status = wrapper.getByRole("status");
    await expect(status).toHaveText("Type 2 or more letters");
    const recent = wrapper.getByRole("group", { name: "Recent" });
    await expect(recent).toBeVisible();
    await expect(recent.locator(".orbital-chip-selector__group-empty")).toHaveText("No recent picks");
    await expect(wrapper.getByRole("group", { name: "Directory" })).toHaveCount(0);
    // The status line is not an option and not inside the listbox.
    await expect(wrapper.getByRole("listbox").getByRole("status")).toHaveCount(0);
    await expect(wrapper.getByRole("option")).toHaveCount(0);

    // "tm-" matches the team's id, not its name: only a server match keeps it.
    await input(wrapper).pressSequentially("tm-");
    const payments = wrapper.locator(".orbital-tag-picker-option[data-value='tm-payments']");
    await expect(payments).toBeVisible();
    await expect(payments).toContainText("Payments");
    await expect(status).toBeHidden();
    await expect(recent).toBeVisible();

    await input(wrapper).fill("");
    await input(wrapper).pressSequentially("zzz");
    await expect(status).toHaveText("No one matches.");
    await expect(wrapper.getByRole("option")).toHaveCount(0);

    await input(wrapper).fill("");
    await input(wrapper).pressSequentially("tm-");
    await payments.click();
    await expect(control(wrapper).locator(".orbital-tag[data-value='tm-payments']")).toContainText("Payments");
  });

  test("CS-19: read-only shows the picks with no input, remove buttons or chevron", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-read-only");
    await wrapper.scrollIntoViewIfNeeded();
    const group = wrapper.getByRole("group", { name: "Assignees" });
    await expect(group).toHaveAttribute("aria-disabled", "true");
    await expect(chips(wrapper)).toHaveCount(2);
    await expect(wrapper.locator(".orbital-tag[data-value='theo']")).toContainText("Theo Brandt");
    await expect(input(wrapper)).toHaveCount(0);
    await expect(wrapper.getByRole("button")).toHaveCount(0);
    await expect(chevron(wrapper)).toHaveCount(0);
    await control(wrapper).click();
    await expect(page.getByRole("option", { name: "Payments" })).toHaveCount(0);
    await expect(chips(wrapper)).toHaveCount(2);
  });

  test("CS-20: option rows carry data-value and data-disabled", async ({ page }) => {
    await openChipSelector(page);
    const wrapper = page.getByTestId("chip-selector-disabled");
    await wrapper.scrollIntoViewIfNeeded();
    await input(wrapper).click();
    const theo = wrapper.locator(".orbital-tag-picker-option[data-value='theo']");
    const paula = wrapper.locator(".orbital-tag-picker-option[data-value='paula']");
    await expect(theo).toHaveAttribute("data-disabled", "true");
    await expect(theo).toContainText("Theo Brandt");
    await expect(paula).not.toHaveAttribute("data-disabled");
    await paula.click();
    await expect(control(wrapper).locator(".orbital-tag[data-value='paula']")).toContainText("Paula Mendes");
  });

  test("CS-A1: axe clean in dark and light at 390px and desktop", async ({ page }) => {
    await openChipSelector(page);
    // Collect every serious violation across examples and modes, then assert
    // once, so a run reports all of them.
    const found: string[] = [];
    const scan = async (label: string, excludeLinks = false) => {
      for (const testId of EXAMPLES) {
        await page.getByTestId(testId).scrollIntoViewIfNeeded();
        let axe = new AxeBuilder({ page }).include(`[data-testid='${testId}']`);
        // The light theme's link token is 4.32:1 on white everywhere, not only
        // here; Magnon task 907a1086-d8d4-4898-89b0-da01d3240c35 fixes the token.
        if (excludeLinks) axe = axe.exclude(".orbital-chip-selector a.orbital-link");
        // Badge's Brand tint text (brand-fg-secondary) is 4.14:1 on its light
        // background in every Badge, not only here; follow-up
        // avatar-badge-contrast fixes the token.
        if (excludeLinks) axe = axe.exclude(".orbital-chip-selector .orbital-badge--tint.orbital-badge--brand");
        const results = await axe.analyze();
        for (const v of results.violations) {
          if (v.impact !== "critical" && v.impact !== "serious") continue;
          for (const node of v.nodes) {
            found.push(`${label} ${testId}: ${v.id} ${node.target.join(" ")} ${node.failureSummary ?? ""}`);
          }
        }
      }
    };
    const desktop = page.viewportSize() ?? { width: 1280, height: 720 };

    // The preview shell starts in dark mode.
    await scan("dark desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await scan("dark 390px");

    await page.setViewportSize(desktop);
    const themeSwitch = page.getByTestId("preview-theme-toggle").locator("input[role=switch]");
    await themeSwitch.click();
    await expect(themeSwitch).not.toBeChecked();
    await scan("light desktop", true);
    await page.setViewportSize({ width: 390, height: 844 });
    await scan("light 390px", true);
    expect(found).toEqual([]);
  });
});
