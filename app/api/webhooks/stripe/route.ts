
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    return NextResponse.json(
      { error: "Missing webhook configuration." },
      { status: 400 }
    );
  }

  const body = await request.text();

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      webhookSecret
    );
  } catch (error) {
    console.error("Webhook signature verification failed:", error);

    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 400 }
    );
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status !== "paid") {
      return NextResponse.json({ received: true });
    }

    try {
      const supabase = createAdminClient();

      // Retrieve Stripe line items.
      const lineItems = await stripe.checkout.sessions.listLineItems(
        session.id,
        {
          expand: ["data.price.product"],
        }
      );

      const items = lineItems.data.map((item) => {
        const product = item.price?.product;

        const image =
          typeof product === "object" &&
          product !== null &&
          "metadata" in product
            ? product.metadata.image ?? null
            : null;

        return {
          name: item.description ?? "Store item",
          quantity: item.quantity ?? 1,
          amount_total: item.amount_total ?? 0,
          currency: item.currency,
          image,
        };
      });

      // Save the order for both regular and gift card purchases.
      const { data: order, error: orderError } = await supabase
        .from("orders")
        .upsert(
          {
            stripe_checkout_session_id: session.id,
            stripe_payment_intent_id:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id ?? null,
            customer_name: session.customer_details?.name ?? null,
            customer_email: session.customer_details?.email ?? null,
            customer_phone: session.customer_details?.phone ?? null,
            shipping_address:
              session.collected_information?.shipping_details?.address ??
              session.customer_details?.address ??
              null,
            items,
            subtotal_amount: session.amount_subtotal ?? 0,
            shipping_amount: session.shipping_cost?.amount_total ?? 0,
            tax_amount: session.total_details?.amount_tax ?? 0,
            total_amount: session.amount_total ?? 0,
            currency: session.currency ?? "usd",
            payment_status: "paid",
          },
          {
            onConflict: "stripe_checkout_session_id",
          }
        )
        .select("id")
        .single();

      if (orderError || !order) {
        console.error("Supabase order insert failed:", orderError);

        return NextResponse.json(
          { error: "Unable to save order." },
          { status: 500 }
        );
      }

      // Gift card processing.
      if (session.metadata?.purchase_type === "gift_card") {
        const metadata = session.metadata;

        const cardAmount = Number(metadata.gift_card_amount);
        const quantity = Number(metadata.gift_card_quantity);

        const allowedAmounts = [2500, 5000, 10000, 20000];

        if (
          !allowedAmounts.includes(cardAmount) ||
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 10 ||
          session.amount_total !== cardAmount * quantity ||
          session.currency !== "usd"
        ) {
          console.error(
            "Invalid gift card purchase metadata:",
            session.id
          );

          return NextResponse.json(
            { error: "Invalid gift card purchase details." },
            { status: 400 }
          );
        }

        const recipientType = metadata.recipient_type;

        if (!["someone", "myself"].includes(recipientType)) {
          return NextResponse.json(
            { error: "Invalid gift card recipient." },
            { status: 400 }
          );
        }

        const isGift = recipientType === "someone";

        const purchaserEmail =
          session.customer_details?.email ?? null;

        const recipientEmail = isGift
          ? metadata.recipient_email || null
          : purchaserEmail;

        const recipientName = isGift
          ? metadata.recipient_name || null
          : session.customer_details?.name ?? null;

        // Issue cards and purchase transactions atomically in Supabase.
        const { data: issuanceResult, error: issuanceError } =
          await supabase.rpc("issue_gift_cards", {
            p_session_id: session.id,
            p_order_id: order.id,
            p_card_amount: cardAmount,
            p_quantity: quantity,
            p_currency: session.currency ?? "usd",
            p_purchaser_email: purchaserEmail,
            p_recipient_email: recipientEmail,
            p_recipient_name: recipientName,
            p_message: isGift
              ? metadata.gift_message || null
              : null,
            p_delivery_date: isGift
              ? metadata.delivery_date || null
              : null,
            p_delivery_time: isGift
              ? metadata.delivery_time || null
              : null,
          });

        if (issuanceError || !issuanceResult?.success) {
          console.error(
            "Atomic gift card issuance failed:",
            issuanceError
          );

          return NextResponse.json(
            { error: "Unable to issue gift cards." },
            { status: 500 }
          );
        }

        console.log(
          `Issued ${quantity} gift card(s) for Stripe session ${session.id}`
        );
      }
    } catch (error) {
      console.error("Order processing failed:", error);

      return NextResponse.json(
        { error: "Unable to process order." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ received: true });
}
