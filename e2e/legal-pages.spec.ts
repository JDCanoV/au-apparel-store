import { expect, test } from "@playwright/test";

import { commonMessages } from "../src/lib/i18n/messages/common";
import { legalMessages } from "../src/lib/i18n/messages/legal";

test("footer links open the returns and shipping pages with store data", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("link", { name: commonMessages.en.footer.returnsLink }).click();
  await expect(page.getByRole("heading", { level: 1, name: legalMessages.en.returns.title })).toBeVisible();
  // Mandatory ACL wording and the return window read from store_settings.
  await expect(page.getByText(/cannot be excluded under the Australian Consumer Law/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /exchanges within \d+ days/ })).toBeVisible();

  await page.getByRole("link", { name: commonMessages.en.footer.shippingLink }).click();
  await expect(page.getByRole("heading", { level: 1, name: legalMessages.en.shipping.title })).toBeVisible();
  await expect(page.getByText(/Standard shipping: \$\d+\.\d{2}\./)).toBeVisible();
  await expect(page.getByText(/FREE shipping on orders of 3 or more items/)).toBeVisible();
});
