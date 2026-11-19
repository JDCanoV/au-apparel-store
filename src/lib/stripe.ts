import "server-only";

import Stripe from "stripe";

import { requireEnv } from "@/lib/env";

let stripe: Stripe | undefined;

/** Cliente Stripe lazy. Usar SOLO en el servidor. */
export function getStripe(): Stripe {
  if (!stripe) {
    stripe = new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  }
  return stripe;
}
