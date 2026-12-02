import { expect, test, type Page } from "@playwright/test";

import { adminCatalogMessages } from "../src/lib/i18n/messages/admin-catalog";
import { adminNavMessages } from "../src/lib/i18n/messages/admin-nav";
import { adminOrdersMessages } from "../src/lib/i18n/messages/admin-orders";
import { adminProductNewMessages } from "../src/lib/i18n/messages/admin-product-new";
import { checkoutMessages } from "../src/lib/i18n/messages/checkout";
import { homeMessages } from "../src/lib/i18n/messages/home";
import { orderMessages } from "../src/lib/i18n/messages/order";
import { productMessages } from "../src/lib/i18n/messages/product";
import { format } from "../src/lib/i18n/format";
import { formatAud, freeShippingNudge } from "../src/lib/money";
import { resolveShippingZone, type ZoneMatcher } from "../src/lib/shipping";
import {
  archiveProducts,
  createColoredProductForE2E,
  ensurePickupAddress,
  expireOrder,
  expireOverdueOrders,
  getProductVariant,
  issueGiftCardForE2E,
  pickVariantWithStock,
  readOrderRef,
  readStock,
  sql,
  type TrackedVariant,
} from "./helpers/db";

const createdProductIds: string[] = [];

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
  try {
    await archiveProducts(createdProductIds);
  } finally {
    await sql.end();
  }
});

async function selectProductVariant(page: Page, variant: TrackedVariant): Promise<void> {
  if (variant.title.includes(" / ")) {
    const [colorName, sizeName] = variant.title.split(" / ");
    const colorRadio = page.getByRole("radio", { name: colorName, exact: true });
    if (await colorRadio.isVisible()) {
      await colorRadio.click();
    }
    await page.getByRole("radio", { name: sizeName, exact: true }).click();
  } else {
    await page.getByRole("radio", { name: variant.title, exact: true }).click();
  }
}

async function fillSimplifiedCheckout(
  page: Page,
  customerName: string,
  mobile = "0412 345 678",
): Promise<void> {
  await page.getByLabel(checkoutMessages.en.fields.customerName, { exact: true }).fill(customerName);
  await page.getByLabel(checkoutMessages.en.fields.whatsapp, { exact: true }).fill(mobile);
  await page.getByLabel(checkoutMessages.en.fields.addressLine1, { exact: true }).fill("123 George St");
  await page.getByLabel(checkoutMessages.en.fields.suburb, { exact: true }).fill("Manly");
  await page.getByLabel(checkoutMessages.en.fields.city, { exact: true }).fill("Sydney");
  await page.getByLabel(checkoutMessages.en.fields.postcode, { exact: true }).fill("2000");
}

async function placeTransferOrder(
  page: Page,
  variant: TrackedVariant,
): Promise<{ id: string; ref: string }> {
  await page.goto(`/shop/${variant.product_slug}`);
  await selectProductVariant(page, variant);
  await page.getByRole("button", { name: productMessages.en.purchase.addToCart }).click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  await page.goto("/cart");
  await fillSimplifiedCheckout(page, "E2E Tester", "0412 345 678");
  await page.getByRole("button", { name: checkoutMessages.en.submit.idle, exact: true }).click();

  await page.waitForURL(/\/order\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  const ref = await readOrderRef(id);

  const orderHeading = format(orderMessages.en.title, { orderRef: ref });
  await expect(page.getByRole("heading", { name: orderHeading })).toBeVisible();
  await expect(page.getByText(/Sydney time/)).toBeVisible();
  return { id, ref };
}

async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel(adminOrdersMessages.en.login.emailLabel, { exact: true }).fill("admin@local.test");
  await page.getByLabel(adminOrdersMessages.en.login.passwordLabel, { exact: true }).fill("admin-local-123");
  await page.getByRole("button", { name: adminOrdersMessages.en.login.submit, exact: true }).click();
  await expect(page).not.toHaveURL(/\/admin\/login/);
}

test("transfer order: reserve on checkout, commit when admin confirms payment", async ({ page }) => {
  await test.step("admin navigates to admin shell and verifies menu without store cart", async () => {
    await loginAdmin(page);
    await page.goto("/admin");

    // /admin must NOT show store cart and MUST show admin navigation menu
    await expect(page.getByRole("link", { name: /cart/i })).not.toBeVisible();
    await expect(page.getByRole("navigation", { name: adminNavMessages.en.aria.adminNav })).toBeVisible();
    await expect(page.getByRole("link", { name: adminNavMessages.en.nav.products })).toBeVisible();
  });

  const { productId } = await test.step("admin creates a new product in /admin/products/new", async () => {
    await page.getByRole("link", { name: adminNavMessages.en.nav.products }).click();
    await page.getByRole("link", { name: adminProductNewMessages.en.actions.newProductButton }).click();
    await page.waitForURL(/\/admin\/products\/new$/);

    const title = `E2E Falda ${Date.now()}`;
    await page.getByLabel(adminProductNewMessages.en.fields.nameLabel).fill(title);
    await page.getByLabel(adminProductNewMessages.en.fields.priceLabel).fill("49.95");
    await page.getByLabel(`${adminProductNewMessages.en.sizes.quantityHeader} #1`).fill("5");
    await page.getByRole("radio", { name: adminProductNewMessages.en.status.publishNow }).check();
    await page.getByRole("button", { name: adminProductNewMessages.en.actions.submit, exact: true }).click();

    await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}$/);
    const createdId = page.url().split("/").pop()!;
    createdProductIds.push(createdId);
    return { productId: createdId };
  });

  const variant = await test.step("admin adjusts stock with current units count", async () => {
    await page.getByRole("button", { name: adminCatalogMessages.en.sizesSection.actions.adjustStock }).first().click();
    await page.getByLabel(adminCatalogMessages.en.adjustStockPanel.currentStockLabel).fill("10");
    await page.getByRole("button", { name: adminCatalogMessages.en.adjustStockPanel.submitButton, exact: true }).click();
    await expect(page.getByText(adminCatalogMessages.en.adjustStockPanel.successMessage)).toBeVisible();

    const trackedVariant = await getProductVariant(productId);
    const currentStock = await readStock(trackedVariant.id);
    expect(currentStock.stock_on_hand).toBe(10);
    expect(currentStock.stock_reserved).toBe(0);
    return trackedVariant;
  });

  const before = await readStock(variant.id);

  const order = await test.step("customer places a transfer order", async () => {
    const placed = await placeTransferOrder(page, variant);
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
    await page.waitForURL(new RegExp(`/admin/orders/${order.id}$`));
    await expect(page.getByText("+61412345678")).toBeVisible();
    const reference = `E2E-${Date.now()}`;
    await page.getByLabel(adminOrdersMessages.en.actions.confirm.refLabel).fill(reference);
    await page.getByRole("button", { name: adminOrdersMessages.en.actions.confirm.submit, exact: true }).click();
    // The page re-renders as paid (the action form unmounts), so assert on the paid view.
    await expect(page.getByText(`Ref: ${reference}`, { exact: true })).toBeVisible();
    await expect(page.getByText(adminOrdersMessages.en.orders.badges.paid, { exact: true })).toBeVisible();

    expect(await readStock(variant.id)).toEqual({
      stock_on_hand: before.stock_on_hand - 1,
      stock_reserved: before.stock_reserved,
    });
  });
});

test("expired transfer order releases its reserved stock", async ({ page }) => {
  const variant = await pickVariantWithStock();
  const before = await readStock(variant.id);

  const order = await placeTransferOrder(page, variant);
  expect((await readStock(variant.id)).stock_reserved).toBe(before.stock_reserved + 1);

  await expireOrder(order.id);
  expect(await readStock(variant.id)).toEqual(before);

  await loginAdmin(page);
  await page.goto("/admin/orders?status=cancelled");
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: order.ref, exact: true }) });
  await expect(row).toContainText(adminOrdersMessages.en.orders.badges.cancelled);
});

test("language switcher updates home hero copy from ES to EN", async ({ context, page }) => {
  await context.addCookies([
    {
      name: "lang",
      value: "es",
      domain: "localhost",
      path: "/",
    },
  ]);

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: homeMessages.es.hero.title }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Switch to English" }).click();

  await expect(
    page.getByRole("heading", { name: homeMessages.en.hero.title }),
  ).toBeVisible();
});

test("pedido cubierto 100% con tarjeta de regalo queda pagado", async ({ page }) => {
  const variant = await pickVariantWithStock();
  const before = await readStock(variant.id);

  // Emitir tarjeta de regalo con saldo suficiente ($100 = 10000 cents)
  const card = await issueGiftCardForE2E(10000);

  // Agregar al carrito
  await page.goto(`/shop/${variant.product_slug}`);
  await selectProductVariant(page, variant);
  await page.getByRole("button", { name: productMessages.en.purchase.addToCart }).click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  // Ir a checkout y completar datos
  await page.goto("/cart");
  await fillSimplifiedCheckout(page, "Gift Card Buyer");

  // Aplicar tarjeta de regalo
  await page.getByLabel(checkoutMessages.en.fields.giftCard, { exact: true }).fill(card.code);
  await page.getByRole("button", { name: checkoutMessages.en.giftCard.apply, exact: true }).click();
  await expect(page.getByText(checkoutMessages.en.giftCard.applied)).toBeVisible();

  // El botón final dice "Pay with gift card" y no se muestran instrucciones de transferencia
  const submitButton = page.getByRole("button", {
    name: checkoutMessages.en.submit.idleGiftCard,
    exact: true,
  });
  await expect(submitButton).toBeVisible();
  await expect(page.getByText(checkoutMessages.en.submit.notice)).not.toBeVisible();

  await submitButton.click();

  // Redirige a /order/[id]
  await page.waitForURL(/\/order\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  const ref = await readOrderRef(id);

  const orderHeading = format(orderMessages.en.title, { orderRef: ref });
  await expect(page.getByRole("heading", { name: orderHeading })).toBeVisible();

  // Estado pagado y sin datos bancarios
  await expect(page.getByText(orderMessages.en.status.paid, { exact: true })).toBeVisible();
  await expect(page.getByText(orderMessages.en.bank.title)).not.toBeVisible();

  // Stock comprometido directamente: reserved igual, on_hand decrementado en 1
  expect(await readStock(variant.id)).toEqual({
    stock_on_hand: before.stock_on_hand - 1,
    stock_reserved: before.stock_reserved,
  });
});

test("pedido parcial con tarjeta de regalo muestra Total a transferir", async ({ page }) => {
  const variant = await pickVariantWithStock();

  // Emitir tarjeta de $25 (2500 cents)
  const card = await issueGiftCardForE2E(2500);

  // Agregar al carrito
  await page.goto(`/shop/${variant.product_slug}`);
  await selectProductVariant(page, variant);
  await page.getByRole("button", { name: productMessages.en.purchase.addToCart }).click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  // Ir a checkout y completar datos
  await page.goto("/cart");
  await fillSimplifiedCheckout(page, "Partial Buyer");

  // Aplicar tarjeta de regalo
  await page.getByLabel(checkoutMessages.en.fields.giftCard, { exact: true }).fill(card.code);
  await page.getByRole("button", { name: checkoutMessages.en.giftCard.apply, exact: true }).click();
  await expect(page.getByText(checkoutMessages.en.giftCard.applied)).toBeVisible();

  // En el resumen de checkout muestra Total to transfer
  await expect(page.getByText(checkoutMessages.en.summary.totalToTransfer)).toBeVisible();

  // Confirmar pedido por transferencia
  await page.getByRole("button", { name: checkoutMessages.en.submit.idle, exact: true }).click();

  // Redirige a /order/[id]
  await page.waitForURL(/\/order\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  const ref = await readOrderRef(id);

  const orderHeading = format(orderMessages.en.title, { orderRef: ref });
  await expect(page.getByRole("heading", { name: orderHeading })).toBeVisible();

  // Verifica "Gift card" y "Total to transfer" en la página del pedido
  await expect(page.getByText(orderMessages.en.totals.giftCard, { exact: true })).toBeVisible();
  await expect(page.getByText(orderMessages.en.totals.totalToTransfer)).toBeVisible();

  // Las instrucciones bancarias están visibles para la parte restante
  await expect(page.getByText(orderMessages.en.bank.title)).toBeVisible();
});

test("producto con colores: elegir color cambia precio y tallas y el carrito muestra Color / talla", async ({ page }) => {
  const coloredProduct = await createColoredProductForE2E();
  createdProductIds.push(coloredProduct.productId);

  // 1. Visitar ficha de producto (Arena: solo S disponible; Negro: solo M disponible)
  await page.goto(`/shop/${coloredProduct.slug}`);

  // Color inicial es Arena ($45.00) y solo S tiene stock -> S queda seleccionada por defecto
  await expect(page.getByText("$45.00")).toBeVisible();
  await expect(page.getByText("Arena")).toBeVisible();
  await expect(page.getByRole("radio", { name: "S", exact: true })).toHaveAttribute("aria-checked", "true");

  // 2. Tocar Negro:
  // Como S está agotada en Negro, la regla selecciona automáticamente la primera talla disponible (M)
  await page.getByRole("radio", { name: "Negro", exact: true }).click();

  // Precio cambia a $65.00 y talla M queda seleccionada automáticamente
  await expect(page.getByText("$65.00")).toBeVisible();
  await expect(page.getByText("Negro")).toBeVisible();
  await expect(page.getByRole("radio", { name: "M", exact: true })).toHaveAttribute("aria-checked", "true");

  // El botón de agregar al carrito está habilitado (no dice Agotado)
  const addToCartBtn = page.getByRole("button", { name: productMessages.en.purchase.addToCart });
  await expect(addToCartBtn).toBeEnabled();

  // 3. Entrar con ?color= de un color cuya primera talla está agotada (Negro)
  await page.goto(`/shop/${coloredProduct.slug}?color=${coloredProduct.colorIds["Negro"]}`);
  await expect(page.getByText("$65.00")).toBeVisible();
  await expect(page.getByText("Negro")).toBeVisible();
  await expect(page.getByRole("radio", { name: "M", exact: true })).toHaveAttribute("aria-checked", "true");
  await expect(addToCartBtn).toBeEnabled();

  // 4. Agregar al carrito y verificar
  await addToCartBtn.click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  // Ir a /cart
  await page.goto("/cart");

  // El carrito muestra "Negro / M"
  await expect(page.getByText(/Negro \/ M/)).toBeVisible();
});

test("pickup order: name and mobile only, shows pickup address, admin confirms payment and decrements stock", async ({ page }) => {
  const pickupAddress = await ensurePickupAddress();
  const variant = await pickVariantWithStock();
  const before = await readStock(variant.id);

  await page.goto(`/shop/${variant.product_slug}`);
  await selectProductVariant(page, variant);
  await page.getByRole("button", { name: productMessages.en.purchase.addToCart }).click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  await page.goto("/cart");
  await page.getByRole("radio", { name: checkoutMessages.en.delivery.pickup, exact: true }).check();

  await expect(page.getByLabel(checkoutMessages.en.fields.addressLine1, { exact: true })).not.toBeVisible();
  await expect(page.getByText(pickupAddress)).toBeVisible();
  await expect(page.getByText(/more item\(s\) for free shipping/)).not.toBeVisible();

  await page.getByLabel(checkoutMessages.en.fields.customerName, { exact: true }).fill("Pickup Tester");
  await page.getByLabel(checkoutMessages.en.fields.whatsapp, { exact: true }).fill("0412 345 678");
  await page.getByRole("button", { name: checkoutMessages.en.submit.idle, exact: true }).click();

  await page.waitForURL(/\/order\/[0-9a-f-]{36}$/);
  const orderId = page.url().split("/").pop()!;
  const orderRef = await readOrderRef(orderId);

  const expectedPickUpText = format(orderMessages.en.pickup.pickUpAt, { address: pickupAddress });
  await expect(page.getByText(expectedPickUpText)).toBeVisible();
  await expect(page.getByText(format(orderMessages.en.totals.shipping, { method: orderMessages.en.totals.pickup }))).toBeVisible();

  expect(await readStock(variant.id)).toEqual({
    stock_on_hand: before.stock_on_hand,
    stock_reserved: before.stock_reserved + 1,
  });

  await loginAdmin(page);
  await page.goto("/admin/orders");
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: orderRef, exact: true }) });
  await expect(row).toContainText(adminOrdersMessages.en.orders.badges.pickup);

  await page.getByRole("link", { name: orderRef, exact: true }).click();
  await page.waitForURL(new RegExp(`/admin/orders/${orderId}$`));
  await expect(page.getByText(adminOrdersMessages.en.detail.delivery.pickup, { exact: true })).toBeVisible();
  await expect(page.getByText(adminOrdersMessages.en.detail.sections.shipping.notSpecified)).not.toBeVisible();

  await page.getByRole("button", { name: adminOrdersMessages.en.actions.confirm.submit, exact: true }).click();
  await expect(page.getByText(adminOrdersMessages.en.orders.badges.paid, { exact: true })).toBeVisible();

  expect(await readStock(variant.id)).toEqual({
    stock_on_hand: before.stock_on_hand - 1,
    stock_reserved: before.stock_reserved,
  });
});

test("product page free-shipping nudge adapts from 0 to 1 item in cart", async ({ page }) => {
  const variant = await pickVariantWithStock();
  const activeZones = await sql<ZoneMatcher[]>`
    select id, name, countries, is_rest_of_world, is_active, standard_cents, express_cents
      from shipping_zones
     where is_active = true`;
  const savingCents = resolveShippingZone(activeZones, "AU")?.standard_cents ?? 0;

  const emptyNudge = freeShippingNudge(0, savingCents);
  const oneItemNudge = freeShippingNudge(1, savingCents);

  await page.goto(`/shop/${variant.product_slug}`);
  await expect(
    page.getByText(format(productMessages.en.shippingNudge[emptyNudge.key], emptyNudge.params)),
  ).toBeVisible();

  await selectProductVariant(page, variant);
  await page.getByRole("button", { name: productMessages.en.purchase.addToCart }).click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  await expect(
    page.getByText(format(productMessages.en.shippingNudge[oneItemNudge.key], oneItemNudge.params)),
  ).toBeVisible();
});

test("express shipping: live checkout total includes express price and shows Express on order and admin", async ({ page }) => {
  const variant = await pickVariantWithStock();
  const [variantPriceRow] = await sql<{ price_cents: number }[]>`
    select price_cents from variants where id = ${variant.id}`;
  const priceCents = variantPriceRow.price_cents;

  const activeZones = await sql<ZoneMatcher[]>`
    select id, name, countries, is_rest_of_world, is_active, standard_cents, express_cents
      from shipping_zones
     where is_active = true`;
  const auZone = resolveShippingZone(activeZones, "AU");
  if (!auZone || auZone.express_cents === null || auZone.express_cents === undefined) {
    throw new Error("Active AU shipping zone with express_cents is required for E2E");
  }
  const expressCents = auZone.express_cents;
  const expectedTotal = formatAud(priceCents + expressCents);

  await page.goto(`/shop/${variant.product_slug}`);
  await selectProductVariant(page, variant);
  await page.getByRole("button", { name: productMessages.en.purchase.addToCart }).click();
  await expect(page.getByText(productMessages.en.purchase.added)).toBeVisible();

  await page.goto("/cart");
  const expressRadio = page.getByRole("radio", { name: /Express/ });
  await expect(expressRadio).toBeVisible();
  await expressRadio.check();

  const summaryAside = page.locator("aside");
  await expect(summaryAside).toContainText(formatAud(expressCents));
  await expect(summaryAside).toContainText(expectedTotal);

  await fillSimplifiedCheckout(page, "Express Tester", "0412 345 678");
  await page.getByRole("button", { name: checkoutMessages.en.submit.idle, exact: true }).click();

  await page.waitForURL(/\/order\/[0-9a-f-]{36}$/);
  const orderId = page.url().split("/").pop()!;
  const orderRef = await readOrderRef(orderId);

  await expect(
    page.getByText(format(orderMessages.en.totals.shipping, { method: orderMessages.en.totals.express })),
  ).toBeVisible();
  await expect(page.getByText(expectedTotal).first()).toBeVisible();

  await loginAdmin(page);
  await page.goto("/admin/orders");
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: orderRef, exact: true }) });
  await expect(row).toContainText(adminOrdersMessages.en.orders.badges.express);

  await page.getByRole("link", { name: orderRef, exact: true }).click();
  await page.waitForURL(new RegExp(`/admin/orders/${orderId}$`));
  await expect(page.getByText(adminOrdersMessages.en.detail.delivery.express, { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      format(adminOrdersMessages.en.detail.sections.items.shipping, {
        method: adminOrdersMessages.en.detail.sections.items.shippingExpress,
      }),
    ),
  ).toBeVisible();

  await expireOrder(orderId);
});
