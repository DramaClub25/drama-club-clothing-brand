"use client";

import Link from "next/link";
import { useState } from "react";
import { ShoppingBag, Gift, X } from "lucide-react";
import { useCart } from "@/components/cart/CartContext";
import Footer from "@/components/layout/Footer";

type ShippingRate = {
  id: string;
  name: string;
  rate: string;
  currency: string;
  minDeliveryDays?: number;
  maxDeliveryDays?: number;
  minDeliveryDate?: string;
  maxDeliveryDate?: string;
};

export default function CheckoutPage() {
  const { items, cartTotal } = useCart();

  const cartCount = items.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const [shippingAddress, setShippingAddress] = useState({
  address1: "",
  city: "",
  state_code: "PA",
  zip: "",
  country_code: "US",
});

const [shippingRates, setShippingRates] = useState<ShippingRate[]>([]);
const [selectedShippingRate, setSelectedShippingRate] =
  useState<ShippingRate | null>(null);

const [isLoadingRates, setIsLoadingRates] = useState(false);
const [shippingError, setShippingError] = useState("");

  const [giftCardCode, setGiftCardCode] = useState("");
  const [appliedGiftCard, setAppliedGiftCard] = useState<{
    code: string;
    balance: number;
    amountApplied: number;
  } | null>(null);

  const [isApplying, setIsApplying] = useState(false);
  const [giftCardError, setGiftCardError] = useState("");
  const [giftCardMessage, setGiftCardMessage] = useState("");


  const handleGetShippingRates = async () => {
    console.log("CHECKOUT CART ITEMS:", items);
  setIsLoadingRates(true);
  setShippingError("");
  setShippingRates([]);
  setSelectedShippingRate(null);

  try {

    console.log(
  "SHIPPING REQUEST ITEMS:",
  items.map((item) => ({
    name: item.name,
    size: item.size,
    variantId: item.variantId,
    quantity: item.quantity,
  }))
);
    const response = await fetch("/api/printful/shipping-rates", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipient: shippingAddress,
        items: items.map((item) => ({
          variant_id: item.variantId,
          quantity: item.quantity,
        })),
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Unable to calculate shipping.");
    }

    setShippingRates(data.rates || []);

    if (!data.rates || data.rates.length === 0) {
      setShippingError("No shipping options are available for this address.");
    }
  } catch (err) {
    setShippingError(
      err instanceof Error
        ? err.message
        : "Unable to calculate shipping."
    );
  } finally {
    setIsLoadingRates(false);
  }
};

  const handleApplyGiftCard = async () => {
    const code = giftCardCode.trim().toUpperCase();

    if (!code) {
      setGiftCardError("Please enter a gift card code.");
      return;
    }

    setIsApplying(true);
    setGiftCardError("");
    setGiftCardMessage("");
    setAppliedGiftCard(null);

    try {
      const response = await fetch("/api/gift-card/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ code, subtotal: cartTotal }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to validate gift card.");
      }

      setAppliedGiftCard({
        code,
        balance: data.availableBalance / 100,
        amountApplied: data.amountApplied / 100,
      });

      setGiftCardMessage("Gift card successfully applied.");
    } catch (err) {
      setGiftCardError(
        err instanceof Error
          ? err.message
          : "Unable to validate gift card."
      );
    } finally {
      setIsApplying(false);
    }
  };

  const handleRemoveGiftCard = () => {
    setAppliedGiftCard(null);
    setGiftCardCode("");
    setGiftCardError("");
    setGiftCardMessage("");
  };

const handleCheckout = async () => {
  setIsLoading(true);
  setError("");

  try {
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items,
        giftCardCode: appliedGiftCard?.code ?? null,
        shippingAddress,
        shippingRateId: selectedShippingRate?.id ?? null,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.url) {
      throw new Error(data.error || "Unable to start checkout.");
    }

    window.location.href = data.url;
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Something went wrong. Please try again."
    );
    setIsLoading(false);
  }
};

  const remainingBalance = appliedGiftCard
    ? Math.max(0, cartTotal - appliedGiftCard.amountApplied)
    : cartTotal;

const baseShippingAmount = selectedShippingRate
  ? Number(selectedShippingRate.rate)
  : 0;

const surchargeActive =
  shippingAddress.country_code === "US" &&
  new Date().toISOString().slice(0, 10) <= "2027-01-17";

const shippingSurcharge = surchargeActive ? 0.40 : 0;

const shippingAmount = baseShippingAmount + shippingSurcharge;

const totalDue = remainingBalance + shippingAmount;

  if (items.length === 0) {
    return (
      <main className="min-h-screen bg-black text-white">
        <header className="border-b border-white/10">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
            <Link
              href="/shop"
              className="text-xs uppercase tracking-[0.2em] text-white/60 transition hover:text-white"
            >
              ← Continue Shopping
            </Link>

            <Link
              href="/cart"
              className="text-xs uppercase tracking-[0.2em] text-white/60 transition hover:text-white"
            >
              Cart
            </Link>
          </div>
        </header>

        <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-white/40">
            Drama Club Brand Clothing x Accessories
          </p>

          <h1 className="mt-5 font-serif text-5xl">
            Your Cart is Empty
          </h1>

          <Link
            href="/shop"
            className="mt-8 bg-white px-8 py-4 text-xs font-medium uppercase tracking-[0.2em] text-black transition hover:bg-white/80"
          >
            Shop the Collection
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link
            href="/shop"
            className="text-xs uppercase tracking-[0.2em] text-white/60 transition hover:text-white"
          >
            Continue Shopping
          </Link>

          <p className="text-xs uppercase tracking-[0.25em]">
            Checkout
          </p>

          <Link
            href="/cart"
            aria-label={`View cart, ${cartCount} items`}
            className="relative flex items-center gap-2 text-white/70 transition hover:text-white"
          >
            <ShoppingBag size={21} strokeWidth={1.5} />

            <span className="text-xs uppercase tracking-wider">
              Cart
            </span>

            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[10px] font-medium text-black">
              {cartCount}
            </span>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12 md:py-20">
        <div className="mb-12">
          <p className="text-xs uppercase tracking-[0.3em] text-white/40">
            Drama Club Brand Clothing x Accessories
          </p>

          <h1 className="mt-4 font-serif text-5xl sm:text-6xl">
            Checkout
          </h1>
        </div>

        <div className="grid gap-12 lg:grid-cols-[1fr_400px]">
          <div className="flex flex-col justify-center">
            <div className="max-w-xl">
              <p className="text-xs uppercase tracking-[0.3em] text-white/40">
                Secure Payment
              </p>

              <h2 className="mt-4 font-serif text-3xl sm:text-4xl">
                Almost Yours.
              </h2>

              <p className="mt-5 text-sm leading-7 text-white/60">
                Your items are ready. Continue to our secure checkout
                powered by Stripe to enter your contact information
                and shipping address and complete your purchase.
              </p>

              {/* SHIPPING ADDRESS */}
              <div className="mt-8 border border-white/10 p-5">
                <h3 className="text-sm uppercase tracking-[0.15em]">
                  Shipping Address
                </h3>

                <div className="mt-5 space-y-4">
                  <input
                    type="text"
                    value={shippingAddress.address1}
                    onChange={(event) => {
                      setShippingAddress({
                        ...shippingAddress,
                        address1: event.target.value,
                      });

                      setShippingRates([]);
                      setSelectedShippingRate(null);
                      setShippingError("");
                    }}
                    placeholder="Street Address"
                    autoComplete="address-line1"
                    className="w-full border border-white/20 bg-transparent px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white"
                  />

                  <input
                    type="text"
                    value={shippingAddress.city}
                    onChange={(event) => {
                      setShippingAddress({
                        ...shippingAddress,
                        city: event.target.value,
                      });

                      setShippingRates([]);
                      setSelectedShippingRate(null);
                      setShippingError("");
                    }}
                    placeholder="City"
                    autoComplete="address-level2"
                    className="w-full border border-white/20 bg-transparent px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white"
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <input
                      type="text"
                      value={shippingAddress.state_code}
                      onChange={(event) => {
                        setShippingAddress({
                          ...shippingAddress,
                          state_code: event.target.value,
                        });

                        setShippingRates([]);
                        setSelectedShippingRate(null);
                        setShippingError("");
                      }}
                      placeholder="State"
                      autoComplete="address-level1"
                      maxLength={2}
                      className="w-full border border-white/20 bg-transparent px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white"
                    />

                    <input
                      type="text"
                      value={shippingAddress.zip}
                      onChange={(event) => {
                        setShippingAddress({
                          ...shippingAddress,
                          zip: event.target.value,
                        });

                        setShippingRates([]);
                        setSelectedShippingRate(null);
                        setShippingError("");
                      }}
                      placeholder="ZIP Code"
                      autoComplete="postal-code"
                      className="w-full border border-white/20 bg-transparent px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white"
                    />
                  </div>


                    <button
                      type="button"
                      onClick={handleGetShippingRates}
                      disabled={
                        isLoadingRates ||
                        !shippingAddress.address1.trim() ||
                        !shippingAddress.city.trim() ||
                        !shippingAddress.state_code.trim() ||
                        !shippingAddress.zip.trim()
                      }
                      className="w-full border border-white px-6 py-4 text-xs font-medium uppercase tracking-[0.15em] transition hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isLoadingRates ? "Calculating Shipping..." : "Calculate Shipping"}
                    </button>

                    {shippingError && (
                      <p className="text-sm text-red-400">{shippingError}</p>
                    )}

                    {shippingRates.length > 0 && (
                      <div className="space-y-3">
                        {shippingRates.map((rate) => (
                          <label
                            key={rate.id}
                            className="flex cursor-pointer items-center justify-between gap-4 border border-white/20 p-4"
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="shippingRate"
                                checked={selectedShippingRate?.id === rate.id}
                                onChange={() => setSelectedShippingRate(rate)}
                              />

                              <div>
                                <div>
                                  <p className="mt-1 text-xs text-white/40">
                                    Estimated delivery: 4–6 business weeks
                                  </p>
                                </div>
                                </div>
                                </div>


                            <span className="text-sm">
                              ${Number(rate.rate).toFixed(2)}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}

                    {surchargeActive && (
                      <div className="mt-4 border border-white/15 bg-white/[0.03] p-4">
                        <div className="flex items-start gap-3">
                          <span className="text-sm text-[#D4C58A]">ℹ</span>

                          <div>
                            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/70">
                              Shipping Notice
                            </p>

                            <p className="mt-2 text-xs leading-6 text-white/50">
                              A temporary $0.40 shipping surcharge applies
                              to U.S. orders through January 17, 2027.
                              This charge is included in your checkout total.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              {/* GIFT CARD */}
              <div className="mt-8 border border-white/10 p-5">
                <div className="flex items-center gap-3">
                  <Gift size={20} strokeWidth={1.5} />

                  <h3 className="text-sm uppercase tracking-[0.15em]">
                    Have a Gift Card?
                  </h3>
                </div>

                {appliedGiftCard ? (
                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-green-400">
                          Gift card applied
                        </p>

                        <p className="mt-1 text-sm tracking-wider">
                          {appliedGiftCard.code}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleRemoveGiftCard}
                        className="flex items-center gap-1 text-xs text-white/50 transition hover:text-white"
                      >
                        <X size={14} />
                        Remove
                      </button>
                    </div>

                    <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                      <div className="flex justify-between">
                        <span className="text-white/50">
                          Available balance
                        </span>
                        <span>
                          ${appliedGiftCard.balance.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-white/50">
                          Applied to order
                        </span>
                        <span className="text-green-400">
                          -${appliedGiftCard.amountApplied.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex justify-between border-t border-white/10 pt-3">
                        <span className="text-white/50">
                          Remaining merchandise
                        </span>
                        <span>
                          ${remainingBalance.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <input
                        type="text"
                        value={giftCardCode}
                        onChange={(event) => {
                          setGiftCardCode(event.target.value.toUpperCase());
                          setGiftCardError("");
                          setGiftCardMessage("");
                        }}
                        placeholder="Enter gift card code"
                        className="min-w-0 flex-1 border border-white/20 bg-transparent px-4 py-3 text-sm uppercase tracking-wider text-white outline-none placeholder:text-white/30 focus:border-white"
                      />

                      <button
                        type="button"
                        onClick={handleApplyGiftCard}
                        disabled={isApplying || !giftCardCode.trim()}
                        className="border border-white px-6 py-3 text-xs font-medium uppercase tracking-[0.15em] transition hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isApplying ? "Checking..." : "Apply"}
                      </button>
                    </div>

                    {giftCardError && (
                      <p className="mt-3 text-sm text-red-400">
                        {giftCardError}
                      </p>
                    )}

                    {giftCardMessage && (
                      <p className="mt-3 text-sm text-green-400">
                        {giftCardMessage}
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="mt-8 border border-white/10 p-5">
                <div className="flex items-center gap-3">
                  <ShoppingBag size={20} strokeWidth={1.5} />

                  <p className="text-sm">
                    {cartCount} {cartCount === 1 ? "item" : "items"} in your bag
                  </p>
                </div>

              <p className="mt-3 text-xs leading-6 text-white/40">
                Your shipping address is entered above. Contact information
                and payment will be completed securely with Stripe.
              </p>
              </div>

              <button
                type="button"
                onClick={handleCheckout}
                disabled={isLoading || !selectedShippingRate}
                className="mt-8 w-full bg-white px-8 py-5 text-sm font-medium uppercase tracking-[0.2em] text-black transition hover:bg-white/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading
                  ? "Redirecting to Stripe..."
                  : remainingBalance === 0 && appliedGiftCard
                    ? "Complete Order"
                    : "Continue to Payment"}
              </button>

              {error && (
                <p className="mt-4 text-center text-sm text-red-400">
                  {error}
                </p>
              )}

              <p className="mt-4 text-center text-xs leading-5 text-white/30">
                Secure checkout powered by Stripe.
              </p>
            </div>
          </div>

          {/* ORDER SUMMARY */}
          <aside className="h-fit border border-white/10 p-6 md:p-8 lg:sticky lg:top-8">
            <p className="text-xs uppercase tracking-[0.25em] text-white/40">
              Your Order
            </p>

            <div className="mt-8 space-y-6">
              {items.map((item) => (
                <div
                  key={`${item.id}-${item.size}`}
                  className="flex gap-4"
                >
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden bg-white">
                    <img
                      src={item.image}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />

                    <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center bg-black px-1 text-[10px]">
                      {item.quantity}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-5">
                      {item.name}
                    </p>

                    {item.size && (
                      <p className="mt-1 text-xs uppercase tracking-[0.15em] text-white/40">
                        Size: {item.size}
                      </p>
                    )}

                    <p className="mt-2 text-xs text-white/60">
                      ${item.price.toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8 border-t border-white/10 pt-6">
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/60">
                  Subtotal
                </span>

                <span className="text-sm">
                  ${cartTotal.toFixed(2)}
                </span>
              </div>

              {appliedGiftCard && (
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-sm text-white/60">
                    Gift card
                  </span>

                  <span className="text-sm text-green-400">
                    -${appliedGiftCard.amountApplied.toFixed(2)}
                  </span>
                </div>
              )}

          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm text-white/60">
              Shipping
            </span>

            <span className="text-sm">
              {selectedShippingRate
                ? `$${baseShippingAmount.toFixed(2)}`
                : "—"}
            </span>
          </div>

          {selectedShippingRate && shippingSurcharge > 0 && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-white/60">
                Temporary shipping surcharge
              </span>

              <span className="text-sm">
                ${shippingSurcharge.toFixed(2)}
              </span>
            </div>
          )}

          <div className="mt-6 border-t border-white/10 pt-6">
            <div className="flex items-center justify-between">
              <span className="font-serif text-xl">
                Total Due
              </span>

              <span className="font-serif text-xl">
                {selectedShippingRate
                  ? `$${totalDue.toFixed(2)}`
                  : ""}
              </span>
            </div>
          </div>
            </div>

            <Link
              href="/cart"
              className="mt-6 block text-center text-xs uppercase tracking-[0.2em] text-white/40 underline underline-offset-4 transition hover:text-white"
            >
              Edit Cart
            </Link>
          </aside>
        </div>
      </section>

      <section className="border-t border-white/10">
        <div className="mx-auto max-w-4xl px-6 py-20 text-center">
          <p className="font-serif text-3xl sm:text-4xl">
            Drama Club Plays on the Stage of Life.
          </p>
        </div>
      </section>

      <Footer />
    </main>
  );
}
