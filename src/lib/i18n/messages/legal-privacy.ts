import type { LegalSection } from "./legal";

// Placeholders filled by /privacy from store_settings:
// {seller} legal name, {abnClause} " (ABN …)" or "", {email} support email.
const en = {
  metaTitle: "Privacy policy",
  title: "Privacy policy",
  intro:
    "This policy explains what personal information we collect, why, who we share it with and how you can access or correct it. Last updated: 29 November 2026.",
  sections: [
    {
      heading: "1. Who is responsible for your information",
      paragraphs: [
        "This store is operated by {seller}{abnClause}. We are responsible for the personal information collected through this website. You can contact us about privacy on WhatsApp through the button on this website or by email at {email}.",
        "We handle personal information in line with the Australian Privacy Principles in the Privacy Act 1988 (Cth). Even where the law does not require a business of our size to follow them, we choose to.",
      ],
    },
    {
      heading: "2. What we collect",
      paragraphs: ["We only collect what we need to sell and deliver your order:"],
      bullets: [
        "Order details: your name and mobile number, and, if you choose shipping, your address, suburb, city and postcode.",
        "What you buy: the products, sizes, colours, quantities, prices and the delivery method you choose.",
        "Payment information: the order reference and the confirmation that your bank transfer arrived. If you send us your transfer receipt on WhatsApp, it may show your name, bank and part of your account details. We never ask for or store card details.",
        "Gift cards: the gift card code used on an order and, for gift cards we issue, the recipient's name and contact if you give them to us.",
        "Messages: what you write to us on WhatsApp or by email.",
        "Technical information: the cookies described in section 9. Our hosting providers may keep standard server logs (such as IP address and browser type) for security and to keep the website running.",
      ],
    },
    {
      heading: "3. How we collect it",
      paragraphs: [
        "We collect your information directly from you when you place an order, message us or pick up an order. We do not buy personal information and we do not collect it from social media profiles.",
        "You can browse the website without giving us any personal information. If you do not give us your name, mobile number and (for shipping) address, we cannot process your order.",
      ],
    },
    {
      heading: "4. Why we use it",
      bullets: [
        "To process your order, confirm your payment and reserve your items.",
        "To deliver your order or get it ready for pick up, and to send you tracking details.",
        "To contact you on WhatsApp about your order, exchanges, returns or refunds.",
        "To handle complaints, warranty claims and our obligations under the Australian Consumer Law.",
        "To prevent fraud and keep the website secure.",
        "To keep the business and tax records the law requires.",
      ],
    },
    {
      heading: "5. Marketing",
      paragraphs: [
        "We do not send marketing messages at the moment. If we do in the future, we will only send them with your consent, every message will include a simple way to unsubscribe, and we will comply with the Spam Act 2003.",
        "We never sell, rent or trade your personal information.",
      ],
    },
    {
      heading: "6. Who we share it with",
      paragraphs: [
        "We only share your information with the people and services that help us run the store, and only what each one needs:",
      ],
      bullets: [
        "Couriers (for example Australia Post or Sendle): your name, address and mobile number, to deliver your parcel.",
        "Hosting and database providers (Hostinger and Supabase): they store the website and our order database for us.",
        "WhatsApp (Meta): when you message us or we message you about your order.",
        "Our email provider: when you email us.",
        "Banks: to receive your transfer or send you a refund.",
        "Advisers such as accountants or lawyers, and government authorities when the law requires it.",
      ],
    },
    {
      heading: "7. Information stored or sent overseas",
      paragraphs: [
        "Our website is hosted by Hostinger on servers in Malaysia, and our order database by Supabase on servers in Singapore, so the information you give us is stored overseas. Some services we use may store or process information overseas: WhatsApp (Meta) and email providers may handle messages in countries such as the United States. We choose reputable providers and only share what is needed.",
      ],
    },
    {
      heading: "8. How we protect it",
      bullets: [
        "The website uses encrypted connections (HTTPS).",
        "Only authorised staff can access orders, through an admin area protected by login and role checks.",
        "Our database restricts access by default, and the keys that give full access are kept only on the server.",
        "We do not take card payments, so we never handle card numbers.",
      ],
    },
    {
      heading: "9. Cookies",
      paragraphs: [
        "We use only a few cookies of our own, needed for the store to work. We do not use advertising or tracking cookies, and we do not use analytics tools.",
      ],
      bullets: [
        "Cart (cart_token): remembers the items in your cart. Lasts 30 days.",
        "Language (lang): remembers whether you chose English or Spanish. Lasts 1 year.",
        "Admin login: only for our staff when they sign in to the admin area.",
      ],
    },
    {
      heading: "10. How long we keep it",
      paragraphs: [
        "We keep order and payment records for at least 5 years, because Australian tax law requires us to keep business records. Other information, such as messages, is kept only as long as we need it for the purposes in section 4. When we no longer need information, we delete it or remove anything that identifies you.",
      ],
    },
    {
      heading: "11. Accessing and correcting your information",
      paragraphs: [
        "You can ask us for a copy of the personal information we hold about you, ask us to correct it if it is wrong, or ask us to delete information we are not required to keep. Message us on WhatsApp or email {email}.",
        "We will reply within 30 days. We may need to confirm your identity first, for example by asking for your order number and mobile number. Access is free. If we cannot do what you ask, we will explain why.",
      ],
    },
    {
      heading: "12. Data breaches",
      paragraphs: [
        "If we become aware that your personal information has been accessed or disclosed without authorisation in a way that is likely to cause you serious harm, we will act quickly to contain it, tell you what happened and what you can do, and notify the Office of the Australian Information Commissioner when required.",
      ],
    },
    {
      heading: "13. Children",
      paragraphs: [
        "Our website is intended for adults. Customers under 18 should place orders with the consent of a parent or guardian, and we do not knowingly collect information from children without that consent.",
      ],
    },
    {
      heading: "14. Complaints",
      paragraphs: [
        "If you have a concern about how we handle your personal information, contact us first on WhatsApp or at {email}. We will respond within 30 days.",
        "If you are not satisfied with our response, you can complain to the Office of the Australian Information Commissioner (OAIC) at oaic.gov.au or on 1300 363 992.",
      ],
    },
    {
      heading: "15. Changes to this policy",
      paragraphs: [
        "We may update this policy when our store or the law changes. The date at the top shows the latest version. Important changes will be highlighted on this page.",
      ],
    },
  ] as LegalSection[],
};

const es: typeof en = {
  metaTitle: "Política de privacidad",
  title: "Política de privacidad",
  intro:
    "Esta política explica qué datos personales recogemos, para qué, con quién los compartimos y cómo puedes acceder a ellos o corregirlos. Última actualización: 29 de noviembre de 2026.",
  sections: [
    {
      heading: "1. Quién es responsable de tus datos",
      paragraphs: [
        "Esta tienda es operada por {seller}{abnClause}. Somos responsables de los datos personales que se recogen en este sitio. Puedes escribirnos sobre privacidad por WhatsApp con el botón de este sitio o por email a {email}.",
        "Tratamos los datos personales según los Australian Privacy Principles de la Privacy Act 1988 (Cth). Aunque la ley no obligue a un negocio de nuestro tamaño a seguirlos, decidimos hacerlo.",
      ],
    },
    {
      heading: "2. Qué datos recogemos",
      paragraphs: ["Solo recogemos lo necesario para venderte y entregarte tu pedido:"],
      bullets: [
        "Datos del pedido: tu nombre y celular y, si eliges envío, tu dirección, suburbio, ciudad y código postal.",
        "Lo que compras: los productos, tallas, colores, cantidades, precios y el modo de entrega que elijas.",
        "Datos del pago: la referencia del pedido y la confirmación de que llegó tu transferencia. Si nos mandas el comprobante por WhatsApp, puede mostrar tu nombre, tu banco y parte de los datos de tu cuenta. Nunca pedimos ni guardamos datos de tarjetas.",
        "Tarjetas de regalo: el código usado en un pedido y, en las tarjetas que emitimos, el nombre y el contacto de quien la recibe si nos los das.",
        "Mensajes: lo que nos escribes por WhatsApp o por email.",
        "Datos técnicos: las cookies que se explican en la sección 9. Nuestros proveedores de hosting pueden guardar registros normales del servidor (como la dirección IP y el tipo de navegador) por seguridad y para que el sitio funcione.",
      ],
    },
    {
      heading: "3. Cómo los recogemos",
      paragraphs: [
        "Recogemos tus datos directamente de ti cuando haces un pedido, nos escribes o recoges un pedido. No compramos datos personales ni los sacamos de perfiles en redes sociales.",
        "Puedes navegar el sitio sin darnos ningún dato personal. Si no nos das tu nombre, tu celular y (para envíos) tu dirección, no podemos procesar tu pedido.",
      ],
    },
    {
      heading: "4. Para qué los usamos",
      bullets: [
        "Para procesar tu pedido, confirmar tu pago y apartar tus prendas.",
        "Para enviar tu pedido o dejarlo listo para recoger, y mandarte el número de seguimiento.",
        "Para contactarte por WhatsApp sobre tu pedido, cambios, devoluciones o reembolsos.",
        "Para atender reclamos, garantías y nuestras obligaciones según la Australian Consumer Law.",
        "Para prevenir fraudes y mantener el sitio seguro.",
        "Para llevar los registros comerciales y tributarios que exige la ley.",
      ],
    },
    {
      heading: "5. Publicidad",
      paragraphs: [
        "Por ahora no enviamos mensajes publicitarios. Si lo hacemos en el futuro, será solo con tu consentimiento, cada mensaje tendrá una forma simple de darte de baja y cumpliremos la Spam Act 2003.",
        "Nunca vendemos, alquilamos ni intercambiamos tus datos personales.",
      ],
    },
    {
      heading: "6. Con quién los compartimos",
      paragraphs: [
        "Solo compartimos tus datos con las personas y servicios que nos ayudan a operar la tienda, y solo lo que cada uno necesita:",
      ],
      bullets: [
        "Empresas de envíos (por ejemplo Australia Post o Sendle): tu nombre, dirección y celular, para entregar tu paquete.",
        "Proveedores de hosting y base de datos (Hostinger y Supabase): guardan el sitio y nuestra base de pedidos.",
        "WhatsApp (Meta): cuando nos escribes o te escribimos sobre tu pedido.",
        "Nuestro proveedor de email: cuando nos escribes por email.",
        "Bancos: para recibir tu transferencia o devolverte dinero.",
        "Asesores, como contadores o abogados, y autoridades públicas cuando la ley lo exige.",
      ],
    },
    {
      heading: "7. Datos guardados o enviados al extranjero",
      paragraphs: [
        "Nuestro sitio está alojado en Hostinger en servidores en Malasia, y nuestra base de pedidos en Supabase en servidores en Singapur, así que los datos que nos das se guardan en el extranjero. Algunos servicios que usamos pueden guardar o procesar datos en el extranjero: WhatsApp (Meta) y los proveedores de email pueden manejar mensajes en países como Estados Unidos. Elegimos proveedores confiables y solo compartimos lo necesario.",
      ],
    },
    {
      heading: "8. Cómo los protegemos",
      bullets: [
        "El sitio usa conexiones cifradas (HTTPS).",
        "Solo el personal autorizado puede ver los pedidos, desde un área de administración protegida con inicio de sesión y control de roles.",
        "Nuestra base de datos restringe el acceso por defecto, y las claves con acceso total se guardan solo en el servidor.",
        "No aceptamos pagos con tarjeta, así que nunca manejamos números de tarjetas.",
      ],
    },
    {
      heading: "9. Cookies",
      paragraphs: [
        "Usamos solo unas pocas cookies propias, necesarias para que la tienda funcione. No usamos cookies de publicidad ni de seguimiento, ni herramientas de analítica.",
      ],
      bullets: [
        "Carrito (cart_token): recuerda las prendas de tu carrito. Dura 30 días.",
        "Idioma (lang): recuerda si elegiste inglés o español. Dura 1 año.",
        "Inicio de sesión del admin: solo para nuestro personal cuando entra al área de administración.",
      ],
    },
    {
      heading: "10. Cuánto tiempo los guardamos",
      paragraphs: [
        "Guardamos los registros de pedidos y pagos durante al menos 5 años, porque la ley tributaria australiana nos exige conservar los registros del negocio. Otros datos, como los mensajes, los guardamos solo mientras los necesitamos para los fines de la sección 4. Cuando ya no necesitamos un dato, lo borramos o quitamos lo que te identifica.",
      ],
    },
    {
      heading: "11. Acceder a tus datos y corregirlos",
      paragraphs: [
        "Puedes pedirnos una copia de los datos personales que tenemos sobre ti, pedirnos que los corrijamos si están mal o que borremos los que no estamos obligados a guardar. Escríbenos por WhatsApp o a {email}.",
        "Te respondemos dentro de 30 días. Puede que primero necesitemos confirmar tu identidad, por ejemplo pidiéndote tu número de pedido y tu celular. El acceso es gratis. Si no podemos hacer lo que pides, te explicamos por qué.",
      ],
    },
    {
      heading: "12. Filtraciones de datos",
      paragraphs: [
        "Si nos enteramos de que alguien accedió a tus datos personales o los divulgó sin autorización de una forma que probablemente te cause un daño grave, actuaremos rápido para contenerlo, te contaremos qué pasó y qué puedes hacer, y avisaremos a la Office of the Australian Information Commissioner cuando corresponda.",
      ],
    },
    {
      heading: "13. Menores de edad",
      paragraphs: [
        "Nuestro sitio está pensado para adultos. Los clientes menores de 18 años deben hacer sus pedidos con el consentimiento de su madre, padre o tutor, y no recogemos a sabiendas datos de menores sin ese consentimiento.",
      ],
    },
    {
      heading: "14. Reclamos",
      paragraphs: [
        "Si tienes una inquietud sobre cómo tratamos tus datos personales, escríbenos primero por WhatsApp o a {email}. Te respondemos dentro de 30 días.",
        "Si no quedas conforme con nuestra respuesta, puedes presentar un reclamo ante la Office of the Australian Information Commissioner (OAIC) en oaic.gov.au o al 1300 363 992.",
      ],
    },
    {
      heading: "15. Cambios a esta política",
      paragraphs: [
        "Podemos actualizar esta política cuando cambie nuestra tienda o la ley. La fecha de arriba indica la última versión. Los cambios importantes se destacarán en esta página.",
      ],
    },
  ],
};

export const privacyMessages = { en, es };
