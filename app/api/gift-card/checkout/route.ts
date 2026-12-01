
import { NextResponse } from "next/server";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const presetAmounts = [25, 50, 100, 200];
const allowedDeliveryTimes = [
  "now",
  "morning",
  "afternoon",
  "evening",
];

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      amount,
      quantity,
      recipientType,
      recipientEmail,
      recipientName,
      deliveryDate,
      deliveryTime,
      message,
    } = body;

    // Validate gift card amount
    const selectedAmount = Number(amount);

    if (!presetAmounts.includes(selectedAmount)) {
      return NextResponse.json(
        { error: "Please select a valid gift card amount." },
        { status: 400 }
      );
    }

    // Validate quantity
    const selectedQuantity = Number(quantity);

    if (
      !Number.isInteger(selectedQuantity) ||
      selectedQuantity < 1 ||
      selectedQuantity > 10
    ) {
      return NextResponse.json(
        { error: "Gift card quantity must be between 1 and 10." },
        { status: 400 }
      );
    }

    // Validate recipient type
    if (!["someone", "myself"].includes(recipientType)) {
      return NextResponse.json(
        { error: "Invalid recipient selection." },
        { status: 400 }
      );
    }

    const isGift = recipientType === "someone";

    const email = isGift
      ? String(recipientEmail ?? "").trim()
      : "";

    const name = isGift
      ? String(recipientName ?? "").trim().slice(0, 100)
      : "";

    const giftMessage = isGift
      ? String(message ?? "").trim().slice(0, 500)
      : "";

    const selectedDeliveryDate = isGift
      ? String(deliveryDate ?? "")
      : "";

    const selectedDeliveryTime = isGift
      ? String(deliveryTime ?? "")
      : "";

    // Validate recipient information
    if (
      isGift &&
      (!email ||
        email.length > 320 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      return NextResponse.json(
        { error: "Please provide a valid recipient email." },
        { status: 400 }
      );
    }

    if (
      isGift &&
      !/^\d{4}-\d{2}-\d{2}$/.test(selectedDeliveryDate)
    ) {
      return NextResponse.json(
        { error: "Please select a valid delivery date." },
        { status: 400 }
      );
    }

    if (
      isGift &&
      !allowedDeliveryTimes.includes(selectedDeliveryTime)
    ) {
      return NextResponse.json(
        { error: "Please select a valid delivery time." },
        { status: 400 }
      );
    }

    // All monetary calculations happen on the server
    const unitAmount = selectedAmount * 100;
    const totalAmount = unitAmount * selectedQuantity;

    const origin = new URL(request.url).origin;

    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      mode: "payment",

      customer_creation: "always",

      line_items: [
        {
          quantity: selectedQuantity,
          price_data: {
            currency: "usd",
            unit_amount: unitAmount,
            product_data: {
              name: `Drama Club eGift Card - $${selectedAmount}`,
              description: "Digital Drama Club Brand gift card",
            },
          },
        },
      ],

      wallet_options: {
        link: {
          display: "never",
        },
      },

      metadata: {
        purchase_type: "gift_card",
        gift_card_amount: String(unitAmount),
        gift_card_quantity: String(selectedQuantity),
        recipient_type: recipientType,
        recipient_email: email,
        recipient_name: name,
        delivery_date: selectedDeliveryDate,
        delivery_time: selectedDeliveryTime,
        gift_message: giftMessage,
      },

      payment_intent_data: {
        metadata: {
          purchase_type: "gift_card",
        },
      },

      success_url: `${origin}/gift-card/success?session_id={CHECKOUT_SESSION_ID}`,

      cancel_url: `${origin}/gift-card`,
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    return NextResponse.json({
      url: session.url,
      total: totalAmount,
    });
  } catch (error) {
    console.error("Gift card checkout error:", error);

    return NextResponse.json(
      {
        error: "Unable to start gift card checkout. Please try again.",
      },
      { status: 500 }
    );
  }
}
