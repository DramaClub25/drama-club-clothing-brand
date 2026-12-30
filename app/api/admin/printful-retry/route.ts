
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPrintfulDraftOrder } from "@/lib/printful/create-draft-order";

export async function POST(request: Request) {
  try {
    // Verify admin access.
    const authClient = await createServerClient();

    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user || user.id !== process.env.ADMIN_USER_ID) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const orderId = body?.orderId;

    if (
      typeof orderId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
    ) {
      return NextResponse.json(
        { success: false, error: "A valid order ID is required." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: order, error: orderError } = await supabase
      .from("orders")
        .select(`
        id,
        order_number,
        customer_name,
        customer_email,
        customer_phone,
        shipping_address,
        items,
        payment_status,
        printful_order_id,
        printful_status
        `)
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404 }
      );
    }

    if (order.payment_status !== "paid") {
      return NextResponse.json(
        { success: false, error: "Only paid orders can be sent to Printful." },
        { status: 400 }
      );
    }

    if (order.printful_order_id) {
      return NextResponse.json(
        {
          success: true,
          message: "This order is already linked to Printful.",
          printfulOrderId: order.printful_order_id,
          printfulStatus: order.printful_status,
        }
      );
    }

    const address = order.shipping_address as {
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      postal_code?: string;
      country?: string;
    } | null;

    if (
      !address?.line1 ||
      !address.city ||
      !address.postal_code ||
      !address.country
    ) {
      return NextResponse.json(
        { success: false, error: "Order is missing shipping address details." },
        { status: 400 }
      );
    }

    const items = (order.items ?? []) as {
      name: string;
      quantity: number;
      printful_variant_id: number;
    }[];

    if (
      items.length === 0 ||
      items.some(
        (item) =>
          !Number.isInteger(item.printful_variant_id) ||
          item.printful_variant_id <= 0 ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Order contains invalid Printful item mappings." },
        { status: 400 }
      );
    }

    const printfulOrder = await createPrintfulDraftOrder({
      orderId: order.id,
      orderNumber: order.order_number,
      customerName: order.customer_name,
      customerEmail: order.customer_email,
      customerPhone: order.customer_phone,
      shippingAddress: {
        line1: address.line1,
        line2: address.line2 ?? null,
        city: address.city,
        state: address.state ?? "",
        postal_code: address.postal_code,
        country: address.country,
      },
      items,
    });

    return NextResponse.json({
      success: true,
      printfulOrderId: printfulOrder.id,
      printfulStatus: printfulOrder.status,
    });
  } catch (error) {
    console.error("Admin Printful retry failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to retry Printful order.",
      },
      { status: 500 }
    );
  }
}
