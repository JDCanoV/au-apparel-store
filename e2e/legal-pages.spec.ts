import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { commonMessages } from "../src/lib/i18n/messages/common";
import { legalMessages } from "../src/lib/i18n/messages/legal";
import { privacyMessages } from "../src/lib/i18n/messages/legal-privacy";
import { termsMessages } from "../src/lib/i18n/messages/legal-terms";
import { FREE_SHIPPING_MIN_ITEMS, formatAud } from "../src/lib/money";
import { resolveShippingZone, type ZoneMatcher } from "../src/lib/shipping";

test("footer links open the legal pages with store data", async ({ page }) => {
  const db = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
  let auZone: ZoneMatcher | null = null;
  try {
    const activeZones = await db<ZoneMatcher[]>`
      select id, name, countries, is_rest_of_world, is_active, standard_cents, express_cents
        from shipping_zones
       where is_active = true`;
    auZone = resolveShippingZone(activeZones, "AU");
  } finally {
    await db.end();
  }
  if (!auZone) throw new Error("No active AU shipping zone found");

  await page.goto("/");

  await page.getByRole("link", { name: commonMessages.en.footer.returnsLink }).click();
  await expect(page.getByRole("heading", { level: 1, name: legalMessages.en.returns.title })).toBeVisible();
  // Mandatory ACL wording and the return window read from store_settings.
  await expect(page.getByText(/cannot be excluded under the Australian Consumer Law/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /exchanges within \d+ days/ })).toBeVisible();

  await page.getByRole("link", { name: commonMessages.en.footer.shippingLink }).click();
  await expect(page.getByRole("heading", { level: 1, name: legalMessages.en.shipping.title })).toBeVisible();
  await expect(
    page.getByText(`Standard shipping: ${formatAud(auZone.standard_cents)} (3–4 business days).`),
  ).toBeVisible();
  if (auZone.express_cents !== null && auZone.express_cents !== undefined) {
    await expect(
      page.getByText(`Express shipping: ${formatAud(auZone.express_cents)} (1–2 business days).`),
    ).toBeVisible();
  }
  await expect(
    page.getByText(`FREE Standard shipping on orders of ${FREE_SHIPPING_MIN_ITEMS} or more items.`),
  ).toBeVisible();

  await page.getByRole("link", { name: commonMessages.en.footer.termsLink }).click();
  await expect(page.getByRole("heading", { level: 1, name: termsMessages.en.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: "22. General" })).toBeVisible();
  // GST sentence follows store_settings.gst_registered (false by default).
  await expect(page.getByText(termsMessages.en.gstNotRegistered)).toBeVisible();

  await page.getByRole("link", { name: commonMessages.en.footer.privacyLink }).click();
  await expect(page.getByRole("heading", { level: 1, name: privacyMessages.en.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: "9. Cookies" })).toBeVisible();
  await expect(page.getByText(/oaic\.gov\.au/)).toBeVisible();
});
