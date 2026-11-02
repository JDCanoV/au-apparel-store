import { expect, test, type Page } from "@playwright/test";

import {
  expireOrder,
  expireOverdueOrders,
  pickVariantWithStock,
  readOrderRef,
  readStock,
  sql,
} from "./helpers/db";

test.beforeEach(async () => {
  await expireOverdueOrders();
});

test.afterAll(async () => {
  await sql.end();
});

async function placeTransferOrder(page: Page, sku: string): Promise<{ id: string; ref: string }> {
  await page.goto("/shop");
  const row = page.getByRole("listitem").filter({ hasText: `SKU ${sku}` });
  await row.getByRole("button", { name: "Agregar" }).click();
  await expect(row.getByRole("button", { name: "Agregado ✓" })).toBeVisible();

  await page.goto("/cart");
  await page.getByLabel("Nombre completo").fill("E2E Tester");
  await page.getByLabel("Email").fill("e2e@example.com.au");
  await page.getByLabel("WhatsApp").fill("+61412345678");
  await page.getByLabel("Nombre", { exact: true }).fill("E2E");
  await page.getByLabel("Apellido").fill("Tester");
  await page.getByLabel("País").selectOption("AU");
  await page.getByLabel("Dirección (calle y número)").fill("123 George St");
  await page.getByLabel("Suburbio").fill("Sydney");
  await page.getByLabel("Estado / Provincia").fill("NSW");
  await page.getByLabel("Código postal").fill("2000");
  await page.getByRole("button", { name: "Confirmar pedido por transferencia" }).click();

  await page.waitForURL(/\/order\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  const ref = await readOrderRef(id);

  await expect(page.getByRole("heading", { name: `Pedido ${ref}` })).toBeVisible();
  await expect(page.getByText(/hora de Sidney/)).toBeVisible();
  return { id, ref };
}

async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Correo electrónico").fill("admin@local.test");
  await page.getByLabel("Contraseña").fill("admin-local-123");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/admin\/login/);
}

test("transfer order: reserve on checkout, commit when admin confirms payment", async ({ page }) => {
  const variant = await pickVariantWithStock();
  const before = await readStock(variant.id);

  const order = await test.step("customer places a transfer order", async () => {
    const placed = await placeTransferOrder(page, variant.sku);
    expect(await readStock(variant.id)).toEqual({
      stock_on_hand: before.stock_on_hand,
      stock_reserved: before.stock_reserved + 1,
    });
    return placed;
  });

  await test.step("admin confirms the payment", async () => {
    await loginAdmin(page);
    await page.goto("/admin/orders");
    await page.getByRole("link", { name: order.ref, exact: true }).click();
    const reference = `E2E-${Date.now()}`;
    await page.getByLabel("Referencia de transferencia (opcional)").fill(reference);
    await page.getByRole("button", { name: "Confirmar pago", exact: true }).click();
    // The page re-renders as paid (the action form unmounts), so assert on the paid view.
    await expect(page.getByText(`Ref: ${reference}`, { exact: true })).toBeVisible();
    await expect(page.getByText("Pagado", { exact: true })).toBeVisible();

    expect(await readStock(variant.id)).toEqual({
      stock_on_hand: before.stock_on_hand - 1,
      stock_reserved: before.stock_reserved,
    });
  });
});

test("expired transfer order releases its reserved stock", async ({ page }) => {
  const variant = await pickVariantWithStock();
  const before = await readStock(variant.id);

  const order = await placeTransferOrder(page, variant.sku);
  expect((await readStock(variant.id)).stock_reserved).toBe(before.stock_reserved + 1);

  await expireOrder(order.id);
  expect(await readStock(variant.id)).toEqual(before);

  await loginAdmin(page);
  await page.goto("/admin/orders?status=cancelled");
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: order.ref, exact: true }) });
  await expect(row).toContainText("Cancelado");
});
