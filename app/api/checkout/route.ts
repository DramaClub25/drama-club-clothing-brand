import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(request: Request) {
  try {
    const { items } = await request.json();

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
          .filter((id) => id.length > 0)
      ),
    ];

    const supabase = await createClient();

    // Fetch the actual products from Supabase
    const { data: products, error } = await supabase
      .from("products")
      .select("id, name, price, image, sizes, is_active")
      .in("id", productIds)
      .eq("is_active", true);

    if (error) {
      console.error("Supabase checkout product error:", error);
      throw new Error("Unable to retrieve products.");
    }

    const productMap = new Map(
      (products || []).map((product) => [
        String(product.id),
        product,
      ])
    );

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

        return {
          quantity,
          price_data: {
            currency: "usd",
            unit_amount: Math.round(price * 100),
            product_data: {
              name: product.name,
              description: item.size
                ? `Size: ${item.size}`
                : undefined,
              metadata: {
                product_id: String(product.id),
                image: product.image || "",
              },
            },
          },
        };
      });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,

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

      success_url: `${new URL(request.url).origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,

      cancel_url: `${new URL(request.url).origin}/checkout`,
    });

    return NextResponse.json({
      url: session.url,
    });
  } catch (error) {
    console.error("Checkout error:", error);

    return NextResponse.json(
      { error: "Unable to start checkout. Please try again." },
      { status: 500 }
    );
  }
}
