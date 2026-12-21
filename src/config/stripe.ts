
import Stripe from "stripe";

export const PREMIUM_PRICE = 999;
export const PREMIUM_CURRENCY = "bdt";
export const PREMIUM_AMOUNT = 99900;

export const getStripe = (): Stripe => {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }

  return new Stripe(secretKey);
};
