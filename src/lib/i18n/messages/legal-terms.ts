import type { LegalSection } from "./legal";

// Placeholders filled by /terms from store_settings:
// {seller} legal name, {abnClause} " (ABN …)" or "", {email} support email,
// {gstClause} GST sentence, {days} return window, {min} free shipping items.
const en = {
  metaTitle: "Terms & conditions",
  title: "Terms & conditions",
  intro:
    "These terms govern your use of this website and every purchase you make from it. Please read them before placing an order.",
  gstRegistered: "All prices include GST.",
  gstNotRegistered:
    "The seller is not registered for GST, so no GST is charged or included in the prices.",
  sections: [
    {
      heading: "1. Who we are",
      paragraphs: [
        "This online store is operated by {seller}{abnClause} (“we”, “us”, “our”). You can contact us on WhatsApp through the button on this website or by email at {email}.",
        "In these terms, “you” means the person browsing the website or placing an order, and “products” means the clothing and gift cards offered on the website.",
      ],
    },
    {
      heading: "2. Accepting these terms",
      paragraphs: [
        "By using the website or placing an order you agree to these terms, together with our Returns & exchanges policy, our Shipping & pick up policy and our Privacy policy, which form part of these terms.",
        "You must be at least 18 years old to place an order, or have the consent of a parent or guardian who accepts these terms on your behalf.",
        "We may update these terms from time to time. The version published when you place your order applies to that order; changes never apply retrospectively to orders already placed.",
      ],
    },
    {
      heading: "3. Your rights under Australian Consumer Law",
      paragraphs: [
        "Our goods come with guarantees that cannot be excluded under the Australian Consumer Law. You are entitled to a replacement or refund for a major failure and compensation for any other reasonably foreseeable loss or damage. You are also entitled to have the goods repaired or replaced if the goods fail to be of acceptable quality and the failure does not amount to a major failure.",
        "Nothing in these terms excludes, restricts or modifies any right or remedy you have under the Australian Consumer Law or any other law that cannot be excluded. If any part of these terms is inconsistent with those rights, those rights prevail.",
      ],
    },
    {
      heading: "4. Products, photos and sizes",
      paragraphs: [
        "We describe and photograph our products as accurately as we can. Colours may look slightly different depending on your screen and the lighting, and small variations in handmade or dyed fabrics are normal and are not a fault.",
        "Sizes and measurements are a guide. If you are unsure about a size, message us before buying.",
        "Products are offered while stock lasts. We may limit the quantity of any product per order or per customer, for example during promotions.",
      ],
    },
    {
      heading: "5. Prices",
      paragraphs: [
        "All prices are in Australian dollars (AUD). {gstClause}",
        "The price shown for each product is the total price of that product. The shipping cost, if any, is shown separately in the cart before you place your order, together with the final total you will pay.",
        "Prices shown in other currencies (USD, COP) are an approximate reference only, based on exchange rates from an external source. You are always charged in AUD.",
        "We do not add surcharges for paying by bank transfer.",
        "We may change prices at any time, but a price change never affects an order you have already placed.",
        "If a product is clearly listed at a wrong price because of an obvious error (for example a typing or system error), we will contact you before confirming the order and you can choose to pay the correct price or cancel the order with a full refund of anything you have paid.",
      ],
    },
    {
      heading: "6. How your order becomes a contract",
      paragraphs: [
        "When you place an order you make an offer to buy the products in it. We send you an order number and the payment details on the order page.",
        "A contract between you and us is formed when we confirm that we have received your full payment. Until then, either of us can cancel the order without cost.",
        "We may decline or cancel an order before it is dispatched if the product is no longer available, if there is an obvious pricing or description error, if we cannot deliver to the address given, or if we reasonably suspect fraud or misuse. If we cancel an order you have paid for, we refund the full amount you paid.",
      ],
    },
    {
      heading: "7. Payment by bank transfer",
      paragraphs: [
        "Orders are paid by bank transfer in AUD to the account shown on your order page. Please use your order number as the payment reference and send us the transfer receipt on WhatsApp so we can find your payment quickly.",
        "Your payment is confirmed manually by our team once the funds reach our account. Transfers between banks can take up to one business day.",
        "Any fees charged by your own bank are your responsibility. If you pay more than the order total, we refund the difference to the account it came from.",
        "Gift cards can cover all or part of an order. If a gift card covers the full total, the order is paid immediately; otherwise you pay the rest by bank transfer.",
      ],
    },
    {
      heading: "8. 24-hour reservation and unpaid orders",
      paragraphs: [
        "When you place an order, we hold the items for you for 24 hours while we wait for your transfer.",
        "If we have not received your payment within 24 hours, the order is cancelled automatically, the items go back on sale and any gift card amount you applied returns to the gift card. If your transfer arrives after the order was cancelled, we either restore the order if the items are still available or refund your transfer in full, whichever you prefer.",
      ],
    },
    {
      heading: "9. Delivery",
      paragraphs: [
        "We deliver to addresses within Australia only. Shipping cost and delivery times are explained in our Shipping & pick up policy.",
        "We dispatch orders after your payment is confirmed. Delivery times are estimates given in good faith; if your order is significantly late, contact us and we will help you with the courier.",
        "Please check that your name, address and mobile number are correct. If a parcel is returned to us because the details you gave were wrong or incomplete, or because it was not collected from the courier, we will contact you to arrange a new delivery, and the new shipping cost may apply.",
      ],
    },
    {
      heading: "10. Pick up",
      paragraphs: [
        "If you choose pick up, there is no shipping cost. We will message you on WhatsApp when your order is ready, which happens after your payment is confirmed.",
        "Please bring your order number. Someone else can collect it for you if they show the order number and you have told us their name.",
        "We keep your order for 30 days after telling you it is ready. If it is not collected in that time and we cannot reach you, we may cancel the order and refund the amount you paid, less any reasonable storage costs we have told you about in advance.",
      ],
    },
    {
      heading: "11. Risk and ownership",
      paragraphs: [
        "The products are at your risk once they are delivered to the address you gave or collected from our pick up point. Ownership of the products passes to you once we have received full payment for them.",
      ],
    },
    {
      heading: "12. Exchanges, returns and faulty products",
      paragraphs: [
        "Products that are faulty, damaged or not what you ordered are always covered as the Australian Consumer Law requires.",
        "In addition, we offer change-of-mind exchanges within {days} days on eligible products, as detailed in our Returns & exchanges policy. We do not offer refunds for change of mind.",
      ],
    },
    {
      heading: "13. Gift cards",
      bullets: [
        "Gift cards are valid for at least 3 years from the date of issue and have no fees after purchase.",
        "They can only be used in this store, across several purchases, until the balance runs out. One gift card can be used per order.",
        "They cannot be exchanged for cash unless the law requires it.",
        "Treat the gift card code like cash: anyone who has the code can use it, and we cannot replace a code that has been lost or used by someone else, unless the loss was caused by us.",
        "If an order paid partly or fully with a gift card is cancelled or expires, that amount returns to the gift card.",
      ],
    },
    {
      heading: "14. Promotions",
      paragraphs: [
        "Promotions, such as free shipping on orders of {min} or more items, apply under the conditions shown on the website at the time of your order.",
        "We may change or end a promotion at any time, but this never affects orders already placed. If a promotion has an end date, we honour it until that date.",
      ],
    },
    {
      heading: "15. Using the website",
      paragraphs: ["You agree not to:"],
      bullets: [
        "use the website for any unlawful purpose or to place fraudulent orders;",
        "try to access parts of the website or our systems that are not meant for you, or interfere with how the website works;",
        "copy, scrape or reuse large parts of the website, its photos or content with automated tools without our written permission.",
      ],
    },
    {
      heading: "16. Intellectual property",
      paragraphs: [
        "The website, its design, logos, text and photos belong to us or are used with permission. You may view and share links to the website for personal use, but you may not copy, modify or use its content for commercial purposes without our written permission.",
      ],
    },
    {
      heading: "17. Our liability",
      paragraphs: [
        "Subject to your rights under the Australian Consumer Law, which always prevail:",
      ],
      bullets: [
        "where our liability for a failure to meet a consumer guarantee can lawfully be limited, it is limited to replacing the products, supplying equivalent products, repairing them, or paying the cost of doing so or the price you paid;",
        "we are not responsible for loss that is not a reasonably foreseeable result of our breach, or that is caused by your own actions or by events outside our reasonable control;",
        "we do our best to keep the website available and accurate, but we do not promise it will always be uninterrupted or free of errors.",
      ],
    },
    {
      heading: "18. Events outside our control",
      paragraphs: [
        "We are not responsible for delays or failures caused by events outside our reasonable control, such as natural disasters, extreme weather, pandemics, strikes, courier or postal disruptions, or failures of banks or internet services. If such an event affects your order, we will tell you as soon as possible and you may cancel an order that has not been dispatched for a full refund.",
      ],
    },
    {
      heading: "19. Third-party services",
      paragraphs: [
        "To run the store we rely on third parties such as banks, couriers, WhatsApp and our hosting providers. Your use of those services is also subject to their own terms. Links to other websites are provided for convenience; we are not responsible for their content.",
      ],
    },
    {
      heading: "20. Privacy",
      paragraphs: [
        "We collect and use your personal information only to process and deliver your orders, contact you about them and meet our legal obligations, as explained in our Privacy policy.",
      ],
    },
    {
      heading: "21. Complaints and disputes",
      paragraphs: [
        "If something goes wrong, contact us first on WhatsApp or at {email} with your order number. We aim to reply within 2 business days and to resolve complaints within 10 business days.",
        "If we cannot resolve it together, you can contact the consumer protection agency (Fair Trading or Consumer Affairs) in your State or Territory. These terms do not stop you from using any other dispute resolution option available to you by law.",
      ],
    },
    {
      heading: "22. General",
      bullets: [
        "These terms are governed by the laws in force in the State or Territory of Australia where the seller carries on business, and the courts of that State or Territory have jurisdiction, without limiting any right you have to bring a claim where you live.",
        "If any part of these terms is found to be invalid or unenforceable, the rest remains in force.",
        "If we do not enforce a right under these terms straight away, we do not give up that right.",
        "These terms, together with the policies mentioned in section 2, are the entire agreement between you and us about your purchases.",
      ],
    },
  ] as LegalSection[],
};

const es: typeof en = {
  metaTitle: "Términos y condiciones",
  title: "Términos y condiciones",
  intro:
    "Estos términos regulan el uso de este sitio web y todas las compras que hagas en él. Léelos antes de hacer un pedido.",
  gstRegistered: "Todos los precios incluyen GST.",
  gstNotRegistered:
    "El vendedor no está registrado para GST, por lo que los precios no incluyen ni cobran GST.",
  sections: [
    {
      heading: "1. Quiénes somos",
      paragraphs: [
        "Esta tienda online es operada por {seller}{abnClause} (“nosotros”). Puedes contactarnos por WhatsApp con el botón de este sitio o por email a {email}.",
        "En estos términos, “tú” es la persona que navega el sitio o hace un pedido, y “productos” son las prendas y tarjetas de regalo que ofrecemos en el sitio.",
      ],
    },
    {
      heading: "2. Aceptación de estos términos",
      paragraphs: [
        "Al usar el sitio o hacer un pedido aceptas estos términos, junto con nuestra política de Cambios y devoluciones, nuestra política de Envíos y recogida y nuestra Política de privacidad, que forman parte de estos términos.",
        "Para hacer un pedido debes tener al menos 18 años, o contar con el consentimiento de tu madre, padre o tutor, que acepta estos términos en tu nombre.",
        "Podemos actualizar estos términos de vez en cuando. A cada pedido se le aplica la versión publicada cuando lo hiciste; los cambios nunca se aplican hacia atrás a pedidos ya hechos.",
      ],
    },
    {
      heading: "3. Tus derechos según la ley australiana del consumidor",
      paragraphs: [
        "Nuestros productos tienen garantías que no pueden excluirse según la Australian Consumer Law. Tienes derecho a un reemplazo o reembolso ante una falla grave y a una compensación por cualquier otra pérdida o daño razonablemente previsible. También tienes derecho a que el producto se repare o reemplace si no tiene una calidad aceptable y la falla no es grave.",
        "Nada en estos términos excluye, restringe ni modifica los derechos que tienes según la Australian Consumer Law ni ninguna otra ley que no pueda excluirse. Si algo en estos términos contradice esos derechos, prevalecen tus derechos.",
      ],
    },
    {
      heading: "4. Productos, fotos y tallas",
      paragraphs: [
        "Describimos y fotografiamos nuestros productos con la mayor precisión posible. Los colores pueden verse un poco distintos según tu pantalla y la luz, y las pequeñas variaciones propias de las telas teñidas o hechas a mano son normales y no son una falla.",
        "Las tallas y medidas son una guía. Si tienes dudas sobre una talla, escríbenos antes de comprar.",
        "Los productos se ofrecen hasta agotar existencias. Podemos limitar la cantidad de un producto por pedido o por cliente, por ejemplo durante promociones.",
      ],
    },
    {
      heading: "5. Precios",
      paragraphs: [
        "Todos los precios están en dólares australianos (AUD). {gstClause}",
        "El precio de cada producto es su precio total. El costo de envío, si aplica, se muestra por separado en el carrito antes de hacer el pedido, junto con el total final que vas a pagar.",
        "Los precios en otras monedas (USD, COP) son solo una referencia aproximada, calculada con tasas de cambio de una fuente externa. Siempre se cobra en AUD.",
        "No cobramos recargos por pagar con transferencia bancaria.",
        "Podemos cambiar los precios en cualquier momento, pero un cambio de precio nunca afecta un pedido que ya hiciste.",
        "Si un producto aparece con un precio claramente equivocado por un error evidente (por ejemplo, un error de tipeo o del sistema), te contactaremos antes de confirmar el pedido y podrás elegir pagar el precio correcto o cancelar el pedido con el reembolso total de lo que hayas pagado.",
      ],
    },
    {
      heading: "6. Cuándo tu pedido se convierte en un contrato",
      paragraphs: [
        "Al hacer un pedido nos haces una oferta de compra de los productos que contiene. Te damos un número de pedido y los datos para pagar en la página del pedido.",
        "El contrato entre tú y nosotros se forma cuando confirmamos que recibimos tu pago completo. Hasta ese momento, cualquiera de los dos puede cancelar el pedido sin costo.",
        "Podemos rechazar o cancelar un pedido antes de despacharlo si el producto ya no está disponible, si hay un error evidente de precio o descripción, si no podemos entregar en la dirección indicada o si sospechamos razonablemente de fraude o uso indebido. Si cancelamos un pedido que ya pagaste, te devolvemos el total pagado.",
      ],
    },
    {
      heading: "7. Pago por transferencia bancaria",
      paragraphs: [
        "Los pedidos se pagan por transferencia bancaria en AUD a la cuenta que aparece en la página de tu pedido. Usa tu número de pedido como referencia del pago y envíanos el comprobante por WhatsApp para que podamos encontrar tu pago rápido.",
        "Nuestro equipo confirma tu pago manualmente cuando el dinero llega a nuestra cuenta. Las transferencias entre bancos pueden tardar hasta un día hábil.",
        "Las comisiones que cobre tu propio banco corren por tu cuenta. Si pagas más del total del pedido, te devolvemos la diferencia a la cuenta de origen.",
        "Las tarjetas de regalo pueden cubrir todo o parte de un pedido. Si cubren el total, el pedido queda pagado de inmediato; si no, pagas el resto por transferencia.",
      ],
    },
    {
      heading: "8. Reserva de 24 horas y pedidos sin pagar",
      paragraphs: [
        "Cuando haces un pedido, apartamos las prendas para ti durante 24 horas mientras esperamos tu transferencia.",
        "Si no recibimos tu pago dentro de las 24 horas, el pedido se cancela automáticamente, las prendas vuelven a estar a la venta y el monto de la tarjeta de regalo que hayas usado vuelve a la tarjeta. Si tu transferencia llega después de cancelado el pedido, lo reactivamos si las prendas siguen disponibles o te devolvemos la transferencia completa, lo que prefieras.",
      ],
    },
    {
      heading: "9. Envíos",
      paragraphs: [
        "Solo enviamos a direcciones dentro de Australia. El costo y los tiempos de envío se explican en nuestra política de Envíos y recogida.",
        "Despachamos los pedidos después de confirmar tu pago. Los tiempos de entrega son estimados de buena fe; si tu pedido se demora mucho, escríbenos y te ayudamos con la empresa de envíos.",
        "Revisa que tu nombre, dirección y celular estén correctos. Si un paquete nos es devuelto porque los datos que diste estaban mal o incompletos, o porque no lo retiraste de la empresa de envíos, te contactaremos para coordinar un nuevo envío, que puede tener un nuevo costo.",
      ],
    },
    {
      heading: "10. Recogida",
      paragraphs: [
        "Si eliges recoger el pedido, no pagas envío. Te avisamos por WhatsApp cuando tu pedido esté listo, lo que ocurre después de confirmar tu pago.",
        "Trae tu número de pedido. Otra persona puede recogerlo por ti si muestra el número de pedido y nos dijiste su nombre.",
        "Guardamos tu pedido durante 30 días después de avisarte que está listo. Si no lo recoges en ese plazo y no logramos contactarte, podemos cancelar el pedido y devolverte lo pagado, descontando los costos razonables de almacenamiento que te hayamos informado con anticipación.",
      ],
    },
    {
      heading: "11. Riesgo y propiedad",
      paragraphs: [
        "Los productos quedan bajo tu responsabilidad desde que se entregan en la dirección que indicaste o se recogen en nuestro punto de recogida. La propiedad de los productos pasa a ti cuando recibimos el pago completo.",
      ],
    },
    {
      heading: "12. Cambios, devoluciones y productos con falla",
      paragraphs: [
        "Los productos con falla, dañados o que no son los que pediste siempre están cubiertos, como lo exige la Australian Consumer Law.",
        "Además, ofrecemos cambio por arrepentimiento dentro de los {days} días en los productos elegibles, como se detalla en nuestra política de Cambios y devoluciones. No hacemos reembolsos por arrepentimiento.",
      ],
    },
    {
      heading: "13. Tarjetas de regalo",
      bullets: [
        "Las tarjetas de regalo son válidas por al menos 3 años desde su emisión y no tienen comisiones después de comprarlas.",
        "Solo se pueden usar en esta tienda, en varias compras, hasta agotar el saldo. Se puede usar una tarjeta de regalo por pedido.",
        "No se pueden canjear por dinero, salvo que la ley lo exija.",
        "Cuida el código como si fuera dinero: quien tenga el código puede usarlo, y no podemos reponer un código perdido o usado por otra persona, salvo que la pérdida haya sido por nuestra culpa.",
        "Si un pedido pagado total o parcialmente con una tarjeta de regalo se cancela o vence, ese monto vuelve a la tarjeta.",
      ],
    },
    {
      heading: "14. Promociones",
      paragraphs: [
        "Las promociones, como el envío gratis por la compra de {min} o más prendas, se aplican con las condiciones que muestra el sitio al momento de tu pedido.",
        "Podemos cambiar o terminar una promoción en cualquier momento, pero esto nunca afecta pedidos ya hechos. Si una promoción tiene fecha de fin, la respetamos hasta esa fecha.",
      ],
    },
    {
      heading: "15. Uso del sitio",
      paragraphs: ["Te comprometes a no:"],
      bullets: [
        "usar el sitio con fines ilegales o para hacer pedidos fraudulentos;",
        "intentar acceder a partes del sitio o de nuestros sistemas que no son para ti, ni interferir con su funcionamiento;",
        "copiar, extraer o reutilizar partes importantes del sitio, sus fotos o su contenido con herramientas automáticas sin nuestro permiso por escrito.",
      ],
    },
    {
      heading: "16. Propiedad intelectual",
      paragraphs: [
        "El sitio, su diseño, logos, textos y fotos nos pertenecen o se usan con permiso. Puedes verlo y compartir sus enlaces para uso personal, pero no puedes copiar, modificar ni usar su contenido con fines comerciales sin nuestro permiso por escrito.",
      ],
    },
    {
      heading: "17. Nuestra responsabilidad",
      paragraphs: [
        "Sin perjuicio de tus derechos según la Australian Consumer Law, que siempre prevalecen:",
      ],
      bullets: [
        "cuando nuestra responsabilidad por no cumplir una garantía al consumidor pueda limitarse legalmente, se limita a reemplazar los productos, entregar productos equivalentes, repararlos, o pagar el costo de hacerlo o el precio que pagaste;",
        "no somos responsables por pérdidas que no sean una consecuencia razonablemente previsible de nuestro incumplimiento, o que se deban a tus propias acciones o a hechos fuera de nuestro control razonable;",
        "hacemos lo posible para que el sitio esté disponible y sea correcto, pero no garantizamos que funcione siempre sin interrupciones ni errores.",
      ],
    },
    {
      heading: "18. Hechos fuera de nuestro control",
      paragraphs: [
        "No somos responsables por demoras o incumplimientos causados por hechos fuera de nuestro control razonable, como desastres naturales, clima extremo, pandemias, huelgas, problemas de las empresas de envíos o del correo, o fallas de bancos o servicios de internet. Si uno de estos hechos afecta tu pedido, te avisaremos lo antes posible y podrás cancelar un pedido que aún no se haya despachado con el reembolso total.",
      ],
    },
    {
      heading: "19. Servicios de terceros",
      paragraphs: [
        "Para operar la tienda usamos servicios de terceros, como bancos, empresas de envíos, WhatsApp y nuestros proveedores de hosting. El uso de esos servicios también se rige por sus propios términos. Los enlaces a otros sitios se ofrecen por comodidad; no somos responsables de su contenido.",
      ],
    },
    {
      heading: "20. Privacidad",
      paragraphs: [
        "Recogemos y usamos tus datos personales solo para procesar y entregar tus pedidos, contactarte sobre ellos y cumplir nuestras obligaciones legales, como se explica en nuestra Política de privacidad.",
      ],
    },
    {
      heading: "21. Reclamos y conflictos",
      paragraphs: [
        "Si algo sale mal, escríbenos primero por WhatsApp o a {email} con tu número de pedido. Intentamos responder dentro de 2 días hábiles y resolver los reclamos dentro de 10 días hábiles.",
        "Si no logramos resolverlo juntos, puedes contactar a la agencia de protección al consumidor (Fair Trading o Consumer Affairs) de tu estado o territorio. Estos términos no te impiden usar cualquier otra vía de resolución de conflictos que la ley te permita.",
      ],
    },
    {
      heading: "22. Disposiciones generales",
      bullets: [
        "Estos términos se rigen por las leyes vigentes en el estado o territorio de Australia donde el vendedor opera su negocio, y los tribunales de ese estado o territorio son competentes, sin limitar tu derecho a presentar un reclamo donde vives.",
        "Si alguna parte de estos términos se considera inválida o inaplicable, el resto sigue vigente.",
        "Si no ejercemos de inmediato un derecho que nos dan estos términos, no renunciamos a él.",
        "Estos términos, junto con las políticas mencionadas en la sección 2, son el acuerdo completo entre tú y nosotros sobre tus compras.",
      ],
    },
  ],
};

export const termsMessages = { en, es };
