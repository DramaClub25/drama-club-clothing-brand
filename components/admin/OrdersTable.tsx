"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Order = {
  id: string;
  order_number: string;
  customer_name: string | null;
  customer_email: string | null;
  created_at: string;
  total_amount: number;
  payment_status: string;
  fulfillment_status: string;
};

type Filter =
  | "all"
  | "unfulfilled"
  | "processing"
  | "shipped"
  | "delivered";

const filters: { label: string; value: Filter }[] = [
  { label: "All Orders", value: "all" },
  { label: "Unfulfilled", value: "unfulfilled" },
  { label: "Processing", value: "processing" },
  { label: "Shipped", value: "shipped" },
  { label: "Delivered", value: "delivered" },
];

function FulfillmentBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    unfulfilled: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    processing: "border-blue-500/30 bg-blue-500/10 text-blue-400",
    shipped: "border-purple-500/30 bg-purple-500/10 text-purple-400",
    delivered: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    cancelled: "border-red-500/30 bg-red-500/10 text-red-400",
  };

  return (
    <span
      className={`inline-flex border px-3 py-1 text-xs capitalize ${
        styles[status] ?? "border-white/15 bg-white/5 text-white/60"
      }`}
    >
      {status}
    </span>
  );
}

function PaymentBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    paid: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    unpaid: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    refunded: "border-red-500/30 bg-red-500/10 text-red-400",
    partially_refunded:
      "border-orange-500/30 bg-orange-500/10 text-orange-400",
  };

  return (
    <span
      className={`inline-flex border px-3 py-1 text-xs capitalize ${
        styles[status] ?? "border-white/15 bg-white/5 text-white/60"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function OrdersTable({ orders }: { orders: Order[] }) {
  const [activeFilter, setActiveFilter] = useState<Filter>("all");

  const counts = useMemo(() => {
    return {
      all: orders.length,
      unfulfilled: orders.filter(
        (order) => order.fulfillment_status === "unfulfilled"
      ).length,
      processing: orders.filter(
        (order) => order.fulfillment_status === "processing"
      ).length,
      shipped: orders.filter(
        (order) => order.fulfillment_status === "shipped"
      ).length,
      delivered: orders.filter(
        (order) => order.fulfillment_status === "delivered"
      ).length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (activeFilter === "all") return orders;

    return orders.filter(
      (order) => order.fulfillment_status === activeFilter
    );
  }, [orders, activeFilter]);

  return (
    <div className="mt-10">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setActiveFilter(filter.value)}
            className={`border p-4 text-left transition ${
              activeFilter === filter.value
                ? "border-white/50 bg-white/10"
                : "border-white/10 hover:border-white/30"
            }`}
          >
            <p className="text-xs text-white/45">{filter.label}</p>
            <p className="mt-2 text-2xl font-medium tabular-nums">
              {counts[filter.value]}
            </p>
          </button>
        ))}
      </div>

      <div className="mt-6 overflow-x-auto border border-white/10">
        <table className="w-full min-w-[950px] text-left">
          <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-white/40">
            <tr>
              <th className="p-5">Order</th>
              <th className="p-5">Customer</th>
              <th className="p-5">Date</th>
              <th className="p-5">Total</th>
              <th className="p-5">Payment</th>
              <th className="p-5">Fulfillment</th>
            </tr>
          </thead>

          <tbody>
            {filteredOrders.map((order) => (
              <tr
                key={order.id}
                className="border-b border-white/5 text-sm transition hover:bg-white/[0.025]"
              >
                <td className="p-5">
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="font-medium transition hover:text-white/60"
                  >
                    {order.order_number} →
                  </Link>
                </td>

                <td className="p-5">
                  <div>{order.customer_name ?? "Guest"}</div>
                  <div className="mt-1 text-xs text-white/40">
                    {order.customer_email ?? "No email"}
                  </div>
                </td>

                <td className="p-5 text-white/50">
                  {new Date(order.created_at).toLocaleDateString()}
                </td>

                <td className="p-5">
                  ${(order.total_amount / 100).toFixed(2)}
                </td>

                <td className="p-5">
                  <PaymentBadge status={order.payment_status} />
                </td>

                <td className="p-5">
                  <FulfillmentBadge status={order.fulfillment_status} />
                </td>
              </tr>
            ))}

            {!filteredOrders.length && (
              <tr>
                <td
                  colSpan={6}
                  className="p-10 text-center text-sm text-white/40"
                >
                  No {activeFilter === "all" ? "" : activeFilter} orders found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-white/35">
        Showing {filteredOrders.length} of {orders.length} orders
      </p>
    </div>
  );
}