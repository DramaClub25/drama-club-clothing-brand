import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import OrdersTable from "@/components/admin/OrdersTable";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const supabase = createAdminClient();

  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Orders fetch error:", error.message);
  }

  return (
    <main className="min-h-screen bg-[#080808] px-6 py-10 text-white md:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/admin"
          className="mb-6 inline-flex items-center gap-2 text-xs text-white/50 transition hover:text-white"
        >
          ← Back to Dashboard
        </Link>

        <p className="text-xs uppercase tracking-[0.3em] text-white/40">
          Drama Club Brand / Administration
        </p>

        <h1 className="mt-4 font-serif text-4xl">Orders</h1>
        <p className="mt-2 text-sm text-white/40">
          Manage customer purchases and fulfillment.
        </p>

        {error ? (
        <div className="mt-10 border border-red-500/30 p-5 text-sm text-red-400">
          <p>Unable to load orders.</p>
          <p className="mt-2 text-white/60">{error.message}</p>
        </div>
        ) : (
          <OrdersTable orders={orders ?? []} />
        )}
      </div>
    </main>
  );
}
