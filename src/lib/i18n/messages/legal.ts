export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

// Placeholders filled by the pages from store_settings / shipping zone:
// {days} return window, {email} support email, {price} standard shipping,
// {expressPrice} express shipping, {min} free shipping items, {pickup} pickup address.
const en = {
  common: {
    noPickup: "Pick up is not available at the moment.",
  },
  returns: {
    metaTitle: "Returns & exchanges",
    title: "Returns & exchanges",
    intro:
      "We want you to love what you buy. Here is how exchanges and returns work.",
    sections: [
      {
        heading: "Your rights under Australian Consumer Law",
        paragraphs: [
          "Our goods come with guarantees that cannot be excluded under the Australian Consumer Law. You are entitled to a replacement or refund for a major failure and compensation for any other reasonably foreseeable loss or damage. You are also entitled to have the goods repaired or replaced if the goods fail to be of acceptable quality and the failure does not amount to a major failure.",
          "Nothing in this policy limits those rights.",
        ],
      },
      {
        heading: "Faulty, damaged or wrong items",
        paragraphs: [
          "If your item arrives faulty, damaged or is not what you ordered, contact us as soon as you notice, with your order number and photos of the problem.",
          "We cover the return shipping. Depending on the problem, we will repair, replace or refund the item, as the Australian Consumer Law requires.",
        ],
      },
      {
        heading: "Change of mind: exchanges within {days} days",
        paragraphs: [
          "If the size or style is not right, you can exchange it for another size or another item of the same price within {days} days of receiving or picking up your order.",
        ],
        bullets: [
          "The item must be unworn, unwashed, with its original tags and packaging.",
          "You pay the shipping to send it back to us. We send the new item at no extra cost.",
          "If the new item costs more, you pay the difference.",
          "We do not refund change-of-mind purchases; we offer an exchange.",
        ],
      },
      {
        heading: "Items that cannot be exchanged for change of mind",
        paragraphs: [
          "For hygiene reasons and because of their special price, these items cannot be exchanged for change of mind (they are still covered if faulty):",
        ],
        bullets: [
          "Bodysuits, shapewear and intimate items.",
          "Items bought on sale.",
          "Items that have been worn, washed or altered.",
        ],
      },
      {
        heading: "How to request an exchange or return",
        bullets: [
          "Message us on WhatsApp or email {email} with your order number and what you need.",
          "We will reply with the return address or, for pick up orders, you can bring the item to our pick up point.",
          "Once we receive and check the item, we send the replacement or process the refund.",
        ],
      },
      {
        heading: "Refunds",
        paragraphs: [
          "When a refund applies, we send it to the original payment method: a bank transfer to your account within 5 business days of receiving the item, and any gift card amount back to the gift card.",
        ],
      },
    ] as LegalSection[],
  },
  shipping: {
    metaTitle: "Shipping & pick up",
    title: "Shipping & pick up",
    intro: "We ship across Australia or you can pick up your order for free.",
    sections: [
      {
        heading: "Where we ship",
        paragraphs: ["We currently ship to addresses within Australia only."],
      },
      {
        heading: "Shipping cost",
        bullets: [
          "Standard shipping: {price} (3–4 business days).",
          "Express shipping: {expressPrice} (1–2 business days).",
          "FREE Standard shipping on orders of {min} or more items.",
          "Pick up: always free.",
        ],
      },
      {
        heading: "When your order ships",
        paragraphs: [
          "You pay by bank transfer, so your order is prepared once we confirm your payment. We dispatch within 1–2 business days of confirming it, and delivery usually takes 3–4 business days with Standard or 1–2 business days with Express depending on your location.",
          "When it ships, we send you the tracking details on WhatsApp.",
        ],
      },
      {
        heading: "Pick up",
        paragraphs: [
          "Choose “Pick up” at checkout and collect your order at: {pickup}.",
          "We will message you on WhatsApp when it is ready (after your payment is confirmed). Please bring your order number.",
        ],
      },
      {
        heading: "Unpaid orders",
        paragraphs: [
          "We hold the items of your order for 24 hours while we wait for your transfer. After that, the order is cancelled automatically and the items go back on sale.",
        ],
      },
      {
        heading: "Problems with a delivery",
        paragraphs: [
          "If your parcel is late, lost or arrives damaged, message us on WhatsApp or email {email} with your order number and we will sort it out with the courier.",
        ],
      },
    ] as LegalSection[],
  },
};

const es: typeof en = {
  common: {
    noPickup: "La recogida no está disponible en este momento.",
  },
  returns: {
    metaTitle: "Cambios y devoluciones",
    title: "Cambios y devoluciones",
    intro:
      "Queremos que ames lo que compras. Así funcionan los cambios y las devoluciones.",
    sections: [
      {
        heading: "Tus derechos según la ley australiana del consumidor",
        paragraphs: [
          "Nuestros productos tienen garantías que no pueden excluirse según la Australian Consumer Law. Tienes derecho a un reemplazo o reembolso ante una falla grave y a una compensación por cualquier otra pérdida o daño razonablemente previsible. También tienes derecho a que el producto se repare o reemplace si no tiene una calidad aceptable y la falla no es grave.",
          "Nada en esta política limita esos derechos.",
        ],
      },
      {
        heading: "Prendas con falla, dañadas o equivocadas",
        paragraphs: [
          "Si tu prenda llega con una falla, dañada o no es la que pediste, escríbenos apenas lo notes, con tu número de pedido y fotos del problema.",
          "Nosotros pagamos el envío de vuelta. Según el problema, reparamos, reemplazamos o te devolvemos el dinero, como lo exige la Australian Consumer Law.",
        ],
      },
      {
        heading: "Cambio por arrepentimiento: {days} días",
        paragraphs: [
          "Si la talla o el modelo no te quedó bien, puedes cambiarlo por otra talla u otra prenda del mismo precio dentro de los {days} días después de recibir o recoger tu pedido.",
        ],
        bullets: [
          "La prenda debe estar sin usar, sin lavar, con sus etiquetas y su empaque original.",
          "Tú pagas el envío para devolvérnosla. Nosotros te enviamos la nueva sin costo adicional.",
          "Si la prenda nueva cuesta más, pagas la diferencia.",
          "No devolvemos dinero por arrepentimiento; ofrecemos el cambio.",
        ],
      },
      {
        heading: "Prendas sin cambio por arrepentimiento",
        paragraphs: [
          "Por higiene y por su precio especial, estas prendas no tienen cambio por arrepentimiento (si tienen falla, sí están cubiertas):",
        ],
        bullets: [
          "Bodys, fajas y prendas íntimas.",
          "Prendas compradas en oferta.",
          "Prendas usadas, lavadas o modificadas.",
        ],
      },
      {
        heading: "Cómo pedir un cambio o una devolución",
        bullets: [
          "Escríbenos por WhatsApp o a {email} con tu número de pedido y lo que necesitas.",
          "Te respondemos con la dirección para devolverla o, si tu pedido fue con recogida, puedes traerla a nuestro punto de recogida.",
          "Cuando recibimos y revisamos la prenda, te enviamos el cambio o procesamos el reembolso.",
        ],
      },
      {
        heading: "Reembolsos",
        paragraphs: [
          "Cuando corresponde un reembolso, lo hacemos al medio de pago original: una transferencia a tu cuenta dentro de los 5 días hábiles después de recibir la prenda, y lo pagado con tarjeta de regalo vuelve a la tarjeta.",
        ],
      },
    ],
  },
  shipping: {
    metaTitle: "Envíos y recogida",
    title: "Envíos y recogida",
    intro: "Enviamos a toda Australia o puedes recoger tu pedido gratis.",
    sections: [
      {
        heading: "A dónde enviamos",
        paragraphs: ["Por ahora solo enviamos a direcciones dentro de Australia."],
      },
      {
        heading: "Costo del envío",
        bullets: [
          "Envío estándar: {price} (3–4 días hábiles).",
          "Envío express: {expressPrice} (1–2 días hábiles).",
          "Envío estándar GRATIS por la compra de {min} o más prendas.",
          "Recogida: siempre gratis.",
        ],
      },
      {
        heading: "Cuándo se envía tu pedido",
        paragraphs: [
          "Como el pago es por transferencia, preparamos tu pedido cuando confirmamos el pago. Lo despachamos dentro de 1–2 días hábiles después de confirmarlo y la entrega suele tardar 3–4 días hábiles con envío estándar o 1–2 días hábiles con envío express según tu ubicación.",
          "Cuando sale, te mandamos el número de seguimiento por WhatsApp.",
        ],
      },
      {
        heading: "Recogida",
        paragraphs: [
          "Elige “Recoger el pedido” al pagar y recógelo en: {pickup}.",
          "Te avisamos por WhatsApp cuando esté listo (después de confirmar tu pago). Trae tu número de pedido.",
        ],
      },
      {
        heading: "Pedidos sin pagar",
        paragraphs: [
          "Apartamos las prendas de tu pedido durante 24 horas mientras esperamos tu transferencia. Después, el pedido se cancela automáticamente y las prendas vuelven a estar a la venta.",
        ],
      },
      {
        heading: "Problemas con una entrega",
        paragraphs: [
          "Si tu paquete se demora, se pierde o llega dañado, escríbenos por WhatsApp o a {email} con tu número de pedido y lo solucionamos con la empresa de envíos.",
        ],
      },
    ],
  },
};

export const legalMessages = { en, es };
export type LegalMessages = typeof en;
