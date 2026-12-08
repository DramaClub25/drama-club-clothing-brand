
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(request: Request) {
  let redemptionId: string | null = null;
  let stripeSessionId: string | null = null;

  const admin = createAdminClient();

  async function releaseReservation() {
    if (!redemptionId) return;

    const { error } = await admin.rpc(
      "release_gift_card_redemption",
      { p_redemption_id: redemptionId }
    );

    if (error) {
      console.error("Unable to release gift card reservation:", error);
    }
  }

  try {
    const { items, giftCardCode } = await request.json();

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Your cart is empty." },
        { status: 400 }
      );
    }

    const productIds = [
      ...new Set(
        items
          .map((item) => String(item.id ?? ""))
          .filter(Boolean)
      ),
    ];

    if (productIds.length === 0) {
      throw new Error("Invalid cart items.");
    }

    const supabase = await createClient();

    // Retrieve authoritative product information.
    const { data: products, error: productError } = await supabase
      .from("products")
      .select("id, name, price, image, sizes, is_active")
      .in("id", productIds)
      .eq("is_active", true);

    if (productError) {
      console.error("Checkout product lookup error:", productError);
      throw new Error("Unable to retrieve products.");
    }

    const productMap = new Map(
      (products || []).map((product) => [
        String(product.id),
        product,
      ])
    );

    let subtotal = 0;

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
      items.map((item) => {
        const product = productMap.get(String(item.id));

        if (!product) {
          throw new Error(
            `Invalid or unavailable product: ${item.id}`
          );
        }

        const quantity = Number(item.quantity);

        if (
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 10
        ) {
          throw new Error("Invalid product quantity.");
        }

        const sizes = Array.isArray(product.sizes)
          ? product.sizes
          : [];

        if (
          item.size &&
          sizes.length > 0 &&
          !sizes.includes(item.size)
        ) {
          throw new Error("Invalid product size.");
        }

        const price = Number(product.price);

        if (!Number.isFinite(price) || price <= 0) {
          throw new Error("Invalid product price.");
        }

        const unitAmount = Math.round(price * 100);

        subtotal += unitAmount * quantity;

        return {
          quantity,
          price_data: {
            currency: "usd",
            unit_amount: unitAmount,
            product_data: {
              name: product.name,
              description: item.size
                ? `Size: ${item.size}`
                : undefined,
              metadata: {
                product_id: String(product.id),
                image: product.image || "",
                size: item.size ?? "",
                color: item.color ?? "",
              },
            },
          },
        };
      });

    let amountApplied = 0;
    let discountId: string | null = null;

    // Reserve gift card funds through the database.
    // The reservation function performs the authoritative
    // balance check while locking the gift card row.
    if (
      typeof giftCardCode === "string" &&
      giftCardCode.trim().length > 0
    ) {
      const normalizedCode = giftCardCode.trim().toUpperCase();

      // Preview available balance. The reservation RPC below
      // performs the final check and prevents double spending.
      const { data: card, error: cardError } = await admin
        .from("gift_cards")
        .select("id, current_balance, status")
        .eq("code", normalizedCode)
        .maybeSingle();

      if (cardError) {
        console.error("Gift card lookup error:", cardError);
        throw new Error("Unable to validate gift card.");
      }

      if (!card || card.status !== "active") {
        throw new Error("Invalid or inactive gift card code.");
      }

      const { data: reservations, error: reservationError } =
        await admin
          .from("gift_card_redemptions")
          .select("amount")
          .eq("gift_card_id", card.id)
          .eq("status", "reserved")
          .gt("expires_at", new Date().toISOString());

      if (reservationError) {
        console.error("Reservation lookup error:", reservationError);
        throw new Error("Unable to check gift card balance.");
      }

      const reservedAmount = (reservations || []).reduce(
        (total, reservation) =>
          total + Number(reservation.amount),
        0
      );

      const availableBalance =
        Number(card.current_balance) - reservedAmount;

      if (availableBalance <= 0) {
        throw new Error("This gift card has no available balance.");
      }

      amountApplied = Math.min(subtotal, availableBalance);

      const { data: newRedemptionId, error: reserveError } =
        await admin.rpc("reserve_gift_card", {
          p_code: normalizedCode,
          p_amount: amountApplied,
        });

      if (reserveError || !newRedemptionId) {
        console.error("Gift card reservation failed:", reserveError);
        throw new Error(
          "Unable to reserve this gift card. Please try again."
        );
      }

      redemptionId = newRedemptionId;

      // Create a one-time discount matching the reserved value.
      const coupon = await stripe.coupons.create({
        amount_off: amountApplied,
        currency: "usd",
        duration: "once",
        max_redemptions: 1,
        metadata: {
          redemption_id: redemptionId,
        },
      });

      discountId = coupon.id;
    }

    const origin = new URL(request.url).origin;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,

      ...(discountId
        ? {
            discounts: [{ coupon: discountId }],
          }
        : {}),

      wallet_options: {
        link: {
          display: "never",
        },
      },

      shipping_address_collection: {
        allowed_countries: ["US"],
      },

      phone_number_collection: {
        enabled: true,
      },

      metadata: {
        purchase_type: "merchandise",
        ...(redemptionId
          ? { gift_card_redemption_id: redemptionId }
          : {}),
      },

      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout`,
    });

    stripeSessionId = session.id;

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    // Match the reservation expiration to the Stripe session.
    if (redemptionId) {
      const { error: updateError } = await admin
        .from("gift_card_redemptions")
        .update({
          stripe_checkout_session_id: session.id,
          expires_at: new Date(
            session.expires_at * 1000
          ).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", redemptionId)
        .eq("status", "reserved");

      if (updateError) {
        console.error(
          "Unable to associate reservation with Stripe:",
          updateError
        );

        await stripe.checkout.sessions.expire(session.id);
        await releaseReservation();

        throw new Error(
          "Unable to complete checkout setup. Please try again."
        );
      }
    }

    return NextResponse.json({
      url: session.url,
      subtotal,
      giftCardApplied: amountApplied,
      remainingMerchandiseBalance: subtotal - amountApplied,
    });
  } catch (error) {
    console.error("Checkout error:", error);

    // If Stripe created a session but setup subsequently failed,
    // expire that session before releasing the reservation.
    if (stripeSessionId) {
      try {
        await stripe.checkout.sessions.expire(stripeSessionId);
      } catch (expireError) {
        console.error(
          "Unable to expire Stripe checkout session:",
          expireError
        );
      }
    }

    await releaseReservation();

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to start checkout. Please try again.",
      },
      { status: 400 }
    );
  }
}
