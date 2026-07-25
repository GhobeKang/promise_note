import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("@visual @a11y renders an accessible route shell", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Promise Archive" })).toBeVisible();
  await expect(new AxeBuilder({ page }).analyze()).resolves.toMatchObject({ violations: [] });
});
