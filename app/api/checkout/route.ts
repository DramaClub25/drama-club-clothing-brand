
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
    const {
      items,
      giftCardCode,
      shippingAddress,
      shippingRateId,
    } = await request.json();

    if (!Array.isArray(items) || items.length === 0) {
  return NextResponse.json(
    { error: "Your cart is empty." },
    { status: 400 }
  );
}

    if (
      !shippingAddress ||
      typeof shippingAddress !== "object" ||
      !shippingAddress.address1 ||
      !shippingAddress.city ||
      !shippingAddress.state_code ||
      !shippingAddress.zip ||
      shippingAddress.country_code !== "US" ||
      typeof shippingRateId !== "string" ||
      !shippingRateId
    ) {
      return NextResponse.json(
        { error: "Please provide a valid shipping address and shipping method." },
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
      .select(
        "id, name, price, image, sizes, colors, is_active, printful_variants, unavailable_variants"
      )      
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

    const printfulItems: {
      variant_id: number;
      quantity: number;
    }[] = [];

    let subtotal = 0;

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
      items.map((item) => {
        const product = productMap.get(String(item.id));

        if (!product) {
          throw new Error(
            `Invalid or unavailable product: ${item.id}`
          );
        }


        const variants = product.printful_variants;
        const unavailableVariants = product.unavailable_variants;

        const selectedSize = String(item.size ?? "");
        const selectedColor = String(item.color ?? "");

        const sizes = Array.isArray(product.sizes)
          ? product.sizes
          : [];

        const colors = Array.isArray(product.colors)
          ? product.colors
          : [];

        // Validate the selected size.
        if (sizes.length > 0) {
          if (!selectedSize) {
            throw new Error("Please select a product size.");
          }

          if (!sizes.includes(selectedSize)) {
            throw new Error("Invalid product size.");
          }
        }

        // Validate the selected color.
        if (colors.length > 0) {
          if (!selectedColor) {
            throw new Error("Please select a product color.");
          }

          if (!colors.includes(selectedColor)) {
            throw new Error("Invalid product color.");
          }
        }

        // Check whether this exact color/size combination
        // has been marked unavailable in Supabase.
        if (
          unavailableVariants &&
          typeof unavailableVariants === "object" &&
          !Array.isArray(unavailableVariants)
        ) {
          const unavailableRecord =
            unavailableVariants as Record<string, unknown>;

          const unavailableColorMapping =
            unavailableRecord[selectedColor] ??
            ((colors.length === 1 && selectedColor === colors[0]) ||
            (colors.length === 0 &&
              Object.keys(unavailableRecord).length === 1)
              ? Object.values(unavailableRecord)[0]
              : undefined);

          if (
            unavailableColorMapping &&
            typeof unavailableColorMapping === "object" &&
            !Array.isArray(unavailableColorMapping)
          ) {
            const unavailableSize = (
              unavailableColorMapping as Record<string, unknown>
            )[selectedSize];

            if (
              unavailableSize &&
              typeof unavailableSize === "object" &&
              !Array.isArray(unavailableSize)
            ) {
              const status = (
                unavailableSize as Record<string, unknown>
              ).status;

              if (status !== "available") {
                throw new Error(
                  `${product.name} in ${selectedColor} / ${selectedSize} is currently unavailable. Please choose another option.`
                );
              }
            }
          }
        }

        // Resolve the authoritative Printful catalog variant ID.
        let expectedVariantId = NaN;

        if (
          variants &&
          typeof variants === "object" &&
          !Array.isArray(variants)
        ) {
          const variantsRecord =
            variants as Record<string, unknown>;

          // Support legacy flat mappings: { "M": 12345 }
          const flatVariant = Number(
            variantsRecord[selectedSize]
          );

          if (
            selectedSize &&
            Number.isInteger(flatVariant) &&
            flatVariant > 0
          ) {
            expectedVariantId = flatVariant;
          } else {
            // Support nested mappings:
            // { "Black": { "M": { "variant_id": 12345 } } }
            const colorMapping =
              variantsRecord[selectedColor] ??
              (Object.keys(variantsRecord).length === 1
                ? Object.values(variantsRecord)[0]
                : undefined);

            if (
              colorMapping &&
              typeof colorMapping === "object" &&
              !Array.isArray(colorMapping)
            ) {
              const sizeRecord =
                colorMapping as Record<string, unknown>;

              // Normal size-based product.
              if (selectedSize) {
                const sizeMapping = sizeRecord[selectedSize];

                if (
                  typeof sizeMapping === "number" ||
                  typeof sizeMapping === "string"
                ) {
                  expectedVariantId = Number(sizeMapping);
                } else if (
                  sizeMapping &&
                  typeof sizeMapping === "object" &&
                  !Array.isArray(sizeMapping)
                ) {
                  expectedVariantId = Number(
                    (sizeMapping as Record<string, unknown>)
                      .variant_id
                  );
                }
              } else {
                // One-size product: accept a mapping only when
                // it contains exactly one unambiguous variant.
                const mappedVariants = Object.values(sizeRecord);

                if (mappedVariants.length === 1) {
                  const onlyVariant = mappedVariants[0];

                  if (
                    onlyVariant &&
                    typeof onlyVariant === "object" &&
                    !Array.isArray(onlyVariant)
                  ) {
                    expectedVariantId = Number(
                      (onlyVariant as Record<string, unknown>)
                        .variant_id
                    );
                  } else {
                    expectedVariantId = Number(onlyVariant);
                  }
                }
              }
            }
          }
        }

        // Never send an invalid variant ID to Printful.
        if (
          !Number.isInteger(expectedVariantId) ||
          expectedVariantId <= 0
        ) {
          throw new Error(
            `Unable to verify the Printful variant for ${product.name}. Please contact us for assistance.`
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

        printfulItems.push({
          variant_id: expectedVariantId,
          quantity,
        });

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
                variant_id: String(expectedVariantId),
                size: String(item.size ?? ""),
                color: String(item.color ?? ""),
                image: product.image || "",
              },
            },
          },
        };
      });

      // Verify the selected shipping rate directly with Printful.
const printfulResponse = await fetch(
  "https://api.printful.com/shipping/rates",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PRINTFUL_API_TOKEN}`,
      "X-PF-Store-Id": "6540743",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      recipient: {
        address1: shippingAddress.address1,
        city: shippingAddress.city,
        state_code: shippingAddress.state_code,
        country_code: "US",
        zip: shippingAddress.zip,
      },
      items: printfulItems,
      currency: "USD",
      locale: "en_US",
    }),
  }
);

      const printfulData = await printfulResponse.json();

      if (!printfulResponse.ok) {
        console.error(
          "Printful shipping verification error:",
          printfulData
        );
        throw new Error("Unable to verify shipping with Printful.");
      }

      const printfulRates = Array.isArray(printfulData.result)
        ? printfulData.result
        : [];

      const selectedShippingRate = printfulRates.find(
        (rate: { id: string }) =>
          String(rate.id) === shippingRateId
      );

      if (!selectedShippingRate) {
        throw new Error(
          "The selected shipping method is no longer available. Please select another."
        );
      }

const baseShippingAmount = Math.round(
  Number(selectedShippingRate.rate) * 100
);

if (
  !Number.isFinite(baseShippingAmount) ||
  baseShippingAmount < 0
) {
  throw new Error("Invalid shipping price from Printful.");
}

// Temporary Printful U.S. shipping surcharge.
// Applies through January 17, 2027, inclusive.
const PRINTFUL_US_SURCHARGE_CENTS = 40;
const PRINTFUL_US_SURCHARGE_END_DATE = "2027-01-17";

const currentDate = new Date().toISOString().slice(0, 10);

const shippingSurchargeCents =
  shippingAddress.country_code === "US" &&
  currentDate <= PRINTFUL_US_SURCHARGE_END_DATE
    ? PRINTFUL_US_SURCHARGE_CENTS
    : 0;

// Final shipping amount charged through Stripe.
const shippingAmount =
  baseShippingAmount + shippingSurchargeCents;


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

      shipping_options: [
        {
          shipping_rate_data: {
            type: "fixed_amount",
            fixed_amount: {
              amount: shippingAmount,
              currency: "usd",
            },
            display_name: "Flat Rate Shipping — 4–6 Business Weeks",
            ...(Number(selectedShippingRate.minDeliveryDays) > 0 &&
              Number(selectedShippingRate.maxDeliveryDays) >=
                Number(selectedShippingRate.minDeliveryDays)
              ? {
                delivery_estimate: {
                  minimum: {
                    unit: "business_day" as const,
                    value: 20,
                  },
                  maximum: {
                    unit: "business_day" as const,
                    value: 30,
                  },
                  },
                }
              : {}),
          },
        },
      ],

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
      shipping_base_amount_cents: String(baseShippingAmount),
      shipping_surcharge_cents: String(shippingSurchargeCents),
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
