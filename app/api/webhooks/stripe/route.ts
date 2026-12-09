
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

  const supabase = createAdminClient();

  try {
    // Release reservations for expired or failed payments.
    if (
      event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_failed"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      const redemptionId = session.metadata?.gift_card_redemption_id;

      if (redemptionId) {
        const { error } = await supabase.rpc(
          "release_gift_card_redemption",
          { p_redemption_id: redemptionId }
        );

        if (error) {
          console.error("Reservation release failed:", error);
          return NextResponse.json(
            { error: "Unable to release reservation." },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({ received: true });
    }

    // Ignore unrelated Stripe events.
    if (
      event.type !== "checkout.session.completed" &&
      event.type !== "checkout.session.async_payment_succeeded"
    ) {
      return NextResponse.json({ received: true });
    }

    const session = event.data.object as Stripe.Checkout.Session;

    const isGiftCardPurchase =
      session.metadata?.purchase_type === "gift_card";

    const redemptionId =
      session.metadata?.gift_card_redemption_id ?? null;

    const isPaid = session.payment_status === "paid";
    const isFullyCovered =
      session.payment_status === "no_payment_required";

    if (!isPaid && !isFullyCovered) {
      return NextResponse.json({ received: true });
    }

    if (isGiftCardPurchase && !isPaid) {
      return NextResponse.json(
        { error: "Gift card purchases require payment." },
        { status: 400 }
      );
    }

    if (isFullyCovered && !redemptionId) {
      return NextResponse.json(
        { error: "Missing gift card redemption." },
        { status: 400 }
      );
    }

    // Retrieve Stripe line items.
    const lineItems = await stripe.checkout.sessions.listLineItems(
      session.id,
      { expand: ["data.price.product"] }
    );

    const items = lineItems.data.map((item) => {
      const product = item.price?.product;

      const image =
        typeof product === "object" &&
        product !== null &&
        "metadata" in product
          ? product.metadata.image ?? null
          : null;

      const metadata =
        typeof product === "object" &&
        product !== null &&
        "metadata" in product
          ? product.metadata
          : {};

      return {
        productId: metadata.product_id ?? null,
        variantId: metadata.variant_id
          ? Number(metadata.variant_id)
          : null,
        size: metadata.size ?? null,
        color: metadata.color ?? null,
        name: item.description ?? "Store item",
        quantity: item.quantity ?? 1,
        amount_total: item.amount_total ?? 0,
        currency: item.currency,
        image,
      };
    });

    // Gift card issuance.
    if (isGiftCardPurchase) {
      const metadata = session.metadata ?? {};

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

      // Preserve existing issuance behavior.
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
            customer_email: purchaserEmail,
            customer_phone: session.customer_details?.phone ?? null,
            items,
            subtotal_amount: session.amount_subtotal ?? 0,
            shipping_amount: session.shipping_cost?.amount_total ?? 0,
            tax_amount: session.total_details?.amount_tax ?? 0,
            total_amount: session.amount_total ?? 0,
            currency: session.currency ?? "usd",
            payment_method: "stripe",
            gift_card_amount: 0,
            payment_status: "paid",
          },
          { onConflict: "stripe_checkout_session_id" }
        )
        .select("id")
        .single();

      if (orderError || !order) {
        console.error("Gift card order save failed:", orderError);
        return NextResponse.json(
          { error: "Unable to save gift card order." },
          { status: 500 }
        );
      }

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
          p_message: isGift ? metadata.gift_message || null : null,
          p_delivery_date: isGift
            ? metadata.delivery_date || null
            : null,
          p_delivery_time: isGift
            ? metadata.delivery_time || null
            : null,
        });

      if (issuanceError || !issuanceResult?.success) {
        console.error("Gift card issuance failed:", issuanceError);
        return NextResponse.json(
          { error: "Unable to issue gift cards." },
          { status: 500 }
        );
      }

      return NextResponse.json({ received: true });
    }

    // Calculate the actual gift card contribution.
    let giftCardAmount = 0;

    if (redemptionId) {
      const { data: redemption, error: redemptionError } =
        await supabase
          .from("gift_card_redemptions")
          .select(
            "id, amount, status, stripe_checkout_session_id"
          )
          .eq("id", redemptionId)
          .maybeSingle();

      if (redemptionError || !redemption) {
        console.error("Redemption lookup failed:", redemptionError);
        return NextResponse.json(
          { error: "Unable to verify gift card reservation." },
          { status: 500 }
        );
      }

      if (
        redemption.stripe_checkout_session_id !== session.id ||
        !["reserved", "redeemed"].includes(redemption.status)
      ) {
        return NextResponse.json(
          { error: "Gift card reservation does not match checkout." },
          { status: 400 }
        );
      }

      giftCardAmount = Number(redemption.amount);
    }

    const subtotal = session.amount_subtotal ?? 0;
    const stripeTotal = session.amount_total ?? 0;
    const shippingAmount =
      session.shipping_cost?.amount_total ?? 0;
    const taxAmount =
      session.total_details?.amount_tax ?? 0;

    // Validate the relationship between the gift card and Stripe.
    if (
      giftCardAmount > subtotal ||
      subtotal - giftCardAmount + shippingAmount + taxAmount !==
        stripeTotal
    ) {
      console.error("Checkout amount mismatch:", {
        sessionId: session.id,
        subtotal,
        giftCardAmount,
        shippingAmount,
        taxAmount,
        stripeTotal,
      });

      return NextResponse.json(
        { error: "Checkout totals do not match." },
        { status: 400 }
      );
    }

    if (isFullyCovered && stripeTotal !== 0) {
      return NextResponse.json(
        { error: "Invalid fully covered checkout total." },
        { status: 400 }
      );
    }

    // Save the order as unpaid first.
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
          subtotal_amount: subtotal,
          shipping_amount: shippingAmount,
          tax_amount: taxAmount,
          total_amount: subtotal + shippingAmount + taxAmount,
          currency: session.currency ?? "usd",
          payment_method: giftCardAmount > 0
            ? stripeTotal > 0
              ? "gift_card_and_stripe"
              : "gift_card"
            : "stripe",
          gift_card_amount: giftCardAmount,
          payment_status: "unpaid",
        },
        { onConflict: "stripe_checkout_session_id" }
      )
      .select("id")
      .single();

    if (orderError || !order) {
      console.error("Merchandise order save failed:", orderError);
      return NextResponse.json(
        { error: "Unable to save merchandise order." },
        { status: 500 }
      );
    }

    // Finalize gift card redemption before marking the order paid.
    if (redemptionId) {
      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id ?? null;

      const { data: finalized, error: finalizeError } =
        await supabase.rpc("finalize_gift_card_redemption", {
          p_redemption_id: redemptionId,
          p_order_id: order.id,
          p_stripe_payment_intent_id: paymentIntentId,
          p_stripe_checkout_session_id: session.id,
        });

      if (finalizeError || finalized !== true) {
        console.error("Redemption finalization failed:", finalizeError);
        return NextResponse.json(
          { error: "Unable to finalize gift card redemption." },
          { status: 500 }
        );
      }
    }

    // Only mark paid after the gift card transaction succeeds.
    const { error: paymentUpdateError } = await supabase
      .from("orders")
      .update({
        payment_status: "paid",
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id);

    if (paymentUpdateError) {
      console.error("Order payment status update failed:", paymentUpdateError);
      return NextResponse.json(
        { error: "Unable to update order payment status." },
        { status: 500 }
      );
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Order processing failed:", error);

    return NextResponse.json(
      { error: "Unable to process order." },
      { status: 500 }
    );
  }
}
