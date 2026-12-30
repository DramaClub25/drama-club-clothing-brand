
import Link from "next/link";
import Stripe from "stripe";
import { CheckCircle2, Package } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import ClearCartOnSuccess from "@/components/cart/ClearCartOnSuccess";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

type SuccessPageProps = {
  searchParams: Promise<{
    session_id?: string;
  }>;
};

type OrderRecord = {
  order_number: string | null;
  payment_status: string;
  created_at: string;
};

function getObservedFederalHolidays(year: number) {
  const holidays = [
    new Date(Date.UTC(year, 0, 1)),   // New Year's Day
    new Date(Date.UTC(year, 5, 19)),  // Juneteenth
    new Date(Date.UTC(year, 6, 4)),   // Independence Day
    new Date(Date.UTC(year, 10, 11)), // Veterans Day
    new Date(Date.UTC(year, 11, 25)), // Christmas Day
  ];

  const nthWeekday = (
    month: number,
    weekday: number,
    occurrence: number
  ) => {
    const first = new Date(Date.UTC(year, month, 1));
    const offset = (weekday - first.getUTCDay() + 7) % 7;
    return new Date(
      Date.UTC(year, month, 1 + offset + (occurrence - 1) * 7)
    );
  };

  const lastWeekday = (month: number, weekday: number) => {
    const last = new Date(Date.UTC(year, month + 1, 0));
    const offset = (last.getUTCDay() - weekday + 7) % 7;
    return new Date(Date.UTC(year, month, last.getUTCDate() - offset));
  };

  holidays.push(
    nthWeekday(0, 1, 3),  // Martin Luther King Jr. Day
    nthWeekday(1, 1, 3),  // Presidents Day
    lastWeekday(4, 1),    // Memorial Day
    nthWeekday(8, 1, 1),  // Labor Day
    nthWeekday(9, 1, 2),  // Columbus Day
    nthWeekday(10, 4, 4)  // Thanksgiving
  );

  const observed = holidays.map((holiday) => {
    const day = holiday.getUTCDay();

    if (day === 6) {
      holiday.setUTCDate(holiday.getUTCDate() - 1);
    } else if (day === 0) {
      holiday.setUTCDate(holiday.getUTCDate() + 1);
    }

    return holiday.toISOString().slice(0, 10);
  });

  return new Set(observed);
}

function addBusinessDays(startDate: string, businessDays: number) {
  const date = new Date(startDate);
  let daysAdded = 0;

  while (daysAdded < businessDays) {
    date.setUTCDate(date.getUTCDate() + 1);

    const day = date.getUTCDay();
    const holidays = getObservedFederalHolidays(date.getUTCFullYear());
    const dateKey = date.toISOString().slice(0, 10);

    if (day !== 0 && day !== 6 && !holidays.has(dateKey)) {
      daysAdded++;
    }
  }

  return date;
}

function formatDeliveryDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

async function getConfirmedOrder(sessionId: string) {
  const supabase = createAdminClient();

  // Allow time for the Stripe webhook to finish processing.
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data, error } = await supabase
      .from("orders")
      .select("order_number, payment_status, created_at")
      .eq("stripe_checkout_session_id", sessionId)
      .maybeSingle();

    if (error) {
      console.error("Order lookup failed:", error);
      return null;
    }

    const order = data as OrderRecord | null;

    if (
      order?.order_number &&
      order.payment_status === "paid"
    ) {
      return order;
    }

    if (attempt < 7) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  return null;
}

export default async function CheckoutSuccessPage({
  searchParams,
}: SuccessPageProps) {
  const { session_id } = await searchParams;

  if (!session_id) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">Order Not Found</h1>
          <p className="mt-3 text-white/60">
            We couldn't locate your checkout session.
          </p>
          <Link
            href="/shop"
            className="mt-8 inline-block bg-white px-8 py-4 text-sm uppercase tracking-widest text-black"
          >
            Return to Shop
          </Link>
        </div>
      </main>
    );
  }

  let session: Stripe.Response<Stripe.Checkout.Session> | null = null;

  try {
    session = await stripe.checkout.sessions.retrieve(session_id);
  } catch (error) {
    console.error("Stripe session verification failed:", error);
  }

  const paymentConfirmed =
    session?.payment_status === "paid" ||
    session?.payment_status === "no_payment_required";

  if (!session || !paymentConfirmed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">
            Payment Not Confirmed
          </h1>
          <p className="mt-3 text-white/60">
            We couldn't confirm your order. Please contact us if you believe this is an error.
          </p>
          <Link
            href="/shop"
            className="mt-8 inline-block bg-white px-8 py-4 text-sm uppercase tracking-widest text-black"
          >
            Return to Shop
          </Link>
        </div>
      </main>
    );
  }

  let order: OrderRecord | null = null;

  try {
    order = await getConfirmedOrder(session.id);
  } catch (error) {
    console.error("Supabase order retrieval failed:", error);
  }

  const customerName =
    session.customer_details?.name?.split(" ")[0];

  const totalPaid = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: session.currency ?? "usd",
  }).format((session.amount_total ?? 0) / 100);

  const giftCardCoveredOrder =
    session.payment_status === "no_payment_required";

    const estimatedDelivery = order
  ? {
      earliest: formatDeliveryDate(
        addBusinessDays(order.created_at, 20)
      ),
      latest: formatDeliveryDate(
        addBusinessDays(order.created_at, 30)
      ),
    }
  : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-black px-6 py-20 text-white">
      <ClearCartOnSuccess />

      <div className="w-full max-w-xl text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-white/20">
          <CheckCircle2 size={40} strokeWidth={1.2} />
        </div>

        <p className="mt-8 text-xs uppercase tracking-[0.3em] text-white/50">
          Drama Club Brand
        </p>

        <h1 className="mt-4 text-3xl font-semibold md:text-5xl">
          Thank You{customerName ? `, ${customerName}` : ""}!
        </h1>

        <p className="mt-5 text-sm leading-7 text-white/60">
          Your payment was successfully processed.
          We appreciate you supporting Drama Club Brand.
        </p>

        <div className="mt-10 border border-white/15 p-6 text-left">
          <div className="flex items-center gap-3">
            <Package size={22} />
            <h2 className="text-sm uppercase tracking-widest">
              Order Confirmation
            </h2>
          </div>

          {order ? (
            <div className="mt-6 flex justify-between border-b border-white/10 pb-4 text-sm">
              <span className="text-white/50">Order Number</span>
              <span>#{order.order_number}</span>
            </div>
          ) : (
            <div className="mt-6 border-b border-white/10 pb-4">
              <p className="text-sm text-white/80">
                Your order details are being finalized.
              </p>
              <p className="mt-2 text-xs leading-5 text-white/50">
                Your payment is confirmed. Please check back shortly for your order number.
              </p>
            </div>
          )}

          <div className="mt-4 flex justify-between text-sm">
            <span className="text-white/50">
              {giftCardCoveredOrder ? "Paid with Gift Card" : "Total Paid"}
            </span>
            <span>{totalPaid}</span>
          </div>

          {giftCardCoveredOrder && (
            <p className="mt-4 text-xs leading-5 text-green-400">
              Your gift card covered the entire merchandise balance.
              No additional payment was required.
            </p>
          )}
        </div>

        {estimatedDelivery && (
          <div className="mt-6 border-t border-white/10 pt-5">
            <p className="text-xs uppercase tracking-widest text-white/50">
              Estimated Delivery
            </p>

            <p className="mt-2 text-sm font-medium">
              {estimatedDelivery.earliest} – {estimatedDelivery.latest}
            </p>

            <p className="mt-2 text-xs leading-5 text-white/40">
              Delivery estimates are based on 20–30 business days and
              exclude weekends and observed U.S. federal holidays.
            </p>
          </div>
        )}

        <Link
          href="/shop"
          className="mt-10 inline-block w-full bg-white px-8 py-5 text-sm font-medium uppercase tracking-[0.2em] text-black transition hover:bg-white/80"
        >
          Continue Shopping
        </Link>

        <p className="mt-6 text-xs text-white/40">
          Thank you for shopping with Drama Club Brand.
        </p>
      </div>
    </main>
  );
}
