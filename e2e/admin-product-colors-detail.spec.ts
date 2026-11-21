import { expect, test, type Page } from "@playwright/test";

import { adminCatalogMessages } from "../src/lib/i18n/messages/admin-catalog";
import { adminNavMessages } from "../src/lib/i18n/messages/admin-nav";
import { adminOrdersMessages } from "../src/lib/i18n/messages/admin-orders";
import { adminProductNewMessages } from "../src/lib/i18n/messages/admin-product-new";
import { archiveProducts, expireOverdueOrders } from "./helpers/db";

const createdProductIds: string[] = [];

// Buffer PNG 1x1 válido
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ context }) => {
  await expireOverdueOrders();
  await context.addCookies([
    {
      name: "lang",
      value: "en",
      domain: "localhost",
      path: "/",
    },
  ]);
});

test.afterAll(async () => {
  await archiveProducts(createdProductIds);
});

async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel(adminOrdersMessages.en.login.emailLabel, { exact: true }).fill("admin@local.test");
  await page.getByLabel(adminOrdersMessages.en.login.passwordLabel, { exact: true }).fill("admin-local-123");
  await page.getByRole("button", { name: adminOrdersMessages.en.login.submit, exact: true }).click();
  await expect(page).not.toHaveURL(/\/admin\/login/);
}

test("admin colors detail: convertir producto, agregar color con foto, ajustar stock y archivar color", async ({
  page,
}) => {
  await loginAdmin(page);

  // 1. Crear un producto sin colores en /admin/products/new
  await page.goto("/admin/products/new");
  const productTitle = `Vestido Base E2E ${Date.now()}`;
  await page.getByLabel(adminProductNewMessages.en.fields.nameLabel).fill(productTitle);
  await page.getByLabel(adminProductNewMessages.en.fields.priceLabel).fill("59.95");
  await page.getByLabel(`${adminProductNewMessages.en.sizes.quantityHeader} #1`).fill("7");
  await page.getByRole("radio", { name: adminProductNewMessages.en.status.publishNow }).check();
  await page.getByRole("button", { name: adminProductNewMessages.en.actions.submit, exact: true }).click();

  await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}$/);
  const productId = page.url().split("/").pop()!;
  createdProductIds.push(productId);

  // 2. Verificar que se muestra el botón para convertir a producto con colores
  const convertBtn = page.getByRole("button", {
    name: adminCatalogMessages.en.colorsSection.convertToColorsButton,
  });
  await expect(convertBtn).toBeVisible();
  await convertBtn.click();

  // 3. Completar formulario de conversión con el color existente (Negro)
  await page.getByLabel(adminCatalogMessages.en.colorsSection.nameLabel).first().fill("Negro");
  await page.getByRole("button", { name: adminCatalogMessages.en.colorsSection.submitConvert }).click();

  // 4. Tras la conversión, el producto ahora tiene sección de Colores con tarjeta "Negro"
  await expect(
    page.getByRole("heading", { name: adminCatalogMessages.en.colorsSection.title }),
  ).toBeVisible();
  const negroCard = page.locator("div.rounded-lg", { has: page.getByRole("heading", { name: "Negro" }) });
  await expect(negroCard).toBeVisible();
  await expect(negroCard.getByRole("cell", { name: "7" })).toBeVisible();

  // 5. Agregar un segundo color (Blanco) con foto
  await page.getByRole("button", { name: `+ ${adminCatalogMessages.en.colorsSection.addColorButton}` }).click();
  const addColorModal = page.locator("div.rounded-lg", {
    has: page.getByRole("heading", { name: adminCatalogMessages.en.colorsSection.addColorTitle }),
  });
  await addColorModal.getByLabel(adminCatalogMessages.en.colorsSection.nameLabel).fill("Blanco");
  await addColorModal.getByLabel(adminCatalogMessages.en.colorsSection.priceLabel).fill("69.95");

  // Subir foto obligatoria para el color
  await page.locator('input[type="file"][multiple]').setInputFiles({
    name: "blanco.png",
    mimeType: "image/png",
    buffer: TINY_PNG_BUFFER,
  });

  // Fijar stock inicial de 4 unidades
  const stockInput = addColorModal.locator('input[id^="stock-input-"]').first();
  await stockInput.fill("4");

  await addColorModal.getByRole("button", { name: adminCatalogMessages.en.colorsSection.submitAddColor }).click();

  // Verificar que aparece la tarjeta para "Blanco" con su precio
  const blancoCard = page.locator("div.rounded-lg", { has: page.getByRole("heading", { name: "Blanco" }) });
  await expect(blancoCard).toBeVisible();
  await expect(page.getByText("$69.95")).toBeVisible();
  await expect(blancoCard.getByRole("cell", { name: "4" })).toBeVisible();

  // 6. Ajustar stock de una talla del color Blanco
  await blancoCard.locator("table").getByRole("button", { name: adminCatalogMessages.en.sizesSection.actions.adjustStock }).first().click();

  await page.getByLabel(adminCatalogMessages.en.adjustStockPanel.currentStockLabel).fill("10");
  await page.getByRole("button", { name: adminCatalogMessages.en.adjustStockPanel.submitButton, exact: true }).click();
  await expect(page.getByText(adminCatalogMessages.en.adjustStockPanel.successMessage)).toBeVisible();
  await page.getByRole("button", { name: adminCatalogMessages.en.adjustStockPanel.close }).click();
  await expect(blancoCard.getByRole("cell", { name: "10" })).toBeVisible();

  // 7. Archivar el color Blanco con confirmación
  page.on("dialog", (dialog) => dialog.accept());
  await blancoCard.getByRole("button", { name: adminCatalogMessages.en.colorsSection.archiveColor }).click();

  // Verificar que el color Blanco fue archivado y ya no figura en las tarjetas activas
  await expect(page.getByRole("heading", { name: "Blanco" })).not.toBeVisible();
  await expect(page.getByRole("heading", { name: "Negro" })).toBeVisible();
});
