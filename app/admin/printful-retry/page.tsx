
"use client";

import { useState } from "react";

const ORDER_ID = "92d00426-8b68-4ffc-86a3-eec9ba093658";
const ORDER_NUMBER = "DC-3DF13F59";

export default function PrintfulRetryPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");

  async function retryOrder() {
    setLoading(true);
    setResult("");

    try {
      const response = await fetch("/api/admin/printful-retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: ORDER_ID }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Printful retry failed.");
      }

      setResult(
        `Success! Printful Order ID: ${data.printfulOrderId}. Status: ${data.printfulStatus}.`
      );
    } catch (error) {
      setResult(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-bold">Printful Order Retry</h1>

      <div className="mt-6 rounded-lg border p-5">
        <p className="font-semibold">{ORDER_NUMBER}</p>
        <p className="mt-2 text-sm text-gray-500">
          Paid order · 3 items · Ready for fulfillment review
        </p>

        <button
          onClick={retryOrder}
          disabled={loading}
          className="mt-6 rounded-md bg-black px-5 py-3 text-white disabled:opacity-50"
        >
          {loading ? "Sending to Printful..." : "Create Printful Draft"}
        </button>

        {result && (
          <p className="mt-4 text-sm" role="status">
            {result}
          </p>
        )}
      </div>
    </main>
  );
}
