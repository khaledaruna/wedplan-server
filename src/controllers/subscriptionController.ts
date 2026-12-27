import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import type { Document, Filter } from "mongodb";
import type Stripe from "stripe";
import { connectDB } from "../config/db.js";
import { getStripe, PREMIUM_AMOUNT, PREMIUM_CURRENCY } from "../config/stripe.js";
import { COLLECTIONS } from "../config/collections.js";

const getUserFilter = (userId: string): Filter<Document> => {
  if (ObjectId.isValid(userId)) {
    return {
      $or: [
        { _id: userId as unknown as ObjectId },
        { _id: new ObjectId(userId) },
      ],
    };
  }
  return { _id: userId as unknown as ObjectId };
};

// Create a Stripe Checkout session for vendor Premium.
export const createPremiumCheckout = async (
  req: Request,
  res: Response,
) => {
  try {
    console.log("[Checkout] Request received.");

    if (!req.auth || req.auth.role !== "vendor") {
      res.status(403).json({
        success: false,
        message: "Only vendors can subscribe to Premium.",
      });
      return;
    }
    const clientUrl = process.env.CLIENT_URL;

    console.log("[Checkout] CLIENT_URL value:", JSON.stringify(clientUrl));

    if (!clientUrl) {
      throw new Error("CLIENT_URL is not configured.");
    }

    console.log("[Checkout] Connecting to MongoDB.");

    const db = await connectDB();
    const users = db.collection("user");

    const user = await users.findOne(getUserFilter(req.auth.userId));

    if (!user) {
      res.status(404).json({
        success: false,
        message: "Vendor account not found.",
      });
      return;
    }

    if (
      user.subscription?.plan === "premium" &&
      ["active", "trialing"].includes(user.subscription?.status)
    ) {
      res.status(409).json({
        success: false,
        message: "Your Premium subscription is already active.",
      });
      return;
    }

    console.log("[Checkout] Creating Stripe session.");

    const stripe = getStripe();
    const baseUrl = clientUrl.replace(/\/$/, "");

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [
        {
          price_data: {
            currency: PREMIUM_CURRENCY,
            unit_amount: PREMIUM_AMOUNT,
            recurring: {
              interval: "month",
            },
            product_data: {
              name: "WedPlan Premium",
              description:
                "Unlimited active wedding services for vendors.",
            },
          },
          quantity: 1,
        },
      ],
      customer_email: req.auth.email,
      client_reference_id: req.auth.userId,
      metadata: {
        userId: req.auth.userId,
        plan: "premium",
      },
      subscription_data: {
        metadata: {
          userId: req.auth.userId,
          plan: "premium",
        },
      },
      success_url: `${baseUrl}/vendor/dashboard?payment=success`,
      cancel_url: `${baseUrl}/vendor/dashboard?payment=cancelled`,
    });

    console.log("[Checkout] Stripe session created:", session.id);

    if (!session.url) {
      throw new Error("Stripe did not return a Checkout URL.");
    }

    // IMPORTANT: Send the Checkout URL back to the browser.
    res.status(200).json({
      success: true,
      message: "Checkout session created successfully.",
      data: {
        checkoutUrl: session.url,
      },
    });
  } catch (error) {
    console.error("[Checkout] Error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to start Premium Checkout.",
    });
  }
};

// Update the subscription stored against the vendor account.
const saveSubscription = async (
  userId: string,
  status: string,
  customerId: string | null,
  subscriptionId: string | null,
) => {
  const db = await connectDB();

  const isActive = status === "active" || status === "trialing";

  await db.collection("user").updateOne(
    getUserFilter(userId),
    {
      $set: {
        "subscription.plan": isActive ? "premium" : "free",
        "subscription.status": status,
        "subscription.stripeCustomerId": customerId,
        "subscription.stripeSubscriptionId": subscriptionId,
        "subscription.updatedAt": new Date(),
      },
    },
  );
};

// Save a successful Stripe payment without creating duplicate records.
const saveTransaction = async (
  eventId: string,
  session: Stripe.Checkout.Session,
  userId: string,
) => {
  const db = await connectDB();

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;

  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? null;

  await db.collection(COLLECTIONS.TRANSACTIONS).updateOne(
    { stripeEventId: eventId },
    {
      $setOnInsert: {
        userId,
        amount: session.amount_total ?? PREMIUM_AMOUNT,
        currency: session.currency ?? PREMIUM_CURRENCY,
        status: "paid",
        stripeEventId: eventId,
        stripeCheckoutSessionId: session.id,
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscriptionId,
        stripePaymentIntentId: paymentIntentId,
        customerEmail:
          session.customer_details?.email ?? session.customer_email ?? null,
        createdAt: new Date(),
      },
    },
    { upsert: true },
  );
};

// Verify and process Stripe webhook events.
export const handleStripeWebhook = async (
  req: Request,
  res: Response,
) => {
  const signature = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (typeof signature !== "string" || !webhookSecret) {
    res.status(400).send("Missing Stripe webhook signature or secret.");
    return;
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripe();

    event = stripe.webhooks.constructEvent(
      req.body as Buffer,
      signature,
      webhookSecret,
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    res.status(400).send("Invalid Stripe webhook signature.");
    return;
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.mode === "subscription" && session.payment_status === "paid") {
        const userId =
          session.client_reference_id || session.metadata?.userId;

        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id ?? null;

        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id ?? null;

        if (userId && subscriptionId) {
          await saveSubscription(
            userId,
            "active",
            customerId,
            subscriptionId,
          );

          await saveTransaction(event.id, session, userId);

          console.log("[Stripe] Subscription and transaction saved:", userId);
        }
      }
    }

    if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.userId;

      const customerId =
        typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer.id;

      if (userId) {
        await saveSubscription(
          userId,
          subscription.status,
          customerId,
          subscription.id,
        );
      }
    }

    res.status(200).json({
      received: true,
    });
  } catch (error) {
    console.error("Stripe webhook processing error:", error);

    res.status(500).json({
      success: false,
      message: "Webhook processing failed.",
    });
  }
};

export const getSubscriptionStatus = async (
  req: Request,
  res: Response,
) => {
  try {
    if (!req.auth || req.auth.role !== "vendor") {
      res.status(403).json({
        success: false,
        message: "Only vendors can view subscription status.",
      });
      return;
    }

    const db = await connectDB();
    const user = await db.collection("user").findOne(
      getUserFilter(req.auth.userId),
      {
        projection: {
          subscription: 1,
        },
      },
    );

    if (!user) {
      res.status(404).json({
        success: false,
        message: "Vendor account not found.",
      });
      return;
    }

    const subscription = user.subscription ?? {
      plan: "free",
      status: "inactive",
    };

    const isPremium =
      subscription.plan === "premium" &&
      ["active", "trialing"].includes(subscription.status);

    res.status(200).json({
      success: true,
      data: {
        plan: isPremium ? "premium" : "free",
        status: subscription.status ?? "inactive",
        isPremium,
      },
    });
  } catch (error) {
    console.error("Get subscription status error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve subscription status.",
    });
  }
};