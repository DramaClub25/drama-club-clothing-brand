
import Link from "next/link";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

type GiftCardSuccessPageProps = {
  searchParams: Promise<{
    session_id?: string;
  }>;
};

export default async function GiftCardSuccessPage({
  searchParams,
}: GiftCardSuccessPageProps) {
  const { session_id } = await searchParams;

  if (!session_id || !session_id.startsWith("cs_")) {
    return <InvalidSession />;
  }

  try {
    // Verify the checkout session directly with Stripe.
    const session = await stripe.checkout.sessions.retrieve(session_id);

    if (
      session.payment_status !== "paid" ||
      session.mode !== "payment" ||
      session.metadata?.purchase_type !== "gift_card"
    ) {
      return <InvalidSession />;
    }

    const quantity = Number(session.metadata.gift_card_quantity);
    const amount = Number(session.metadata.gift_card_amount);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 10 ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      session.amount_total !== amount * quantity
    ) {
      return <InvalidSession />;
    }

    // Check whether the webhook has finished issuing the cards.
    const supabase = createAdminClient();

    const { data: giftCards, error } = await supabase
      .from("gift_cards")
      .select("id")
      .eq("stripe_checkout_session_id", session.id);

    const issuedCount = error ? 0 : giftCards?.length ?? 0;
    const cardsIssued = issuedCount === quantity;

    const total = (session.amount_total ?? 0) / 100;

    return (
      <main className="flex min-h-screen flex-col bg-black text-white">
        <div className="flex flex-1 items-center justify-center px-6 py-20">
          <div className="w-full max-w-2xl text-center">
            <p className="text-xs uppercase tracking-[0.35em] text-white/40">
              Drama Club Brand Clothing x Accessories
            </p>

            <div className="mx-auto mt-10 flex h-20 w-20 items-center justify-center rounded-full border border-white/30">
              <span className="font-serif text-4xl">✓</span>
            </div>

            <h1 className="mt-8 font-serif text-5xl sm:text-6xl">
              Thank You.
            </h1>

            <p className="mx-auto mt-6 max-w-lg text-sm leading-7 text-white/60 sm:text-base">
              Your Dramatic eGift Card purchase was successful. We appreciate
              you choosing Drama Club Brand.
            </p>

            <div className="mx-auto mt-12 max-w-md border-y border-white/10 py-8">
              <p className="text-xs uppercase tracking-[0.3em] text-white/40">
                Purchase Summary
              </p>

              <div className="mt-6 flex justify-between text-sm">
                <span className="text-white/50">Gift card amount</span>
                <span>${(amount / 100).toFixed(2)}</span>
              </div>

              <div className="mt-4 flex justify-between text-sm">
                <span className="text-white/50">Quantity</span>
                <span>{quantity}</span>
              </div>

              <div className="mt-4 flex justify-between border-t border-white/10 pt-4 font-serif text-xl">
                <span>Total paid</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>

            <div className="mx-auto mt-8 max-w-md border border-white/10 bg-white/[0.03] px-6 py-6">
              {cardsIssued ? (
                <>
                  <p className="font-serif text-xl">
                    Your gift cards are ready.
                  </p>

                  <p className="mt-3 text-sm leading-6 text-white/50">
                    {quantity} unique gift card
                    {quantity === 1 ? " has" : "s have"} been successfully
                    created. Delivery arrangements are handled separately.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-serif text-xl">
                    Your gift cards are being prepared.
                  </p>

                  <p className="mt-3 text-sm leading-6 text-white/50">
                    Your payment is confirmed. We're waiting for the gift card
                    issuance process to finish. Please check back shortly.
                  </p>
                </>
              )}
            </div>

            <p className="mt-8 text-xs text-white/30">
              Order reference: {session.id}
            </p>

            <Link
              href="/shop"
              className="mt-10 inline-flex bg-white px-10 py-4 font-serif text-sm uppercase tracking-wide text-black transition hover:bg-white/80"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </main>
    );
  } catch (error) {
    console.error("Gift card success page error:", error);

    return <InvalidSession />;
  }
}

function InvalidSession() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
      <div className="max-w-lg text-center">
        <h1 className="font-serif text-4xl">
          Unable to verify your purchase.
        </h1>

        <p className="mt-5 text-sm leading-7 text-white/50">
          We couldn't verify this gift card checkout session. If you completed
          your payment, please contact Drama Club Brand for assistance.
        </p>

        <Link
          href="/gift-card"
          className="mt-8 inline-flex border border-white/40 px-8 py-4 font-serif text-sm transition hover:bg-white hover:text-black"
        >
          Return to Gift Cards
        </Link>
      </div>
    </main>
  );
}
