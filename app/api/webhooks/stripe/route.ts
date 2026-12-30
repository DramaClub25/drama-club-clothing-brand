
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPrintfulDraftOrder } from "@/lib/printful/create-draft-order";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

type ProductVariantMapping = {
  variant_id?: number;
  sync_variant_id?: number;
};

type OrderItem = {
  product_id: string | null;
  variant_id: number | null;
  printful_variant_id: number | null;
  printful_mapping_status: "ready" | "failed";
  printful_mapping_error: string | null;
  size: string | null;
  color: string | null;
  name: string;
  quantity: number;
  amount_total: number;
  currency: string;
  image: string | null;
};

function getProductMetadata(
  product:
    | Stripe.Product
    | Stripe.DeletedProduct
    | string
    | null
    | undefined
): Stripe.Metadata {
  if (!product || typeof product === "string" || !("metadata" in product)) {
    return {};
  }

  return product.metadata ?? {};
}

function resolveVariantMapping(
  mappings: unknown,
  color: string | null,
  size: string | null,
  stripeVariantId: number
): number | null {
  if (
    !mappings ||
    typeof mappings !== "object" ||
    Array.isArray(mappings)
  ) {
    return null;
  }

  const record = mappings as Record<string, unknown>;

  let colorMapping: unknown;

  if (color) {
    colorMapping = record[color];
  } else {
    const colorKeys = Object.keys(record);

    // Allow missing color only when there is exactly one color.
    if (colorKeys.length === 1) {
      colorMapping = record[colorKeys[0]];
    } else if (size && record[size] !== undefined) {
      // Legacy flat mapping: catalog ID only, not a verified
      // Printful synced variant ID.
      return null;
    } else {
      return null;
    }
  }

  if (
    !colorMapping ||
    typeof colorMapping !== "object" ||
    Array.isArray(colorMapping) ||
    !size
  ) {
    return null;
  }

  const sizeMapping = (
    colorMapping as Record<string, unknown>
  )[size];

  if (
    !sizeMapping ||
    typeof sizeMapping !== "object" ||
    Array.isArray(sizeMapping)
  ) {
    return null;
  }

  const variant = sizeMapping as ProductVariantMapping;

  const catalogVariantId = Number(variant.variant_id);
  const syncVariantId = Number(variant.sync_variant_id);

  if (
    !Number.isInteger(catalogVariantId) ||
    catalogVariantId <= 0 ||
    catalogVariantId !== stripeVariantId ||
    !Number.isInteger(syncVariantId) ||
    syncVariantId <= 0
  ) {
    return null;
  }

  return syncVariantId;
}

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

    // Read original Stripe metadata first.
    const rawItems = lineItems.data.map((item) => {
      const metadata = getProductMetadata(item.price?.product);

      const productId = metadata.product_id?.trim() || null;
      const size = metadata.size?.trim() || null;
      const color = metadata.color?.trim() || null;

      const parsedVariantId = Number(metadata.variant_id);

      const variantId =
        Number.isInteger(parsedVariantId) && parsedVariantId > 0
          ? parsedVariantId
          : null;

      return {
        productId,
        variantId,
        size,
        color,
        name: item.description ?? "Store item",
        quantity: item.quantity ?? 1,
        amount_total: item.amount_total ?? 0,
        currency: item.currency ?? "usd",
        image: metadata.image?.trim() || null,
      };
    });

    // Resolve product mappings from Supabase.
    const productIds = [
      ...new Set(
        rawItems
          .map((item) => item.productId)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    const productMap = new Map<
      string,
      { printful_variants: unknown }
    >();

    if (productIds.length > 0) {
      const { data: products, error: productError } = await supabase
        .from("products")
        .select("id, printful_variants")
        .in("id", productIds);

      if (productError) {
        console.error("Printful product mapping lookup failed:", productError);
        throw new Error("Unable to retrieve product fulfillment mappings.");
      }

      for (const product of products ?? []) {
        productMap.set(String(product.id), {
          printful_variants: product.printful_variants,
        });
      }
    }

    const items: OrderItem[] = rawItems.map((item) => {
      const product = item.productId
        ? productMap.get(item.productId)
        : undefined;

      const mappedVariantId =
        product && item.variantId
          ? resolveVariantMapping(
              product.printful_variants,
              item.color,
              item.size,
              item.variantId
            )
          : null;

        const mappingError = !item.productId
          ? "Missing Stripe product ID."
          : !item.variantId
            ? "Missing or invalid Stripe catalog variant ID."
            : !product
              ? "Product or Printful mapping not found in Supabase."
              : !item.size
                ? "Missing selected product size."
                : !mappedVariantId
                  ? "Stripe variant does not match the Supabase Printful mapping."
                  : null;

      return {
        product_id: item.productId,
        variant_id: item.variantId,
        printful_variant_id: mappedVariantId,
        printful_mapping_status: mappingError ? "failed" : "ready",
        printful_mapping_error: mappingError,
        size: item.size,
        color: item.color,
        name: item.name,
        quantity: item.quantity,
        amount_total: item.amount_total,
        currency: item.currency,
        image: item.image,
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

    // Save the order before attempting fulfillment.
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
          payment_method:
            giftCardAmount > 0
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

    // Mark the successfully paid order as paid.
    const { data: paidOrder, error: paymentUpdateError } =
      await supabase
        .from("orders")
        .update({
          payment_status: "paid",
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.id)
        .select(`
          id,
          order_number,
          customer_name,
          customer_email,
          customer_phone,
          shipping_address,
          items
        `)
        .single();

    if (paymentUpdateError || !paidOrder) {
      console.error(
        "Order payment status update failed:",
        paymentUpdateError
      );

      return NextResponse.json(
        { error: "Unable to update order payment status." },
        { status: 500 }
      );
    }

    // Preserve paid orders even when fulfillment mapping is incomplete.
    const invalidItems = items.filter(
      (item) =>
        item.printful_mapping_status !== "ready" ||
        !item.printful_variant_id ||
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0
    );

if (invalidItems.length > 0) {
  const mappingError = invalidItems
    .map(
      (item) =>
        `${item.name}: ${
          item.printful_mapping_error ?? "Printful mapping needs review."
        }`
    )
    .join("; ");

  const { error: reviewError } = await supabase
    .from("orders")
    .update({
      printful_status: "needs_review",
      printful_error: mappingError,
      updated_at: new Date().toISOString(),
    })
    .eq("id", paidOrder.id);

  if (reviewError) {
    console.error("Unable to record Printful review status:", reviewError);
  }

  console.error("Paid order requires manual Printful mapping review:", {
    orderId: paidOrder.id,
    orderNumber: paidOrder.order_number,
    invalidItems,
  });

  return NextResponse.json({ received: true });
}

    // Create a Printful draft only when every item is verified.
    try {
      const address = paidOrder.shipping_address as {
        line1?: string;
        line2?: string;
        city?: string;
        state?: string;
        postal_code?: string;
        country?: string;
      };

      if (
        !address?.line1 ||
        !address.city ||
        !address.postal_code ||
        !address.country
      ) {
        throw new Error(
          "Order is missing required shipping address details."
        );
      }

      const printfulItems = items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        printful_variant_id: item.printful_variant_id!,
      }));

      await createPrintfulDraftOrder({
        orderId: paidOrder.id,
        orderNumber: paidOrder.order_number,
        customerName: paidOrder.customer_name,
        customerEmail: paidOrder.customer_email,
        customerPhone: paidOrder.customer_phone,
        shippingAddress: {
          line1: address.line1,
          line2: address.line2 ?? null,
          city: address.city,
          state: address.state ?? "",
          postal_code: address.postal_code,
          country: address.country,
        },
        items: printfulItems,
      });
    } catch (printfulError) {
      console.error("Printful draft creation failed:", printfulError);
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
