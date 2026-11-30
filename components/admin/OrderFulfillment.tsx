"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const statuses = [
  "unfulfilled",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

type FulfillmentStatus = (typeof statuses)[number];

type OrderFulfillmentProps = {
  orderId: string;
  initialStatus: FulfillmentStatus;
  initialCarrier: string | null;
  initialTrackingNumber: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
};

function getTrackingUrl(carrier: string, trackingNumber: string) {
  const tracking = encodeURIComponent(trackingNumber.trim());

  if (!trackingNumber.trim()) return null;

  const normalizedCarrier = carrier.trim().toLowerCase();

  if (normalizedCarrier.includes("usps")) {
    return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${tracking}`;
  }

  if (normalizedCarrier.includes("ups")) {
    return `https://www.ups.com/track?tracknum=${tracking}`;
  }

  if (normalizedCarrier.includes("fedex")) {
    return `https://www.fedex.com/fedextrack/?trknbr=${tracking}`;
  }

  if (normalizedCarrier.includes("dhl")) {
    return `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${tracking}`;
  }

  return null;
}

export default function OrderFulfillment({
  orderId,
  initialStatus,
  initialCarrier,
  initialTrackingNumber,
  shippedAt,
  deliveredAt,
}: OrderFulfillmentProps) {
  const router = useRouter();

  const [status, setStatus] = useState(initialStatus);
  const [carrier, setCarrier] = useState(initialCarrier ?? "");
  const [trackingNumber, setTrackingNumber] = useState(
    initialTrackingNumber ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/orders/${orderId}/fulfillment`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fulfillment_status: status,
            shipping_carrier: carrier,
            tracking_number: trackingNumber,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to update fulfillment.");
      }

      setMessage("Fulfillment updated successfully.");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  const formatDate = (date: string | null) =>
    date ? new Date(date).toLocaleString() : "Not recorded";

  const trackingUrl = getTrackingUrl(carrier, trackingNumber);

  return (
    <section className="border border-white/10 p-6">
      <h2 className="font-serif text-2xl">Order Fulfillment</h2>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="fulfillment-status"
            className="mb-2 block text-xs uppercase tracking-wider text-white/50"
          >
            Fulfillment Status
          </label>

          <select
            id="fulfillment-status"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as FulfillmentStatus)
            }
            className="w-full border border-white/15 bg-[#111] px-4 py-3 text-sm text-white"
          >
            {statuses.map((option) => (
              <option key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="shipping-carrier"
            className="mb-2 block text-xs uppercase tracking-wider text-white/50"
          >
            Shipping Carrier
          </label>

          <input
            id="shipping-carrier"
            type="text"
            value={carrier}
            onChange={(event) => setCarrier(event.target.value)}
            placeholder="USPS, UPS, FedEx..."
            maxLength={100}
            className="w-full border border-white/15 bg-[#111] px-4 py-3 text-sm text-white placeholder:text-white/25"
          />
        </div>

        <div>
          <label
            htmlFor="tracking-number"
            className="mb-2 block text-xs uppercase tracking-wider text-white/50"
          >
            Tracking Number
          </label>

          <input
            id="tracking-number"
            type="text"
            value={trackingNumber}
            onChange={(event) => setTrackingNumber(event.target.value)}
            placeholder="Enter tracking number"
            maxLength={200}
            className="w-full border border-white/15 bg-[#111] px-4 py-3 text-sm text-white placeholder:text-white/25"
          />
        </div>

        {trackingNumber.trim() && (
            <div className="border border-white/10 bg-white/[0.03] p-4">
                {trackingUrl ? (
                <a
                    href={trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-blue-400 underline underline-offset-4 hover:text-blue-300"
                >
                    View Tracking Information →
                </a>
                ) : (
                <p className="text-xs text-white/40">
                    Enter USPS, UPS, FedEx, or DHL as the carrier to generate a tracking link.
                </p>
                )}
            </div>
            )}

        <div className="space-y-2 border-t border-white/10 pt-4 text-xs text-white/45">
          <p>Shipped: {formatDate(shippedAt)}</p>
          <p>Delivered: {formatDate(deliveredAt)}</p>
        </div>

        {message && (
          <p
            role="status"
            className="text-sm text-white/70"
          >
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-white px-5 py-3 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Fulfillment"}
        </button>
      </form>
    </section>
  );
}